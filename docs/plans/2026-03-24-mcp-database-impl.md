# MCP Database Server Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a universal MCP server supporting PostgreSQL, MySQL, SQLite, MongoDB, Redis, and MSSQL with per-connection read-only or read/write access.

**Architecture:** Unified adapter pattern — single MCP server, `DatabaseAdapter` interface per DB type, JSON config for named connections with access modes. All tools accept a `connection` param to target a specific database.

**Tech Stack:** Bun, TypeScript, `@modelcontextprotocol/sdk`, `zod`, `pg`, `mysql2`, `mongodb`, `ioredis`, `tedious`, `bun:sqlite`

---

### Task 1: Project Scaffolding

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `config.example.json`
- Create: `src/index.ts` (placeholder)

**Step 1: Initialize project and install deps**

**Step 2: Create tsconfig.json, config.example.json, placeholder src/index.ts**

**Step 3: Verify it runs and commit**

---

### Task 2: Config Loading and Validation

**Files:**
- Create: `src/config.ts`
- Create: `src/types.ts`

Defines types (DatabaseType, ConnectionConfig, AppConfig, TableInfo, ColumnInfo, QueryResult) and config loader with validation (required fields, valid types, no duplicates, default connection exists).

---

### Task 3: DatabaseAdapter Interface and SQLite Adapter

**Files:**
- Create: `src/adapters/base.ts`
- Create: `src/adapters/sqlite.ts`

Interface: connect, disconnect, listTables, describeTable, query, insertRows, updateRows, deleteRows. SQLite uses bun:sqlite.

---

### Task 4: PostgreSQL Adapter

**Files:** `src/adapters/postgresql.ts`
Uses `pg` Pool. information_schema for metadata.

---

### Task 5: MySQL Adapter

**Files:** `src/adapters/mysql.ts`
Uses `mysql2/promise` pool. information_schema for metadata.

---

### Task 6: MongoDB Adapter

**Files:** `src/adapters/mongodb.ts`
Uses `mongodb` driver. Query accepts JSON with collection/method/filter. Schema inferred by sampling docs.

---

### Task 7: Redis Adapter

**Files:** `src/adapters/redis.ts`
Uses `ioredis`. Query accepts raw Redis commands. Tables = key prefixes via SCAN.

---

### Task 8: MSSQL Adapter

**Files:** `src/adapters/mssql.ts`
Uses `tedious`. INFORMATION_SCHEMA for metadata.

---

### Task 9: Adapter Factory

**Files:** `src/adapters/index.ts`
Maps config type to adapter class.

---

### Task 10: Readonly Guard

**Files:** `src/utils/readonly-guard.ts`
SQL write pattern regex, Redis write command set, MongoDB write method set. assertNotReadonly helper.

---

### Task 11: MCP Server and Tool Registration

**Files:** `src/server.ts`
Registers 7 tools: list_connections, list_tables, describe_table, query, insert_rows, update_rows, delete_rows. Each resolves connection by name, enforces readonly.

---

### Task 12: Entry Point with CLI and Transports

**Files:** `src/index.ts`
CLI args: --config, --sse, --port. Stdio by default, SSE HTTP server optionally.

---

### Task 13: Package Scripts and README

**Files:** `package.json`, `README.md`

---

### Task 14: E2E Verification with SQLite

**Files:** `test/e2e.ts`
Tests all adapter operations and readonly guard with in-memory SQLite.
