/**
 * The small data-access surface the whole app uses. Two adapters implement it:
 * Supabase (production) and embedded PGlite running the same migrations (local mode).
 * In both, a user-scoped Db runs under RLS as that user; only the admin Db bypasses it.
 */

export type Primitive = string | number | boolean | null;

export type Condition =
  | Primitive
  | string[]
  | { gte?: string | number; lte?: string | number; neq?: Primitive };

export type Where = Record<string, Condition>;

export type SelectOptions = {
  where?: Where;
  order?: { column: string; ascending?: boolean }[];
  limit?: number;
  columns?: string[];
};

export type Row = Record<string, unknown>;

export interface Db {
  select<T = Row>(table: string, options?: SelectOptions): Promise<T[]>;
  one<T = Row>(table: string, where: Where): Promise<T | null>;
  insert<T = Row>(table: string, row: Row | Row[]): Promise<T[]>;
  update<T = Row>(table: string, where: Where, patch: Row): Promise<T[]>;
  upsert<T = Row>(table: string, row: Row | Row[], onConflict: string): Promise<T[]>;
  /** Inserts unless the conflict target already exists. Returns no rows on a duplicate, so it can claim work exactly once. */
  insertIfAbsent<T = Row>(table: string, row: Row, onConflict: string): Promise<T[]>;
  remove(table: string, where: Where): Promise<void>;
  rpc<T = unknown>(fn: string, args: Row): Promise<T>;
}

export class DbError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = "DbError";
  }
}
