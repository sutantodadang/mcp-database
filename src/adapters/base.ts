import type { TableInfo, ColumnInfo, QueryResult } from "../types.ts";

export interface DatabaseAdapter {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  listTables(): Promise<TableInfo[]>;
  describeTable(table: string): Promise<ColumnInfo[]>;
  query(sql: string): Promise<QueryResult>;
  insertRows(table: string, rows: Record<string, unknown>[]): Promise<number>;
  updateRows(table: string, condition: Record<string, unknown>, values: Record<string, unknown>): Promise<number>;
  deleteRows(table: string, condition: Record<string, unknown>): Promise<number>;
}
