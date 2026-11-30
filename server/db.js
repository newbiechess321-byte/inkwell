"use strict";

const { Pool } = require("pg");

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  throw new Error(
    "DATABASE_URL is not set. Add your PostgreSQL connection string to .env " +
      "(see .env.example) or to the environment variables of your host."
  );
}

/* Supabase and Render require TLS for external connections. Production always
 * uses TLS (hosted databases need it), local development does not. Override
 * with PGSSL=true/false or ?sslmode=disable when needed. */
function sslOptions(url) {
  const override = String(process.env.PGSSL || "").toLowerCase();
  if (override === "disable" || override === "false") return false;
  if (override === "require" || override === "true") return { rejectUnauthorized: false };

  let hostname = "";
  let sslmode = "";
  try {
    const parsed = new URL(url);
    hostname = parsed.hostname;
    sslmode = (parsed.searchParams.get("sslmode") || "").toLowerCase();
  } catch (err) {
    return { rejectUnauthorized: false };
  }

  if (sslmode === "disable") return false;
  if (process.env.NODE_ENV === "production") return { rejectUnauthorized: false };
  if (["localhost", "127.0.0.1", "::1"].includes(hostname)) return false;

  return { rejectUnauthorized: false };
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: sslOptions(DATABASE_URL),
  max: Number(process.env.PG_POOL_MAX) || 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

pool.on("error", (err) => {
  console.error("Unexpected PostgreSQL pool error:", err);
});

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    username      TEXT NOT NULL UNIQUE,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    bio           TEXT NOT NULL DEFAULT '',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS articles (
    id         TEXT PRIMARY KEY,
    author_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    subtitle   TEXT NOT NULL DEFAULT '',
    body       TEXT NOT NULL,
    tags       JSONB NOT NULL DEFAULT '[]'::jsonb,
    published  BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS idx_articles_author
    ON articles(author_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_articles_published
    ON articles(published, created_at DESC);

  CREATE TABLE IF NOT EXISTS likes (
    article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (article_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
`;

async function initDb() {
  await pool.query(SCHEMA_SQL);
}

const LEGACY_DEMO_USER_IDS = ["u_maya", "u_daniel", "u_lena"];
const LEGACY_DEMO_USERNAMES = ["maya", "daniel", "lena"];
const LEGACY_DEMO_ARTICLE_IDS = [
  "a_quiet_page",
  "a_fewer_features",
  "a_slow_software",
  "a_editing_guide",
  "a_boring_tech"
];

/* Idempotent cleanup of the original demo content. Only rows that match the
 * seeded demo ids and usernames are removed, so a real account that happens to
 * reuse a demo name is untouched. Deleting a user cascades to their articles,
 * likes and sessions. Runs on every startup; after the first run it is a no-op. */
async function cleanupLegacyDemoData() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(482731)");

    const articles = await client.query(
      `DELETE FROM articles
        WHERE id = ANY($1::text[])
           OR author_id IN (
             SELECT id FROM users
              WHERE id = ANY($2::text[]) AND username = ANY($3::text[])
           )`,
      [LEGACY_DEMO_ARTICLE_IDS, LEGACY_DEMO_USER_IDS, LEGACY_DEMO_USERNAMES]
    );

    const users = await client.query(
      `DELETE FROM users
        WHERE id = ANY($1::text[]) AND username = ANY($2::text[])`,
      [LEGACY_DEMO_USER_IDS, LEGACY_DEMO_USERNAMES]
    );

    await client.query("COMMIT");
    return { articles: articles.rowCount, users: users.rowCount };
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (e) {
      /* the connection may already be broken */
    }
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, initDb, cleanupLegacyDemoData, DATABASE_URL };
