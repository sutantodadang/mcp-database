import { MongoClient, type Db } from "mongodb";
import type { DatabaseAdapter } from "./base.ts";
import type { TableInfo, ColumnInfo, QueryResult } from "../types.ts";

export class MongoDBAdapter implements DatabaseAdapter {
  private client: MongoClient | null = null;
  private db: Db | null = null;

  constructor(private url: string) {}

  async connect(): Promise<void> {
    this.client = new MongoClient(this.url);
    await this.client.connect();
    this.db = this.client.db();
  }

  async disconnect(): Promise<void> {
    await this.client?.close();
    this.client = null;
    this.db = null;
  }

  private getDb(): Db {
    if (!this.db) throw new Error("Not connected");
    return this.db;
  }

  async listTables(): Promise<TableInfo[]> {
    const collections = await this.getDb().listCollections().toArray();
    return collections.map((c) => ({ name: c.name, type: "collection" }));
  }

  async describeTable(table: string): Promise<ColumnInfo[]> {
    const docs = await this.getDb().collection(table).find().limit(100).toArray();
    const fieldTypes = new Map<string, Set<string>>();
    for (const doc of docs) {
      for (const [key, value] of Object.entries(doc)) {
        if (!fieldTypes.has(key)) fieldTypes.set(key, new Set());
        fieldTypes.get(key)!.add(typeof value);
      }
    }
    return Array.from(fieldTypes.entries()).map(([name, types]) => ({
      name,
      type: Array.from(types).join(" | "),
      nullable: true,
      primaryKey: name === "_id",
    }));
  }

  async query(queryStr: string): Promise<QueryResult> {
    const parsed = JSON.parse(queryStr) as {
      collection: string;
      method?: string;
      filter?: Record<string, unknown>;
      options?: Record<string, unknown>;
      pipeline?: Record<string, unknown>[];
      field?: string;
    };
    const collection = this.getDb().collection(parsed.collection);
    const method = parsed.method ?? "find";
    const filter = parsed.filter ?? {};
    const options = parsed.options ?? {};

    let rows: Record<string, unknown>[];

    switch (method) {
      case "find":
        rows = await collection
          .find(filter, options)
          .limit((options.limit as number) ?? 100)
          .toArray();
        break;
      case "aggregate":
        rows = await collection.aggregate(parsed.pipeline ?? []).toArray();
        break;
      case "countDocuments": {
        const count = await collection.countDocuments(filter);
        rows = [{ count }];
        break;
      }
      case "distinct": {
        const values = await collection.distinct(parsed.field ?? "_id", filter);
        rows = values.map((v) => ({ value: v }));
        break;
      }
      default:
        throw new Error(
          `Unsupported MongoDB method: ${method}. Use find, aggregate, countDocuments, or distinct.`,
        );
    }

    const columns = rows.length > 0 ? Object.keys(rows[0]!) : [];
    return { columns, rows, rowCount: rows.length };
  }

  async insertRows(table: string, rows: Record<string, unknown>[]): Promise<number> {
    if (rows.length === 0) return 0;
    const result = await this.getDb().collection(table).insertMany(rows);
    return result.insertedCount;
  }

  async updateRows(
    table: string,
    condition: Record<string, unknown>,
    values: Record<string, unknown>,
  ): Promise<number> {
    const result = await this.getDb().collection(table).updateMany(condition, { $set: values });
    return result.modifiedCount;
  }

  async deleteRows(table: string, condition: Record<string, unknown>): Promise<number> {
    const result = await this.getDb().collection(table).deleteMany(condition);
    return result.deletedCount;
  }
}
