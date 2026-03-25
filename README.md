# mcp-database

Universal MCP server for database access. Connect to PostgreSQL, MySQL, SQLite, MongoDB, Redis, and MSSQL with configurable read-only or read/write access per connection.

Built with Bun and TypeScript. Works with `npx`, `bunx`, or direct install.

## Install

```bash
# Via npx (no install needed)
npx -y mcp-database postgresql://user:pass@localhost:5432/mydb

# Via bunx
bunx -y mcp-database postgresql://user:pass@localhost:5432/mydb

# Or install globally
npm install -g mcp-database
```

## Quick Start

The simplest way — just pass a connection URL:

```bash
mcp-database postgresql://user:pass@localhost:5432/mydb
```

The database type is auto-detected from the URL scheme. Add `--readonly` to block write operations:

```bash
mcp-database --readonly postgresql://user:pass@localhost:5432/mydb
```

## Configuration

There are multiple ways to configure the server, from simple to advanced.

### Option 1: Connection URL (simplest)

Pass a database URL directly as a positional argument. Type is auto-detected.

```bash
mcp-database postgresql://user:pass@localhost:5432/mydb
mcp-database mysql://user:pass@localhost:3306/mydb
mcp-database mongodb://localhost:27017/mydb
mcp-database redis://localhost:6379
mcp-database ./data.sqlite
mcp-database --readonly --type mssql "sqlserver://localhost:1433;database=mydb"
```

**Supported flags:**
- `--readonly` — block all write operations
- `--type <type>` — override auto-detection (`postgresql`, `mysql`, `sqlite`, `mongodb`, `redis`, `mssql`)
- `--name <name>` — custom connection name (defaults to database type)

### Option 2: Environment Variables

```bash
MCP_DATABASE_URL=postgresql://user:pass@localhost:5432/mydb mcp-database
MCP_DATABASE_READONLY=true mcp-database
```

### Option 3: Config File (multiple databases)

```bash
mcp-database --config ./config.json
```

```json
{
  "connections": [
    {
      "name": "prod-pg",
      "type": "postgresql",
      "url": "postgresql://user:pass@localhost:5432/mydb",
      "readonly": true
    },
    {
      "name": "local-sqlite",
      "type": "sqlite",
      "url": "./data.db",
      "readonly": false
    }
  ],
  "defaultConnection": "prod-pg"
}
```

### Option 4: Inline JSON

Via argument:

```bash
mcp-database --json '{"connections":[{"name":"pg","type":"postgresql","url":"postgresql://localhost/mydb","readonly":true}]}'
```

Via environment variable:

```bash
MCP_DATABASE_CONFIG='{"connections":[...]}' mcp-database
```

### Configuration Priority

When multiple sources are present, the first match wins:

1. `--json` flag
2. `MCP_DATABASE_CONFIG` env var
3. `MCP_DATABASE_URL` env var
4. Positional URL argument
5. `--config` file path
6. `./config.json` (default fallback)

## Claude Desktop / Claude Code Integration

Add to your MCP client config (`claude_desktop_config.json` or `.claude/settings.json`):

### Single database (simple URL)

```json
{
  "mcpServers": {
    "my-db": {
      "command": "npx",
      "args": ["-y", "mcp-database", "postgresql://user:pass@localhost:5432/mydb"]
    }
  }
}
```

### Single database (read-only)

```json
{
  "mcpServers": {
    "my-db": {
      "command": "npx",
      "args": ["-y", "mcp-database", "--readonly", "postgresql://user:pass@localhost:5432/mydb"]
    }
  }
}
```

### Single database (env var, keeps secrets out of args)

```json
{
  "mcpServers": {
    "my-db": {
      "command": "npx",
      "args": ["-y", "mcp-database"],
      "env": {
        "MCP_DATABASE_URL": "postgresql://user:pass@localhost:5432/mydb",
        "MCP_DATABASE_READONLY": "true"
      }
    }
  }
}
```

