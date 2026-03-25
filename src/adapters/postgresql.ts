import pg from "pg";
import type { DatabaseAdapter } from "./base.ts";
import type { TableInfo, ColumnInfo, QueryResult } from "../types.ts";

export class PostgreSQLAdapter implements DatabaseAdapter {
  private pool: pg.Pool | null = null;

  constructor(private url: string) {}

  async connect(): Promise<void> {
    this.pool = new pg.Pool({ connectionString: this.url });
    const client = await this.pool.connect();
    client.release();
  }

  async disconnect(): Promise<void> {
    await this.pool?.end();
    this.pool = null;
  }

  private getPool(): pg.Pool {
    if (!this.pool) throw new Error("Not connected");
    return this.pool;
  }

  async listTables(): Promise<TableInfo[]> {
    const result = await this.getPool().query(
      `SELECT table_name as name, table_type as type
       FROM information_schema.tables
       WHERE table_schema = 'public'
       ORDER BY table_name`,
    );
    return result.rows.map((r: Record<string, unknown>) => ({
      name: r.name as string,
      type: r.type === "BASE TABLE" ? "table" : "view",
    }));
  }

  async describeTable(table: string): Promise<ColumnInfo[]> {
    const result = await this.getPool().query(
      `SELECT c.column_name, c.data_type, c.is_nullable, c.column_default,
        CASE WHEN pk.column_name IS NOT NULL THEN true ELSE false END as is_pk
      FROM information_schema.columns c
      LEFT JOIN (
        SELECT ku.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage ku ON tc.constraint_name = ku.constraint_name
        WHERE tc.table_name = $1 AND tc.constraint_type = 'PRIMARY KEY'
      ) pk ON c.column_name = pk.column_name
      WHERE c.table_name = $1 AND c.table_schema = 'public'
      ORDER BY c.ordinal_position`,
      [table],
    );
    return result.rows.map((r: Record<string, unknown>) => ({
      name: r.column_name as string,
      type: r.data_type as string,
      nullable: r.is_nullable === "YES",
      primaryKey: r.is_pk as boolean,
      defaultValue: (r.column_default as string) ?? undefined,
    }));
  }

  async query(sql: string): Promise<QueryResult> {
    const result = await this.getPool().query(sql);
    return {
      columns: result.fields?.map((f) => f.name) ?? [],
      rows: result.rows ?? [],
      rowCount: result.rowCount ?? 0,
    };
  }

  async insertRows(table: string, rows: Record<string, unknown>[]): Promise<number> {
    if (rows.length === 0) return 0;
    const pool = this.getPool();
    const columns = Object.keys(rows[0]!);
    let count = 0;
    for (const row of rows) {
      const values = columns.map((c) => row[c]);
      const placeholders = columns.map((_, i) => `$${i + 1}`).join(", ");
      const sql = `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${placeholders})`;
      await pool.query(sql, values);
      count++;
    }
    return count;
  }

  async updateRows(
    table: string,
    condition: Record<string, unknown>,
    values: Record<string, unknown>,
  ): Promise<number> {
    const pool = this.getPool();
    const valKeys = Object.keys(values);
    const condKeys = Object.keys(condition);
    let paramIdx = 1;
    const setClauses = valKeys.map((k) => `"${k}" = $${paramIdx++}`);
    const whereClauses = condKeys.map((k) => `"${k}" = $${paramIdx++}`);
    const sql = `UPDATE "${table}" SET ${setClauses.join(", ")} WHERE ${whereClauses.join(" AND ")}`;
    const params = [...Object.values(values), ...Object.values(condition)];
    const result = await pool.query(sql, params);
    return result.rowCount ?? 0;
  }

  async deleteRows(table: string, condition: Record<string, unknown>): Promise<number> {
    const pool = this.getPool();
    const condKeys = Object.keys(condition);
    const whereClauses = condKeys.map((k, i) => `"${k}" = $${i + 1}`);
    const sql = `DELETE FROM "${table}" WHERE ${whereClauses.join(" AND ")}`;
    const result = await pool.query(sql, Object.values(condition));
    return result.rowCount ?? 0;
  }
}
