import Database from "better-sqlite3";
import type { DatabaseAdapter } from "./base.ts";
import type { TableInfo, ColumnInfo, QueryResult } from "../types.ts";

export class SQLiteAdapter implements DatabaseAdapter {
  private db: Database.Database | null = null;

  constructor(private url: string) {}

  async connect(): Promise<void> {
    this.db = new Database(this.url);
    this.db.pragma("journal_mode = WAL");
  }

  async disconnect(): Promise<void> {
    this.db?.close();
    this.db = null;
  }

  private getDb(): Database.Database {
    if (!this.db) throw new Error("Not connected");
    return this.db;
  }

  async listTables(): Promise<TableInfo[]> {
    const rows = this.getDb()
      .prepare("SELECT name, type FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'")
      .all() as { name: string; type: string }[];
    return rows.map((r) => ({ name: r.name, type: r.type }));
  }

  async describeTable(table: string): Promise<ColumnInfo[]> {
    const rows = this.getDb()
      .prepare(`PRAGMA table_info("${table}")`)
      .all() as { name: string; type: string; notnull: number; pk: number; dflt_value: string | null }[];
    return rows.map((r) => ({
      name: r.name,
      type: r.type,
      nullable: r.notnull === 0,
      primaryKey: r.pk === 1,
      defaultValue: r.dflt_value ?? undefined,
    }));
  }

  async query(sql: string): Promise<QueryResult> {
    const db = this.getDb();
    const trimmed = sql.trim().toUpperCase();

    // For non-SELECT statements, use run()
    if (!trimmed.startsWith("SELECT") && !trimmed.startsWith("PRAGMA") && !trimmed.startsWith("EXPLAIN")) {
      const result = db.prepare(sql).run();
      return {
        columns: ["changes"],
        rows: [{ changes: result.changes }],
        rowCount: 1,
      };
    }

    const rows = db.prepare(sql).all() as Record<string, unknown>[];
    const columns = rows.length > 0 ? Object.keys(rows[0]!) : [];
    return { columns, rows, rowCount: rows.length };
  }

  async insertRows(table: string, rows: Record<string, unknown>[]): Promise<number> {
    if (rows.length === 0) return 0;
    const db = this.getDb();
    const columns = Object.keys(rows[0]!);
    const placeholders = columns.map(() => "?").join(", ");
    const sql = `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${placeholders})`;
    const stmt = db.prepare(sql);
    let count = 0;
    const transaction = db.transaction(() => {
      for (const row of rows) {
        stmt.run(...columns.map((c) => row[c]));
        count++;
      }
    });
    transaction();
    return count;
  }

  async updateRows(
    table: string,
    condition: Record<string, unknown>,
    values: Record<string, unknown>,
  ): Promise<number> {
    const db = this.getDb();
    const setClauses = Object.keys(values).map((k) => `"${k}" = ?`);
    const whereClauses = Object.keys(condition).map((k) => `"${k}" = ?`);
    const sql = `UPDATE "${table}" SET ${setClauses.join(", ")} WHERE ${whereClauses.join(" AND ")}`;
    const params = [...Object.values(values), ...Object.values(condition)];
    const result = db.prepare(sql).run(...params);
    return result.changes;
  }

  async deleteRows(table: string, condition: Record<string, unknown>): Promise<number> {
    const db = this.getDb();
    const whereClauses = Object.keys(condition).map((k) => `"${k}" = ?`);
    const sql = `DELETE FROM "${table}" WHERE ${whereClauses.join(" AND ")}`;
    const result = db.prepare(sql).run(...Object.values(condition));
    return result.changes;
  }
}
