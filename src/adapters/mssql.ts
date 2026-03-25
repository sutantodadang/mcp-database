import { Connection, Request as TdsRequest } from "tedious";
import type { DatabaseAdapter } from "./base.ts";
import type { TableInfo, ColumnInfo, QueryResult } from "../types.ts";

function parseConnectionUrl(url: string) {
  const parsed = new URL(url);
  return {
    server: parsed.hostname,
    port: parseInt(parsed.port || "1433"),
    database: parsed.pathname.slice(1),
    userName: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
  };
}

function execSql(
  connection: Connection,
  sql: string,
): Promise<{ columns: string[]; rows: Record<string, unknown>[] }> {
  return new Promise((resolve, reject) => {
    const rows: Record<string, unknown>[] = [];
    const columns: string[] = [];
    const request = new TdsRequest(sql, (err) => {
      if (err) reject(err);
      else resolve({ columns, rows });
    });
    request.on("columnMetadata", (cols) => {
      for (const col of cols) columns.push(col.colName);
    });
    request.on("row", (rowColumns) => {
      const row: Record<string, unknown> = {};
      for (const col of rowColumns) row[col.metadata.colName] = col.value;
      rows.push(row);
    });
    connection.execSql(request);
  });
}

export class MSSQLAdapter implements DatabaseAdapter {
  private connection: Connection | null = null;

  constructor(private url: string) {}

  async connect(): Promise<void> {
    const config = parseConnectionUrl(this.url);
    return new Promise((resolve, reject) => {
      this.connection = new Connection({
        server: config.server,
        authentication: {
          type: "default",
          options: { userName: config.userName, password: config.password },
        },
        options: {
          database: config.database,
          port: config.port,
          trustServerCertificate: true,
          encrypt: true,
        },
      });
      this.connection.on("connect", (err) => {
        if (err) reject(err);
        else resolve();
      });
      this.connection.connect();
    });
  }

  async disconnect(): Promise<void> {
    return new Promise((resolve) => {
      if (this.connection) {
        this.connection.on("end", () => resolve());
        this.connection.close();
      } else {
        resolve();
      }
    });
  }

  private getConn(): Connection {
    if (!this.connection) throw new Error("Not connected");
    return this.connection;
  }

  async listTables(): Promise<TableInfo[]> {
    const { rows } = await execSql(
      this.getConn(),
      `SELECT TABLE_NAME as name, TABLE_TYPE as type FROM INFORMATION_SCHEMA.TABLES ORDER BY TABLE_NAME`,
    );
    return rows.map((r) => ({
      name: r.name as string,
      type: r.type === "BASE TABLE" ? "table" : "view",
    }));
  }

  async describeTable(table: string): Promise<ColumnInfo[]> {
    const { rows } = await execSql(
      this.getConn(),
      `SELECT c.COLUMN_NAME, c.DATA_TYPE, c.IS_NULLABLE, c.COLUMN_DEFAULT,
        CASE WHEN pk.COLUMN_NAME IS NOT NULL THEN 1 ELSE 0 END as IS_PK
      FROM INFORMATION_SCHEMA.COLUMNS c
      LEFT JOIN (
        SELECT ku.COLUMN_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc
        JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE ku ON tc.CONSTRAINT_NAME = ku.CONSTRAINT_NAME
        WHERE tc.TABLE_NAME = '${table}' AND tc.CONSTRAINT_TYPE = 'PRIMARY KEY'
      ) pk ON c.COLUMN_NAME = pk.COLUMN_NAME
      WHERE c.TABLE_NAME = '${table}'
      ORDER BY c.ORDINAL_POSITION`,
    );
    return rows.map((r) => ({
      name: r.COLUMN_NAME as string,
      type: r.DATA_TYPE as string,
      nullable: r.IS_NULLABLE === "YES",
      primaryKey: r.IS_PK === 1,
      defaultValue: (r.COLUMN_DEFAULT as string) ?? undefined,
    }));
  }

  async query(sql: string): Promise<QueryResult> {
    const { columns, rows } = await execSql(this.getConn(), sql);
    return { columns, rows, rowCount: rows.length };
  }

  async insertRows(table: string, rows: Record<string, unknown>[]): Promise<number> {
    if (rows.length === 0) return 0;
    let count = 0;
    for (const row of rows) {
      const columns = Object.keys(row);
      const values = columns.map((c) => {
        const v = row[c];
        if (v === null) return "NULL";
        return typeof v === "string" ? `'${v.replace(/'/g, "''")}'` : String(v);
      });
      await execSql(
        this.getConn(),
        `INSERT INTO [${table}] (${columns.map((c) => `[${c}]`).join(", ")}) VALUES (${values.join(", ")})`,
      );
      count++;
    }
    return count;
  }

  async updateRows(
    table: string,
    condition: Record<string, unknown>,
    values: Record<string, unknown>,
  ): Promise<number> {
    const setClauses = Object.entries(values).map(([k, v]) => {
      if (v === null) return `[${k}] = NULL`;
      const val = typeof v === "string" ? `'${v.replace(/'/g, "''")}'` : String(v);
      return `[${k}] = ${val}`;
    });
    const whereClauses = Object.entries(condition).map(([k, v]) => {
      if (v === null) return `[${k}] IS NULL`;
      const val = typeof v === "string" ? `'${v.replace(/'/g, "''")}'` : String(v);
      return `[${k}] = ${val}`;
    });
    const { rows } = await execSql(
      this.getConn(),
      `UPDATE [${table}] SET ${setClauses.join(", ")} WHERE ${whereClauses.join(" AND ")}; SELECT @@ROWCOUNT as affected`,
    );
    return (rows[0]?.affected as number) ?? 0;
  }

  async deleteRows(table: string, condition: Record<string, unknown>): Promise<number> {
    const whereClauses = Object.entries(condition).map(([k, v]) => {
      if (v === null) return `[${k}] IS NULL`;
      const val = typeof v === "string" ? `'${v.replace(/'/g, "''")}'` : String(v);
      return `[${k}] = ${val}`;
    });
    const { rows } = await execSql(
      this.getConn(),
      `DELETE FROM [${table}] WHERE ${whereClauses.join(" AND ")}; SELECT @@ROWCOUNT as affected`,
    );
    return (rows[0]?.affected as number) ?? 0;
  }
}
