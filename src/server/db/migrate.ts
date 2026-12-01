import fs from "node:fs";
import path from "node:path";
import { closeDbConnections, getMigrationConnection } from "./client";

async function runMigrations(): Promise<void> {
  const { sql } = getMigrationConnection();
  const migrationsDir = path.join(process.cwd(), "src", "server", "db", "migrations");

  await sql`
    CREATE TABLE IF NOT EXISTS _eduflows_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `;

  const appliedRows = await sql<{ name: string }[]>`
    SELECT name FROM _eduflows_migrations
  `;
  const applied = new Set(appliedRows.map((row) => row.name));

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    if (applied.has(file)) {
      continue;
    }
    const fullPath = path.join(migrationsDir, file);
    const content = fs.readFileSync(fullPath, "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(content);
      await tx`INSERT INTO _eduflows_migrations (name) VALUES (${file})`;
    });
    console.log(`Applied migration: ${file}`);
  }
}

runMigrations()
  .then(async () => {
    await closeDbConnections();
  })
  .catch(async (error) => {
    console.error("Migration failed:", error);
    await closeDbConnections();
    process.exit(1);
  });
