#!/usr/bin/env bun
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { resolveConfig } from "./config.ts";
import { createMcpServer } from "./server.ts";
import type { DatabaseType } from "./types.ts";

function parseArgs(args: string[]) {
  let configPath: string | undefined;
  let jsonConfig: string | undefined;
  let url: string | undefined;
  let type: DatabaseType | undefined;
  let name: string | undefined;
  let readonly = false;
  let sse = false;
  let port = 3000;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--config" && args[i + 1]) {
      configPath = args[++i]!;
    } else if (arg === "--json" && args[i + 1]) {
      jsonConfig = args[++i]!;
    } else if (arg === "--type" && args[i + 1]) {
      type = args[++i]! as DatabaseType;
    } else if (arg === "--name" && args[i + 1]) {
      name = args[++i]!;
    } else if (arg === "--readonly") {
      readonly = true;
    } else if (arg === "--sse") {
      sse = true;
    } else if (arg === "--port" && args[i + 1]) {
      port = parseInt(args[++i]!);
    } else if (!arg.startsWith("--") && !url) {
      // Positional argument = connection URL
      url = arg;
    }
  }

  return { configPath, jsonConfig, url, type, name, readonly, sse, port };
}

async function main() {
  const { configPath, jsonConfig, url, type, name, readonly, sse, port } = parseArgs(process.argv.slice(2));

  const config = resolveConfig({ configPath, jsonConfig, url, type, name, readonly });
  const { server, cleanup } = await createMcpServer(config);

  process.on("SIGINT", async () => {
    await cleanup();
    process.exit(0);
  });
  process.on("SIGTERM", async () => {
    await cleanup();
    process.exit(0);
  });

  if (sse) {
    const transports = new Map<string, SSEServerTransport>();

    const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url ?? "/", `http://${req.headers.host}`);

      if (url.pathname === "/sse" && req.method === "GET") {
        const transport = new SSEServerTransport("/messages", res);
        transports.set(transport.sessionId, transport);
        transport.onclose = () => {
          transports.delete(transport.sessionId);
        };
        await server.connect(transport);
        await transport.start();
        return;
      }

      if (url.pathname === "/messages" && req.method === "POST") {
        const sessionId = url.searchParams.get("sessionId");
        if (sessionId && transports.has(sessionId)) {
          await transports.get(sessionId)!.handlePostMessage(req, res);
          return;
        }
        res.writeHead(400, { "Content-Type": "text/plain" });
        res.end("Invalid or missing session ID");
        return;
      }

      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("MCP Database Server (SSE mode). Connect via /sse");
    });

    httpServer.listen(port, () => {
      console.error(`MCP Database Server running on SSE at http://localhost:${port}/sse`);
    });
  } else {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("MCP Database Server running on stdio");
  }
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
