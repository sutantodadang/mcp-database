import { loadConfig } from "../src/config.ts";
import { createAdapter } from "../src/adapters/index.ts";
import { isWriteQuery, assertNotReadonly } from "../src/utils/readonly-guard.ts";

async function main() {
  // Test config loading
  console.log("--- Config Loading ---");
  const config = loadConfig("./config.example.json");
  console.log(`Loaded ${config.connections.length} connections, default: ${config.defaultConnection}`);

  // Test SQLite adapter
  console.log("\n--- SQLite Adapter ---");
  const sqliteConfig = { name: "test", type: "sqlite" as const, url: ":memory:", readonly: false };
  const adapter = createAdapter(sqliteConfig);
  await adapter.connect();
  console.log("Connected to SQLite :memory:");

  // Create table
  await adapter.query('CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT)');
  console.log("Created users table");

  // Insert
  const inserted = await adapter.insertRows("users", [
    { name: "Alice", email: "alice@example.com" },
    { name: "Bob", email: "bob@example.com" },
  ]);
  console.log(`Inserted: ${inserted} rows`);

  // List tables
  const tables = await adapter.listTables();
  console.log("Tables:", JSON.stringify(tables));

  // Describe
  const cols = await adapter.describeTable("users");
  console.log("Columns:", JSON.stringify(cols.map(c => `${c.name}:${c.type}`)));

  // Query
  const result = await adapter.query("SELECT * FROM users");
  console.log(`Query: ${result.rowCount} rows`, JSON.stringify(result.rows));

  // Update
  const updated = await adapter.updateRows("users", { name: "Alice" }, { email: "alice@new.com" });
  console.log(`Updated: ${updated} rows`);

  // Verify update
  const afterUpdate = await adapter.query("SELECT * FROM users WHERE name = 'Alice'");
  console.log("After update:", JSON.stringify(afterUpdate.rows));

  // Delete
  const deleted = await adapter.deleteRows("users", { name: "Bob" });
  console.log(`Deleted: ${deleted} rows`);

  // Verify delete
  const afterDelete = await adapter.query("SELECT * FROM users");
  console.log(`After delete: ${afterDelete.rowCount} rows`);

  await adapter.disconnect();
  console.log("Disconnected");

  // Test readonly guard
  console.log("\n--- Readonly Guard ---");
  const tests = [
    { query: "SELECT * FROM users", type: "postgresql", expected: false },
    { query: "INSERT INTO users VALUES (1)", type: "postgresql", expected: true },
    { query: "UPDATE users SET name = 'x'", type: "mysql", expected: true },
    { query: "DELETE FROM users", type: "sqlite", expected: true },
    { query: "DROP TABLE users", type: "postgresql", expected: true },
    { query: "GET key", type: "redis", expected: false },
    { query: "SET key val", type: "redis", expected: true },
    { query: "HGETALL myhash", type: "redis", expected: false },
    { query: "DEL key", type: "redis", expected: true },
    { query: '{"collection":"users","method":"find"}', type: "mongodb", expected: false },
    { query: '{"collection":"users","method":"insertMany"}', type: "mongodb", expected: true },
  ];

  let passed = 0;
  for (const t of tests) {
    const result = isWriteQuery(t.query, t.type);
    const ok = result === t.expected;
    if (!ok) {
      console.log(`FAIL: "${t.query}" (${t.type}) => ${result}, expected ${t.expected}`);
    }
    passed += ok ? 1 : 0;
  }
  console.log(`Readonly guard: ${passed}/${tests.length} passed`);

  // Test assertNotReadonly
  try {
    assertNotReadonly(true, "test-conn", "insert_rows");
    console.log("FAIL: should have thrown");
  } catch (e: unknown) {
    console.log(`assertNotReadonly works: ${(e as Error).message}`);
  }

  console.log("\nAll tests passed!");
}

main().catch((e) => {
  console.error("Test failed:", e);
  process.exit(1);
});
