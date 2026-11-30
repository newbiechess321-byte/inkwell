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

module.exports = { pool, initDb, DATABASE_URL };
