export type DatabaseType = "postgresql" | "mysql" | "sqlite" | "mongodb" | "redis" | "mssql";

export interface ConnectionConfig {
  name: string;
  type: DatabaseType;
  url: string;
  readonly: boolean;
}

export interface AppConfig {
  connections: ConnectionConfig[];
  defaultConnection: string;
}

export interface TableInfo {
  name: string;
  type?: string;
}

export interface ColumnInfo {
  name: string;
  type: string;
  nullable: boolean;
  primaryKey: boolean;
  defaultValue?: string;
}

export interface QueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
}
