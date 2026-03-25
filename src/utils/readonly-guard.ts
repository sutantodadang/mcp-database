const SQL_WRITE_PATTERNS =
  /^\s*(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|REPLACE|MERGE|GRANT|REVOKE)\b/i;

const REDIS_WRITE_COMMANDS = new Set([
  "SET", "DEL", "HSET", "HDEL", "LPUSH", "RPUSH", "LPOP", "RPOP",
  "SADD", "SREM", "ZADD", "ZREM", "EXPIRE", "PERSIST", "RENAME",
  "FLUSHDB", "FLUSHALL", "MSET", "APPEND", "INCR", "DECR",
  "SETEX", "SETNX", "GETSET", "LSET", "LREM",
]);

const MONGO_WRITE_METHODS = new Set([
  "insertOne", "insertMany", "updateOne", "updateMany",
  "deleteOne", "deleteMany", "replaceOne", "bulkWrite",
  "findOneAndUpdate", "findOneAndReplace", "findOneAndDelete",
  "drop", "createIndex", "dropIndex",
]);

export function isWriteQuery(query: string, dbType: string): boolean {
  if (dbType === "redis") {
    const cmd = query.trim().split(/\s+/)[0]?.toUpperCase() ?? "";
    return REDIS_WRITE_COMMANDS.has(cmd);
  }

  if (dbType === "mongodb") {
    try {
      const parsed = JSON.parse(query);
      return MONGO_WRITE_METHODS.has(parsed.method);
    } catch {
      return false;
    }
  }

  // SQL databases
  return SQL_WRITE_PATTERNS.test(query);
}

export function assertNotReadonly(readonly: boolean, connectionName: string, operation: string): void {
  if (readonly) {
    throw new Error(`Connection "${connectionName}" is read-only. Cannot perform: ${operation}`);
  }
}
