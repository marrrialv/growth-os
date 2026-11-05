import "server-only";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite, types } from "@electric-sql/pglite";
import { assertLocalModeAllowed } from "@/lib/env";
import { Condition, Db, DbError, Row, SelectOptions, Where } from "./types";

/**
 * Local mode: an embedded Postgres (PGlite) that applies the real migrations from
 * supabase/migrations, on top of a small stub of Supabase's auth/storage schemas.
 * Queries run as the `authenticated` role with auth.uid() set, so RLS behaves like production.
 */

const BOOTSTRAP = `
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon nologin;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated nologin;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then
      create role service_role nologin bypassrls;
    end if;
  end $$;
  -- Same defaults as a real Supabase project, where anon can reach anything new in public.
  -- Without this, the local database hides access that migrations must remove.
  grant usage on schema public to anon;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create schema if not exists auth;
  create table if not exists auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique not null,
    encrypted_password text,
    raw_user_meta_data jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  );
  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to authenticated, service_role;
  grant execute on function auth.uid() to authenticated, service_role;
  grant select on auth.users to service_role;
  create schema if not exists storage;
  create table if not exists storage.buckets (id text primary key, name text, public boolean default false);
  create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
    select string_to_array(name, '/')
  $$;
  create table if not exists public._migrations (name text primary key, applied_at timestamptz default now());
`;

type PgliteGlobal = { __growthOsPg?: Promise<PGlite> };
const store = globalThis as unknown as PgliteGlobal;

