# MCP Database Server Design

Universal MCP server supporting PostgreSQL, MySQL, SQLite, MongoDB, Redis, and MSSQL with configurable read-only or read/write access per connection. Built with Bun and TypeScript.

## Architecture

Unified adapter pattern: a single MCP server with a `DatabaseAdapter` interface implemented per database type. Config file defines named connections with type, URL, and access mode.

## Config

JSON file at `./config.json` (overridable via `--config`):

```json
{
  "connections": [
    {
      "name": "prod-postgres",
      "type": "postgresql",
      "url": "postgresql://user:pass@localhost:5432/mydb",
      "readonly": true
    },
    {
      "name": "local-mongo",
      "type": "mongodb",
      "url": "mongodb://localhost:27017/mydb",
      "readonly": false
    },
    {
      "name": "cache",
      "type": "redis",
      "url": "redis://localhost:6379",
      "readonly": true
    }
  ],
  "defaultConnection": "prod-postgres"
}
```

## MCP Tools

| Tool | Description | Blocked in readonly |
|------|-------------|---------------------|
| `list_connections` | List configured connections | No |
| `list_tables` | List tables/collections | No |
| `describe_table` | Show schema/columns/indexes | No |
| `query` | Run raw SQL/command | Write statements blocked |
| `insert_rows` | Insert rows | Yes |
| `update_rows` | Update rows by condition | Yes |
| `delete_rows` | Delete rows by condition | Yes |

All tools accept a `connection` parameter (name). Falls back to `defaultConnection`.

## DatabaseAdapter Interface

```typescript
interface DatabaseAdapter {
  connect(): Promise<void>
  disconnect(): Promise<void>
  listTables(): Promise<TableInfo[]>
  describeTable(table: string): Promise<ColumnInfo[]>
  query(sql: string): Promise<QueryResult>
  insertRows(table: string, rows: Record<string, unknown>[]): Promise<number>
  updateRows(table: string, condition: Record<string, unknown>, values: Record<string, unknown>): Promise<number>
  deleteRows(table: string, condition: Record<string, unknown>): Promise<number>
}
```

## Readonly Enforcement

Two layers:
1. Tool level: write tools reject immediately for readonly connections
2. Query level: `query` tool parses statements, blocks non-read operations

## File Structure

```
src/
  index.ts              — Entry, CLI parsing, transport setup
  config.ts             — Config loading/validation
  server.ts             — MCP server, tool registration
  adapters/
    base.ts             — DatabaseAdapter interface + types
    postgresql.ts
    mysql.ts
    sqlite.ts
    mongodb.ts
    redis.ts
    mssql.ts
  tools/
    list-connections.ts
    list-tables.ts
    describe-table.ts
    query.ts
    insert-rows.ts
    update-rows.ts
    delete-rows.ts
  utils/
    readonly-guard.ts   — Validates operations against readonly flag
```

## Transport

- stdio (default): `bun run src/index.ts --config config.json`
- SSE: `bun run src/index.ts --config config.json --sse --port 3000`

## Dependencies

- `@modelcontextprotocol/sdk` — MCP protocol
- `pg` — PostgreSQL
- `mysql2` — MySQL
- `mongodb` — MongoDB
- `ioredis` — Redis
- `tedious` — MSSQL
- `bun:sqlite` — SQLite (built-in)
