import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Db, DbError, Row, SelectOptions, Where } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any -- the query builder's generics are table-specific; rows are typed at call sites. */
function applyWhere(query: any, where?: Where) {
  if (!where) return query;
  for (const [column, cond] of Object.entries(where)) {
    if (cond === null) query = query.is(column, null);
    else if (Array.isArray(cond)) query = query.in(column, cond);
    else if (typeof cond === "object") {
      if (cond.gte !== undefined) query = query.gte(column, cond.gte);
      if (cond.lte !== undefined) query = query.lte(column, cond.lte);
      if (cond.neq !== undefined) {
        query = cond.neq === null ? query.not(column, "is", null) : query.neq(column, cond.neq);
      }
    } else query = query.eq(column, cond);
  }
  return query;
}

function unwrap<T>({ data, error }: { data: unknown; error: { message: string; code?: string } | null }): T {
  if (error) throw new DbError(error.message, error.code);
  return data as T;
}

export class SupabaseDb implements Db {
  constructor(private client: SupabaseClient) {}

  async select<T>(table: string, options: SelectOptions = {}) {
    let query: any = this.client.from(table).select(options.columns?.join(",") ?? "*");
    query = applyWhere(query, options.where);
    for (const order of options.order ?? []) {
      query = query.order(order.column, { ascending: order.ascending !== false, nullsFirst: false });
    }
    if (options.limit) query = query.limit(options.limit);
    return unwrap<T[]>(await query);
  }

  async one<T>(table: string, where: Where) {
    const rows = await this.select<T>(table, { where, limit: 1 });
    return rows[0] ?? null;
  }

  async insert<T>(table: string, row: Row | Row[]) {
    return unwrap<T[]>(await this.client.from(table).insert(row as any).select());
  }

  async upsert<T>(table: string, row: Row | Row[], onConflict: string) {
    return unwrap<T[]>(await this.client.from(table).upsert(row as any, { onConflict }).select());
  }

  async insertIfAbsent<T>(table: string, row: Row, onConflict: string) {
    return unwrap<T[]>(await this.client.from(table).upsert(row as any, { onConflict, ignoreDuplicates: true }).select());
  }

  async update<T>(table: string, where: Where, patch: Row) {
    const query = applyWhere(this.client.from(table).update(patch as any), where);
    return unwrap<T[]>(await query.select());
  }

  async remove(table: string, where: Where) {
    const query = applyWhere(this.client.from(table).delete(), where);
    unwrap(await query);
  }

  async rpc<T>(fn: string, args: Row) {
    return unwrap<T>(await this.client.rpc(fn, args));
  }
}
