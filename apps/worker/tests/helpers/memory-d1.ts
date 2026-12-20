import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Lightweight in-memory Cloudflare D1 adapter backed by real SQLite (`node:sqlite`).
 * Executes actual migrations (0001_initial_schema.sql & 0002_seed_demo_data.sql)
 * so integration tests verify real SQL constraints, joins, and state transitions.
 */
export function createMemoryD1(seed = true): D1Database {
  const sqlite = new DatabaseSync(':memory:');
  const migDir = path.resolve(__dirname, '../../migrations');
  sqlite.exec(fs.readFileSync(path.join(migDir, '0001_initial_schema.sql'), 'utf-8'));
  sqlite.exec(fs.readFileSync(path.join(migDir, '0003_dev_temp_uploads.sql'), 'utf-8'));
  if (seed) {
    sqlite.exec(fs.readFileSync(path.join(migDir, '0002_seed_demo_data.sql'), 'utf-8'));
  }

  class Statement {
    private args: unknown[] = [];
    constructor(private sql: string) {}
    bind(...params: unknown[]) {
      this.args = params.map((p) => (p === undefined ? null : p));
      return this;
    }
    async first<T = Record<string, unknown>>(col?: string): Promise<T | null> {
      const stmt = sqlite.prepare(this.sql);
      const row = stmt.get(...(this.args as never[])) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (col) return (row[col] as T) ?? null;
      return row as T;
    }
    async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
      const stmt = sqlite.prepare(this.sql);
      const results = stmt.all(...(this.args as never[])) as T[];
      return { results, success: true, meta: { changes: 0, duration: 0, last_row_id: 0, rows_read: results.length, rows_written: 0, size_after: 0, served_by: 'memory-sqlite', changed_db: false } };
    }
    async run(): Promise<D1Result> {
      const stmt = sqlite.prepare(this.sql);
      const info = stmt.run(...(this.args as never[]));
      return {
        results: [],
        success: true,
        meta: {
          changes: Number(info.changes ?? 0),
          duration: 0,
          last_row_id: Number(info.lastInsertRowid ?? 0),
          rows_read: 0,
          rows_written: Number(info.changes ?? 0),
          size_after: 0,
          served_by: 'memory-sqlite',
          changed_db: Number(info.changes ?? 0) > 0,
        },
      };
    }
  }

  return {
    prepare(query: string) {
      return new Statement(query) as unknown as D1PreparedStatement;
    },
    async batch(statements: D1PreparedStatement[]) {
      const out: D1Result[] = [];
      for (const s of statements) {
        out.push(await s.run());
      }
      return out;
    },
    async exec(query: string) {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    withSession() {
      return this as unknown as D1DatabaseSession;
    },
    async dump() {
      return new ArrayBuffer(0);
    },
  } as unknown as D1Database;
}

export function getSetCookies(res: Response): string[] {
  const headers = res.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof headers.getSetCookie === 'function') {
    return headers.getSetCookie();
  }
  const raw = res.headers.get('set-cookie');
  return raw ? [raw] : [];
}

export function createMemoryR2(): R2Bucket {
  const store = new Map<string, { body: Uint8Array; httpMetadata?: R2HTTPMetadata }>();
  return {
    async put(key: string, value: ArrayBuffer | Uint8Array | string, options?: R2PutOptions) {
      const bytes =
        value instanceof Uint8Array
          ? value
          : value instanceof ArrayBuffer
            ? new Uint8Array(value)
            : new TextEncoder().encode(String(value));
      store.set(key, { body: bytes, httpMetadata: options?.httpMetadata as R2HTTPMetadata });
      return { key, size: bytes.byteLength } as R2Object;
    },
    async get(key: string) {
      const entry = store.get(key);
      if (!entry) return null;
      return {
        key,
        size: entry.body.byteLength,
        httpMetadata: entry.httpMetadata,
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(entry.body);
            controller.close();
          },
        }),
        async arrayBuffer() {
          return entry.body.slice().buffer;
        },
        writeHttpMetadata(headers: Headers) {
          if (entry.httpMetadata?.contentType) headers.set('content-type', entry.httpMetadata.contentType);
        },
      } as unknown as R2ObjectBody;
    },
  } as unknown as R2Bucket;
}
