/** Minimální typy pro Cloudflare Pages Functions a D1 (bez závislosti na balíčku s typy). */
export interface D1Result<T = unknown> { results?: T[]; success: boolean; meta?: { changes?: number } }
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = unknown>(): Promise<T | null>;
  run(): Promise<D1Result>;
  all<T = unknown>(): Promise<D1Result<T>>;
}
export interface D1Database {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<D1Result[]>;
}
export interface Env { DB: D1Database }
export interface Ctx { request: Request; env: Env }
export type Handler = (ctx: Ctx) => Promise<Response> | Response;
