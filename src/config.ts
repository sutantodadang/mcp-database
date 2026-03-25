import { readFileSync, existsSync } from "fs";
import type { AppConfig, DatabaseType } from "./types.ts";

const VALID_TYPES: DatabaseType[] = ["postgresql", "mysql", "sqlite", "mongodb", "redis", "mssql"];

function validateConfig(config: AppConfig): AppConfig {
  if (!config.connections || !Array.isArray(config.connections) || config.connections.length === 0) {
    throw new Error("Config must have at least one connection");
  }

  const names = new Set<string>();
  for (const conn of config.connections) {
    if (!conn.name || !conn.type || !conn.url) {
      throw new Error("Connection missing required fields: name, type, url");
    }
    if (!VALID_TYPES.includes(conn.type)) {
      throw new Error(
        `Invalid database type "${conn.type}" for connection "${conn.name}". Valid: ${VALID_TYPES.join(", ")}`,
      );
    }
    if (names.has(conn.name)) {
      throw new Error(`Duplicate connection name: "${conn.name}"`);
    }
    names.add(conn.name);
    conn.readonly = conn.readonly ?? false;
  }

  config.defaultConnection = config.defaultConnection ?? config.connections[0]!.name;
  if (!names.has(config.defaultConnection)) {
    throw new Error(`Default connection "${config.defaultConnection}" not found in connections`);
  }

  return config;
}

/** Load config from a JSON file path */
export function loadConfigFromFile(configPath: string): AppConfig {
  if (!existsSync(configPath)) {
    throw new Error(`Config file not found: ${configPath}`);
  }
  const raw = readFileSync(configPath, "utf-8");
  const config = JSON.parse(raw) as AppConfig;
  return validateConfig(config);
}

/** Parse config from inline JSON string (--json flag or MCP_DATABASE_CONFIG env) */
export function loadConfigFromJson(jsonString: string): AppConfig {
  const config = JSON.parse(jsonString) as AppConfig;
  return validateConfig(config);
}

/** Auto-detect database type from a connection URL */
function detectType(url: string): DatabaseType {
  if (url.startsWith("postgresql://") || url.startsWith("postgres://")) return "postgresql";
  if (url.startsWith("mysql://")) return "mysql";
  if (url.startsWith("mongodb://") || url.startsWith("mongodb+srv://")) return "mongodb";
  if (url.startsWith("redis://") || url.startsWith("rediss://")) return "redis";
  if (url.endsWith(".db") || url.endsWith(".sqlite") || url.endsWith(".sqlite3") || url === ":memory:") return "sqlite";
  if (url.startsWith("mssql://") || url.startsWith("sqlserver://")) return "mssql";
  throw new Error(`Cannot auto-detect database type from URL: "${url}". Use --type to specify.`);
}

/** Build config from a simple connection URL (like mcp-postgres style) */
export function loadConfigFromUrl(url: string, opts: { type?: DatabaseType; name?: string; readonly?: boolean } = {}): AppConfig {
  const type = opts.type ?? detectType(url);
  const name = opts.name ?? type;
  const config: AppConfig = {
    connections: [{ name, type, url, readonly: opts.readonly ?? false }],
    defaultConnection: name,
  };
  return validateConfig(config);
}

/**
 * Resolve config from multiple sources (priority order):
 * 1. Inline JSON string (--json flag)
 * 2. Environment variable MCP_DATABASE_CONFIG (JSON string)
 * 3. Environment variable MCP_DATABASE_URL (simple connection URL)
 * 4. Config file path (--config flag, defaults to ./config.json)
 * 5. Direct URL argument (like mcp-postgres)
 */
export function resolveConfig(args: {
  configPath?: string;
  jsonConfig?: string;
  url?: string;
  type?: DatabaseType;
  name?: string;
  readonly?: boolean;
}): AppConfig {
  // 1. Inline JSON from --json flag
  if (args.jsonConfig) {
    return loadConfigFromJson(args.jsonConfig);
  }

  // 2. Environment variable (full JSON config)
  if (process.env.MCP_DATABASE_CONFIG) {
    return loadConfigFromJson(process.env.MCP_DATABASE_CONFIG);
  }

  // 3. Environment variable (simple URL)
  if (process.env.MCP_DATABASE_URL) {
    return loadConfigFromUrl(process.env.MCP_DATABASE_URL, {
      type: (process.env.MCP_DATABASE_TYPE as DatabaseType) ?? undefined,
      readonly: process.env.MCP_DATABASE_READONLY === "true",
    });
  }

  // 4. Direct URL argument
  if (args.url) {
    return loadConfigFromUrl(args.url, {
      type: args.type,
      name: args.name,
      readonly: args.readonly,
    });
  }

  // 5. Config file
  if (args.configPath) {
    return loadConfigFromFile(args.configPath);
  }

  // 6. Default config file
  if (existsSync("./config.json")) {
    return loadConfigFromFile("./config.json");
  }

  throw new Error(
    "No configuration provided. Use one of:\n" +
    "  mcp-database <connection-url>                    # simple URL\n" +
    "  mcp-database --config ./config.json              # config file\n" +
    "  mcp-database --json '{\"connections\":[...]}'       # inline JSON\n" +
    "  MCP_DATABASE_URL=postgres://... mcp-database     # env variable\n" +
    "  MCP_DATABASE_CONFIG='{...}' mcp-database         # env variable (full JSON)"
  );
}
