import Redis from "ioredis";
import type { DatabaseAdapter } from "./base.ts";
import type { TableInfo, ColumnInfo, QueryResult } from "../types.ts";

export class RedisAdapter implements DatabaseAdapter {
  private client: Redis | null = null;

  constructor(private url: string) {}

  async connect(): Promise<void> {
    this.client = new Redis(this.url);
    await this.client.ping();
  }

  async disconnect(): Promise<void> {
    this.client?.disconnect();
    this.client = null;
  }

  private getClient(): Redis {
    if (!this.client) throw new Error("Not connected");
    return this.client;
  }

  async listTables(): Promise<TableInfo[]> {
    const keys: string[] = [];
    let cursor = "0";
    do {
      const [nextCursor, batch] = await this.getClient().scan(cursor, "COUNT", 100);
      cursor = nextCursor;
      keys.push(...batch);
    } while (cursor !== "0" && keys.length < 1000);

    const prefixes = new Set<string>();
    for (const key of keys) {
      const parts = key.split(":");
      prefixes.add(parts.length > 1 ? parts[0]! : key);
    }
    return Array.from(prefixes).map((p) => ({ name: p, type: "keyspace" }));
  }

  async describeTable(pattern: string): Promise<ColumnInfo[]> {
    const client = this.getClient();
    const keys = await client.keys(`${pattern}*`);
    const sample = keys.slice(0, 10);
    const results: ColumnInfo[] = [];
    for (const key of sample) {
      const type = await client.type(key);
      results.push({ name: key, type, nullable: false, primaryKey: false });
    }
    return results;
  }

  async query(command: string): Promise<QueryResult> {
    const parts = command.trim().split(/\s+/);
    const cmd = parts[0]!.toUpperCase();
    const args = parts.slice(1);

    const client = this.getClient();
    const result = await (client as unknown as Record<string, (...args: string[]) => Promise<unknown>>).call(
      cmd,
      ...args,
    );

    let rows: Record<string, unknown>[];
    if (result === null) {
      rows = [{ value: null }];
    } else if (typeof result === "string" || typeof result === "number") {
      rows = [{ value: result }];
    } else if (Array.isArray(result)) {
      if (cmd === "HGETALL" && result.length % 2 === 0) {
        const obj: Record<string, unknown> = {};
        for (let i = 0; i < result.length; i += 2) {
          obj[result[i] as string] = result[i + 1];
        }
        rows = [obj];
      } else {
        rows = result.map((v, i) => ({ index: i, value: v }));
      }
    } else {
      rows = [{ value: String(result) }];
    }

    const columns = rows.length > 0 ? Object.keys(rows[0]!) : [];
    return { columns, rows, rowCount: rows.length };
  }

  async insertRows(table: string, rows: Record<string, unknown>[]): Promise<number> {
    const client = this.getClient();
    let count = 0;
    for (const row of rows) {
      const key = (row.key as string) ?? `${table}:${count}`;
      const value = row.value;
      if (typeof value === "object" && value !== null) {
        const flat: Record<string, string> = {};
        for (const [k, v] of Object.entries(value)) {
          flat[k] = String(v);
        }
        await client.hset(key, flat);
      } else {
        await client.set(key, String(value));
      }
      count++;
    }
    return count;
  }

  async updateRows(
    _table: string,
    condition: Record<string, unknown>,
    values: Record<string, unknown>,
  ): Promise<number> {
    const client = this.getClient();
    const key = condition.key as string;
    if (!key) throw new Error("Redis updateRows requires 'key' in condition");
    const flat: Record<string, string> = {};
    for (const [k, v] of Object.entries(values)) {
      flat[k] = String(v);
    }
    await client.hset(key, flat);
    return 1;
  }

  async deleteRows(_table: string, condition: Record<string, unknown>): Promise<number> {
    const client = this.getClient();
    const key = condition.key as string;
    if (!key) throw new Error("Redis deleteRows requires 'key' in condition");
    return await client.del(key);
  }
}