async function init(): Promise<PGlite> {
  assertLocalModeAllowed();
  const dataDir = process.env.PGLITE_DATA_DIR || path.join(process.cwd(), ".data", "pglite");
  if (dataDir !== "memory://") mkdirSync(dataDir, { recursive: true });
  const pg = await PGlite.create({
    dataDir,
    // Match PostgREST's JSON output so both adapters return identical shapes.
    parsers: {
      [types.DATE]: (v: string) => v,
      [types.TIMESTAMPTZ]: (v: string) => new Date(v).toISOString(),
      [types.TIMESTAMP]: (v: string) => new Date(v).toISOString(),
      [types.NUMERIC]: (v: string) => Number(v),
    },
  });
  await pg.exec(BOOTSTRAP);
  const dir = path.join(process.cwd(), "supabase", "migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const applied = await pg.query<{ name: string }>("select name from public._migrations");
  const done = new Set(applied.rows.map((r) => r.name));
  for (const file of files) {
    if (done.has(file)) continue;
    await pg.exec(readFileSync(path.join(dir, file), "utf8"));
    await pg.query("insert into public._migrations (name) values ($1)", [file]);
  }
  // RLS checks in PGlite should not see the bookkeeping table.
  await pg.exec("revoke all on public._migrations from authenticated;");
  return pg;
}

export function getPglite() {
  store.__growthOsPg ??= init().catch((error) => {
    store.__growthOsPg = undefined;
    throw error;
  });
  return store.__growthOsPg;
}

const IDENT = /^[a-z_][a-z0-9_]*$/;
function ident(name: string) {
  if (!IDENT.test(name)) throw new DbError(`Invalid identifier: ${name}`);
  return `"${name}"`;
}

function buildWhere(where: Where | undefined, params: unknown[]) {
  if (!where) return "";
  const parts: string[] = [];
  for (const [column, cond] of Object.entries(where) as [string, Condition][]) {
    const col = ident(column);
    if (cond === null) {
      parts.push(`${col} is null`);
    } else if (Array.isArray(cond)) {
      params.push(cond);
      parts.push(`${col}::text = any($${params.length}::text[])`);
    } else if (typeof cond === "object") {
      if (cond.gte !== undefined) {
        params.push(cond.gte);
        parts.push(`${col} >= $${params.length}`);
      }
      if (cond.lte !== undefined) {
        params.push(cond.lte);
        parts.push(`${col} <= $${params.length}`);
      }
      if (cond.neq !== undefined) {
        if (cond.neq === null) parts.push(`${col} is not null`);
        else {
          params.push(cond.neq);
          parts.push(`${col} <> $${params.length}`);
        }
      }
    } else {
      params.push(cond);
      parts.push(`${col} = $${params.length}`);
    }
  }
  return parts.length ? ` where ${parts.join(" and ")}` : "";
}

function asRows(row: Row | Row[]) {
  return Array.isArray(row) ? row : [row];
}

export class PgliteDb implements Db {
  constructor(private userId: string | null) {}

  private async run<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const pg = await getPglite();
    try {
      return await pg.transaction(async (tx) => {
        if (this.userId) {
          await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [this.userId]);
          await tx.exec("set local role authenticated");
        } else {
          await tx.exec("set local role service_role");
        }
        const result = await tx.query<T>(sql, params);
        return result.rows;
      }) as T[];
    } catch (error) {
      const e = error as { message?: string; code?: string };
      throw new DbError(e.message ?? "Database error", e.code);
    }
  }

  async select<T>(table: string, options: SelectOptions = {}) {
    const params: unknown[] = [];
    const cols = options.columns?.map(ident).join(", ") ?? "*";
    let sql = `select ${cols} from public.${ident(table)}${buildWhere(options.where, params)}`;
    if (options.order?.length) {
      sql += ` order by ${options.order
        .map((o) => `${ident(o.column)} ${o.ascending === false ? "desc nulls last" : "asc nulls last"}`)
        .join(", ")}`;
    }
    if (options.limit) sql += ` limit ${Math.floor(options.limit)}`;
    return this.run<T>(sql, params);
  }

  async one<T>(table: string, where: Where) {
    const rows = await this.select<T>(table, { where, limit: 1 });
    return rows[0] ?? null;
  }

  async insert<T>(table: string, row: Row | Row[]) {
    return this.write<T>(table, asRows(row), "");
  }

  async upsert<T>(table: string, row: Row | Row[], onConflict: string) {
    const conflictCols = onConflict.split(",").map((c) => c.trim());
    const rows = asRows(row);
    const updates = Object.keys(rows[0] ?? {})
      .filter((c) => !conflictCols.includes(c))
      .map((c) => `${ident(c)} = excluded.${ident(c)}`);
    const clause = updates.length
      ? ` on conflict (${conflictCols.map(ident).join(", ")}) do update set ${updates.join(", ")}`
      : ` on conflict (${conflictCols.map(ident).join(", ")}) do nothing`;
    return this.write<T>(table, rows, clause);
  }

  async insertIfAbsent<T>(table: string, row: Row, onConflict: string) {
    const target = onConflict.split(",").map((c) => ident(c.trim())).join(", ");
    return this.write<T>(table, [row], ` on conflict (${target}) do nothing`);
  }

  private async write<T>(table: string, rows: Row[], suffix: string) {
    if (!rows.length) return [];
    const results: T[] = [];
    for (const row of rows) {
      const keys = Object.keys(row).filter((k) => row[k] !== undefined);
      const placeholders = keys.map((_, i) => `$${i + 1}`).join(", ");
      const sql = `insert into public.${ident(table)} (${keys.map(ident).join(", ")}) values (${placeholders})${suffix} returning *`;
      results.push(...(await this.run<T>(sql, keys.map((k) => row[k]))));
    }
    return results;
  }

  async update<T>(table: string, where: Where, patch: Row) {
    const keys = Object.keys(patch).filter((k) => patch[k] !== undefined);
    if (!keys.length) return [];
    const params: unknown[] = keys.map((k) => patch[k]);
    const sets = keys.map((k, i) => `${ident(k)} = $${i + 1}`).join(", ");
    const sql = `update public.${ident(table)} set ${sets}${buildWhere(where, params)} returning *`;
    return this.run<T>(sql, params);
  }

  async remove(table: string, where: Where) {
    const params: unknown[] = [];
    await this.run(`delete from public.${ident(table)}${buildWhere(where, params)}`, params);
  }

  async rpc<T>(fn: string, args: Row) {
    const keys = Object.keys(args);
    const named = keys.map((k, i) => `${ident(k)} => $${i + 1}`).join(", ");
    const rows = await this.run<{ result: T }>(
      `select public.${ident(fn)}(${named}) as result`,
      keys.map((k) => args[k]),
    );
    return rows[0]?.result as T;
  }
}