### Multiple databases (inline JSON via env)

```json
{
  "mcpServers": {
    "all-dbs": {
      "command": "npx",
      "args": ["-y", "mcp-database"],
      "env": {
        "MCP_DATABASE_CONFIG": "{\"connections\":[{\"name\":\"prod-pg\",\"type\":\"postgresql\",\"url\":\"postgresql://user:pass@localhost:5432/mydb\",\"readonly\":true},{\"name\":\"analytics\",\"type\":\"mongodb\",\"url\":\"mongodb://localhost:27017/analytics\",\"readonly\":false}]}"
      }
    }
  }
}
```

### Multiple databases (config file)

```json
{
  "mcpServers": {
    "all-dbs": {
      "command": "npx",
      "args": ["-y", "mcp-database", "--config", "/absolute/path/to/config.json"]
    }
  }
}
```

### Using Bun instead of Node

Replace `npx` with `bunx` in any of the examples above:

```json
{
  "mcpServers": {
    "my-db": {
      "command": "bunx",
      "args": ["-y", "mcp-database", "postgresql://user:pass@localhost:5432/mydb"]
    }
  }
}
```

## Tools

| Tool | Description | Read-only safe |
|------|-------------|:--------------:|
| `list_connections` | List all configured database connections | Yes |
| `list_tables` | List tables, collections, or key patterns | Yes |
| `describe_table` | Show schema/structure of a table or collection | Yes |
| `query` | Run SQL queries, Redis commands, or MongoDB queries | Yes |
| `insert_rows` | Insert new rows/documents | No |
| `update_rows` | Update rows/documents by condition | No |
| `delete_rows` | Delete rows/documents by condition | No |

All tools accept an optional `connection` parameter. If omitted, uses `defaultConnection`.

Write tools (`insert_rows`, `update_rows`, `delete_rows`) are blocked on connections with `readonly: true`.

## Database-Specific Usage

### SQL Databases (PostgreSQL, MySQL, SQLite, MSSQL)

The `query` tool runs raw SQL:

```sql
SELECT * FROM users WHERE age > 25 LIMIT 10
```

### MongoDB

The `query` tool accepts a JSON string:

```json
{
  "collection": "users",
  "method": "find",
  "filter": { "age": { "$gt": 25 } }
}
```

Supported methods: `find`, `aggregate`, `countDocuments`, `distinct`

### Redis

The `query` tool accepts raw Redis commands:

```
GET mykey
HGETALL myhash
KEYS user:*
```

For `insert_rows`, pass `{"key": "mykey", "value": "myvalue"}` or `{"key": "myhash", "value": {"field1": "val1"}}`.

### SQLite

The `url` is the file path (e.g., `./data.db`) or `:memory:` for in-memory databases.

## Transport Modes

### stdio (default)

Used by Claude Desktop, Claude Code, and most MCP clients:

```bash
mcp-database postgresql://localhost:5432/mydb
```

### SSE (HTTP server)

For web-based MCP clients:

```bash
mcp-database --sse --port 3000 postgresql://localhost:5432/mydb
```

## Connection String Formats

| Database | URL Format |
|----------|-----------|
| PostgreSQL | `postgresql://user:pass@host:5432/dbname` |
| MySQL | `mysql://user:pass@host:3306/dbname` |
| SQLite | `./path/to/file.db` or `:memory:` |
| MongoDB | `mongodb://host:27017/dbname` or `mongodb+srv://...` |
| Redis | `redis://host:6379` or `rediss://host:6379` |
| MSSQL | `mssql://user:pass@host:1433/dbname` |

## Development

```bash
# Install dependencies
bun install

# Dev mode (watch)
bun run dev

# Build for npm
bun run build

# Run with config file
bun run start -- --config ./config.json

# Run with URL directly
bun run start -- postgresql://localhost:5432/mydb
```

## Publishing

```bash
npm login
npm publish --access public
```

## License

MIT
