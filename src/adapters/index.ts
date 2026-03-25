import type { ConnectionConfig } from "../types.ts";
import type { DatabaseAdapter } from "./base.ts";
import { SQLiteAdapter } from "./sqlite.ts";
import { PostgreSQLAdapter } from "./postgresql.ts";
import { MySQLAdapter } from "./mysql.ts";
import { MongoDBAdapter } from "./mongodb.ts";
import { RedisAdapter } from "./redis.ts";
import { MSSQLAdapter } from "./mssql.ts";

export function createAdapter(config: ConnectionConfig): DatabaseAdapter {
  switch (config.type) {
    case "sqlite":
      return new SQLiteAdapter(config.url);
    case "postgresql":
      return new PostgreSQLAdapter(config.url);
    case "mysql":
      return new MySQLAdapter(config.url);
    case "mongodb":
      return new MongoDBAdapter(config.url);
    case "redis":
      return new RedisAdapter(config.url);
    case "mssql":
      return new MSSQLAdapter(config.url);
    default:
      throw new Error(`Unsupported database type: ${(config as { type: string }).type}`);
  }
}

export type { DatabaseAdapter } from "./base.ts";
