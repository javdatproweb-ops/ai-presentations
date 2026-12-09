import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { createSeedPresentations } from "@/lib/sampleDecks";

let cachedClient: Client | null = null;
let cachedDb: LibSQLDatabase<typeof schema> | null = null;
let bootstrapPromise: Promise<void> | null = null;

function resolveSqliteUrl(): string {
  const configured = process.env.SQLITE_DB_URL?.trim();
  if (configured) {
    if (configured.startsWith("file:")) {
      const filePart = configured.slice("file:".length);
      const absPath = path.isAbsolute(filePart)
        ? filePart
        : path.join(/*turbopackIgnore: true*/ process.cwd(), filePart);
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      return `file:${absPath.replace(/\\/g, "/")}`;
    }
    return configured;
  }

  const dataDir = path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "presentations.db").replace(/\\/g, "/");
  return `file:${dbPath}`;
}

export function getDbClient(): Client {
  if (!cachedClient) {
    cachedClient = createClient({
      url: resolveSqliteUrl(),
    });
  }
  return cachedClient;
}

export function getDb(): LibSQLDatabase<typeof schema> {
  if (!cachedDb) {
    cachedDb = drizzle(getDbClient(), { schema });
  }
  return cachedDb;
}

export async function ensureDatabaseReady(): Promise<LibSQLDatabase<typeof schema>> {
  const db = getDb();
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      const client = getDbClient();
      await client.executeMultiple(`
        CREATE TABLE IF NOT EXISTS presentations (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL,
          theme_id TEXT NOT NULL,
          slide_count INTEGER NOT NULL DEFAULT 1,
          source_type TEXT NOT NULL DEFAULT 'manual',
          document_json TEXT NOT NULL,
          first_slide_json TEXT,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS presentations_updated_idx ON presentations(updated_at DESC);

        CREATE TABLE IF NOT EXISTS custom_styles (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          prompt TEXT NOT NULL,
          tokens_json TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS app_meta (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
      `);

      const seededCheck = await client.execute({
        sql: "SELECT value FROM app_meta WHERE key = 'initial_seed_v1' LIMIT 1",
        args: [],
      });

      if (seededCheck.rows.length === 0) {
        const countRes = await client.execute({
          sql: "SELECT COUNT(*) as cnt FROM presentations",
          args: [],
        });
        const count = Number(countRes.rows[0]?.cnt ?? 0);

        if (count === 0) {
          const seedDecks = createSeedPresentations();
          for (const deck of seedDecks) {
            await db.insert(schema.presentationsTable).values({
              id: deck.id,
              title: deck.title,
              themeId: deck.themeId,
              slideCount: deck.slides.length,
              sourceType: deck.sourceType,
              documentJson: JSON.stringify(deck),
              firstSlideJson: deck.slides[0] ? JSON.stringify(deck.slides[0]) : null,
              createdAt: deck.createdAt,
              updatedAt: deck.updatedAt,
            });
          }
        }

        await client.execute({
          sql: "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('initial_seed_v1', 'done')",
          args: [],
        });
      }
    })();
  }

  await bootstrapPromise;
  return db;
}
