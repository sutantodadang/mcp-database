import mysql from "mysql2/promise";
import type { DatabaseAdapter } from "./base.ts";
import type { TableInfo, ColumnInfo, QueryResult } from "../types.ts";

export class MySQLAdapter implements DatabaseAdapter {
  private pool: mysql.Pool | null = null;
  private database = "";

  constructor(private url: string) {}

  async connect(): Promise<void> {
    this.pool = mysql.createPool(this.url);
    const [rows] = await this.pool.query("SELECT DATABASE() as db");
    this.database = (rows as Record<string, unknown>[])[0]!.db as string;
  }

  async disconnect(): Promise<void> {
    await this.pool?.end();
    this.pool = null;
  }

  private getPool(): mysql.Pool {
    if (!this.pool) throw new Error("Not connected");
    return this.pool;
  }

  async listTables(): Promise<TableInfo[]> {
    const [rows] = await this.getPool().query(
      `SELECT TABLE_NAME as name, TABLE_TYPE as type
       FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = ?`,
      [this.database],
    );
    return (rows as Record<string, unknown>[]).map((r) => ({
      name: r.name as string,
      type: r.type === "BASE TABLE" ? "table" : "view",
    }));
  }

  async describeTable(table: string): Promise<ColumnInfo[]> {
    const [rows] = await this.getPool().query(
      `SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_KEY, COLUMN_DEFAULT
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
       ORDER BY ORDINAL_POSITION`,
      [this.database, table],
    );
    return (rows as Record<string, unknown>[]).map((r) => ({
      name: r.COLUMN_NAME as string,
      type: r.DATA_TYPE as string,
      nullable: r.IS_NULLABLE === "YES",
      primaryKey: r.COLUMN_KEY === "PRI",
      defaultValue: (r.COLUMN_DEFAULT as string) ?? undefined,
    }));
  }

  async query(sql: string): Promise<QueryResult> {
    const [rows, fields] = await this.getPool().query(sql);
    const resultRows = Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [];
    return {
      columns: fields ? (fields as mysql.FieldPacket[]).map((f) => f.name) : [],
      rows: resultRows,
      rowCount: resultRows.length,
    };
  }

  async insertRows(table: string, rows: Record<string, unknown>[]): Promise<number> {
    if (rows.length === 0) return 0;
    const pool = this.getPool();
    const columns = Object.keys(rows[0]!);
    let count = 0;
    for (const row of rows) {
      const values = columns.map((c) => row[c]);
      const placeholders = columns.map(() => "?").join(", ");
      const sql = `INSERT INTO \`${table}\` (${columns.map((c) => `\`${c}\``).join(", ")}) VALUES (${placeholders})`;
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
    const setClauses = Object.keys(values).map((k) => `\`${k}\` = ?`);
    const whereClauses = Object.keys(condition).map((k) => `\`${k}\` = ?`);
    const sql = `UPDATE \`${table}\` SET ${setClauses.join(", ")} WHERE ${whereClauses.join(" AND ")}`;
    const params = [...Object.values(values), ...Object.values(condition)];
    const [result] = await pool.query(sql, params);
    return (result as mysql.ResultSetHeader).affectedRows ?? 0;
  }

  async deleteRows(table: string, condition: Record<string, unknown>): Promise<number> {
    const pool = this.getPool();
    const whereClauses = Object.keys(condition).map((k) => `\`${k}\` = ?`);
    const sql = `DELETE FROM \`${table}\` WHERE ${whereClauses.join(" AND ")}`;
    const [result] = await pool.query(sql, Object.values(condition));
    return (result as mysql.ResultSetHeader).affectedRows ?? 0;
  }
}
