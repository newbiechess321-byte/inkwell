"use strict";

require("dotenv").config();

const express = require("express");
const path = require("node:path");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const { pool, initDb, cleanupLegacyDemoData, DATABASE_URL } = require("./db");

const app = express();

/* Render (and most hosts) terminate TLS at a proxy. Trusting exactly one hop
 * makes req.secure and secure cookies work without trusting arbitrary
 * X-Forwarded-* headers. */
app.set("trust proxy", 1);

const ROOT = path.join(__dirname, "..");
const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === "production";
const SESSION_COOKIE = "inkwell_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function asyncHandler(fn) {
  return function (req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function newId(prefix) {
  return prefix + crypto.randomBytes(8).toString("hex");
}

function readingTime(text) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

function normalizeTags(input) {
  const raw = Array.isArray(input) ? input : String(input || "").split(",");
  const seen = new Set();
  const out = [];
  for (let tag of raw) {
    tag = String(tag).trim().toLowerCase().replace(/^#/, "").slice(0, 24);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length >= 5) break;
  }
  return out;
}

function publicUser(row, includeEmail) {
  if (!row) return null;
  const user = {
    id: row.id,
    name: row.name,
    username: row.username,
    bio: row.bio || "",
    createdAt: row.created_at
  };
  if (includeEmail) user.email = row.email;
  return user;
}

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const at = part.indexOf("=");
    if (at === -1) continue;
    const key = part.slice(0, at).trim();
    const value = part.slice(at + 1).trim();
    try {
      cookies[key] = decodeURIComponent(value);
    } catch (err) {
      cookies[key] = value;
    }
  }
  return cookies;
}

function cookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: req.secure || IS_PRODUCTION,
    maxAge: SESSION_TTL_MS
  };
}

function clearCookieOptions(req) {
  const options = cookieOptions(req);
  delete options.maxAge;
  return options;
}

async function createSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await pool.query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
    [sha256(token), userId, expiresAt]
  );

  res.cookie(SESSION_COOKIE, token, cookieOptions(req));
}

async function destroySession(req, res) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (token) {
    await pool.query("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);
  }
  res.clearCookie(SESSION_COOKIE, clearCookieOptions(req));
}

async function attachUser(req, res, next) {
  try {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    if (token) {
      const { rows } = await pool.query(
        `SELECT u.* FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.expires_at > now()`,
        [sha256(token)]
      );
      if (rows[0]) req.user = rows[0];
    }
    next();
  } catch (err) {
    next(err);
  }
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "You need to sign in first." });
  }
  next();
}

const ARTICLE_SELECT = `
  SELECT a.*,
    u.name       AS author_name,
    u.username   AS author_username,
    u.bio        AS author_bio,
    u.created_at AS author_created_at,
    (SELECT COUNT(*)::int FROM likes l WHERE l.article_id = a.id) AS like_count,
    EXISTS(SELECT 1 FROM likes l2 WHERE l2.article_id = a.id AND l2.user_id = $1) AS liked
  FROM articles a
  JOIN users u ON u.id = a.author_id
`;

function serializeArticle(row) {
  const tags = Array.isArray(row.tags) ? row.tags : JSON.parse(row.tags || "[]");
  return {
    id: row.id,
    authorId: row.author_id,
    title: row.title,
    subtitle: row.subtitle,
    body: row.body,
    tags,
    published: !!row.published,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    likeCount: row.like_count,
    liked: !!row.liked,
    readMin: readingTime(row.body),
    author: {
      id: row.author_id,
      name: row.author_name,
      username: row.author_username,
      bio: row.author_bio || "",
      createdAt: row.author_created_at
    }
  };
}

async function getArticleRow(id, viewerId) {
  const { rows } = await pool.query(ARTICLE_SELECT + " WHERE a.id = $2", [
    viewerId || null,
    id
  ]);
  return rows[0] || null;
}

function canSeeArticle(row, viewer) {
  if (!row) return false;
  if (row.published) return true;
  return !!viewer && viewer.id === row.author_id;
}

function validateArticleFields(input, options) {
  const partial = options && options.partial;

  if (!partial || input.title != null) {
    const title = String(input.title || "").trim();
    if (title.length < 3) return "Give your story a title.";
    if (title.length > 120) return "Titles can be at most 120 characters.";
  }
  if (input.subtitle != null) {
    if (String(input.subtitle).trim().length > 200) {
      return "Subtitles can be at most 200 characters.";
    }
  }
  if (!partial || input.body != null) {
    const body = String(input.body || "").trim();
    if (body.length < 20) return "Your story needs a little more text.";
    if (body.length > 50000) return "Stories can be at most 50,000 characters.";
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* middleware                                                          */
/* ------------------------------------------------------------------ */

app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  if (req.secure) {
    res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
  }
  next();
});
app.use(express.json({ limit: "512kb" }));

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

const api = express.Router();
api.use(asyncHandler(attachUser));

api.get("/health", asyncHandler(async (req, res) => {
  await pool.query("SELECT 1");
  res.json({ ok: true });
}));

/* ----- auth ----- */

api.post("/auth/signup", asyncHandler(async (req, res) => {
  const body = req.body || {};
  const name = String(body.name || "").trim();
  const username = String(body.username || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (name.length < 2) return res.status(400).json({ error: "Please enter your name." });
  if (username.length < 3) {
    return res.status(400).json({ error: "Usernames need at least 3 letters, numbers or underscores." });
  }
  if (username.length > 20) {
    return res.status(400).json({ error: "Usernames can be at most 20 characters." });
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: "Passwords need at least 6 characters." });
  }
  if (password.length > 200) {
    return res.status(400).json({ error: "That password is too long." });
  }

  const taken = await pool.query(
    "SELECT username, email FROM users WHERE username = $1 OR email = $2",
    [username, email]
  );
  if (taken.rows.some((row) => row.username === username)) {
    return res.status(400).json({ error: "That username is already taken." });
  }
  if (taken.rows.some((row) => row.email === email)) {
    return res.status(400).json({ error: "An account with that email already exists." });
  }

  const user = {
    id: newId("u_"),
    name,
    username,
    email,
    password_hash: await bcrypt.hash(password, 10),
    bio: ""
  };

  try {
    const { rows } = await pool.query(
      `INSERT INTO users (id, name, username, email, password_hash, bio)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [user.id, user.name, user.username, user.email, user.password_hash, user.bio]
    );
    await createSession(req, res, user.id);
    res.status(201).json({ user: publicUser(rows[0], true) });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(400).json({
        error: "That account could not be created. Try a different username or email."
      });
    }
    throw err;
  }
}));

api.post("/auth/login", asyncHandler(async (req, res) => {
  const body = req.body || {};
  const identifier = String(body.identifier || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (!identifier || !password) {
    return res.status(400).json({ error: "Enter your username and password." });
  }

  const { rows } = await pool.query(
    "SELECT * FROM users WHERE username = $1 OR email = $2",
    [identifier, identifier]
  );
  const user = rows[0];

  if (!user) {
    return res.status(401).json({ error: "We couldn't find an account with those details." });
  }
  if (!(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: "That password doesn't match." });
  }

  await pool.query("DELETE FROM sessions WHERE expires_at < now()");
  await createSession(req, res, user.id);
  res.json({ user: publicUser(user, true) });
}));

api.post("/auth/logout", asyncHandler(async (req, res) => {
  await destroySession(req, res);
  res.json({ ok: true });
}));

api.get("/auth/me", (req, res) => {
  res.json({ user: req.user ? publicUser(req.user, true) : null });
});

/* ----- profile ----- */

api.patch("/users/me", requireAuth, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const values = [];
  const fields = [];

  if (body.name != null) {
    const name = String(body.name).trim();
    if (name.length < 2) return res.status(400).json({ error: "Please enter your name." });
    if (name.length > 60) return res.status(400).json({ error: "Names can be at most 60 characters." });
    values.push(name);
    fields.push(`name = $${values.length}`);
  }
  if (body.bio != null) {
    const bio = String(body.bio).trim();
    if (bio.length > 280) return res.status(400).json({ error: "Bios can be at most 280 characters." });
    values.push(bio);
    fields.push(`bio = $${values.length}`);
  }

  if (fields.length) {
    values.push(req.user.id);
    const { rows } = await pool.query(
      `UPDATE users SET ${fields.join(", ")} WHERE id = $${values.length} RETURNING *`,
      values
    );
    return res.json({ user: publicUser(rows[0], true) });
  }

  res.json({ user: publicUser(req.user, true) });
}));

api.get("/users/:username", asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    "SELECT * FROM users WHERE username = $1",
    [String(req.params.username || "").trim().toLowerCase()]
  );
  const user = rows[0];
  if (!user) return res.status(404).json({ error: "Writer not found." });

  const stats = await pool.query(
    `SELECT
       (SELECT COUNT(*)::int FROM articles a
         WHERE a.author_id = $1 AND a.published = true) AS stories,
       (SELECT COUNT(*)::int FROM likes l
         JOIN articles a ON a.id = l.article_id
         WHERE a.author_id = $1 AND a.published = true) AS likes`,
    [user.id]
  );

  res.json({
    user: publicUser(user, false),
    stats: { stories: stats.rows[0].stories, likes: stats.rows[0].likes }
  });
}));

/* ----- articles ----- */

api.get("/articles", asyncHandler(async (req, res) => {
  const viewer = req.user ? req.user.id : null;
  const q = String(req.query.q || "").trim().slice(0, 100);
  const tag = String(req.query.tag || "").trim().toLowerCase().slice(0, 24);
  const sort = ["new", "old", "top"].includes(req.query.sort) ? req.query.sort : "new";
  const authorName = String(req.query.author || "").trim().toLowerCase();

  let authorId = null;
  if (authorName) {
    const author = await pool.query("SELECT id FROM users WHERE username = $1", [authorName]);
    if (!author.rows[0]) return res.json([]);
    authorId = author.rows[0].id;
  }

  const withDrafts =
    req.query.includeDrafts === "1" &&
    !!authorId &&
    !!req.user &&
    req.user.id === authorId;

  const params = [viewer];
  const where = [];

  if (authorId) {
    params.push(authorId);
    where.push(`a.author_id = $${params.length}`);
  }
  if (!withDrafts) where.push("a.published = true");
  if (tag) {
    params.push(JSON.stringify([tag]));
    where.push(`a.tags @> $${params.length}::jsonb`);
  }
  if (q) {
    params.push(`%${q}%`);
    const p = params.length;
    where.push(
      `(a.title ILIKE $${p} OR a.subtitle ILIKE $${p} OR a.body ILIKE $${p} ` +
        `OR u.name ILIKE $${p} OR u.username ILIKE $${p} OR a.tags::text ILIKE $${p})`
    );
  }

  const order =
    sort === "top"
      ? "like_count DESC, a.created_at DESC"
      : sort === "old"
        ? "a.created_at ASC"
        : "a.created_at DESC";

  let sql = ARTICLE_SELECT;
  if (where.length) sql += " WHERE " + where.join(" AND ");
  sql += " ORDER BY " + order;

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 0, 0), 100);
  if (limit) {
    params.push(limit);
    sql += ` LIMIT $${params.length}`;
  }

  const { rows } = await pool.query(sql, params);
  res.json(rows.map(serializeArticle));
}));

api.get("/tags", asyncHandler(async (req, res) => {
  const { rows } = await pool.query("SELECT tags FROM articles WHERE published = true");
  const counts = new Map();
  for (const row of rows) {
    const tags = Array.isArray(row.tags) ? row.tags : [];
    for (const tag of tags) counts.set(tag, (counts.get(tag) || 0) + 1);
  }
  const tags = [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  res.json(tags);
}));

api.get("/articles/:id", asyncHandler(async (req, res) => {
  const row = await getArticleRow(req.params.id, req.user ? req.user.id : null);
  if (!canSeeArticle(row, req.user)) {
    return res.status(404).json({ error: "Story not found." });
  }
  res.json({ article: serializeArticle(row) });
}));

api.post("/articles", requireAuth, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const invalid = validateArticleFields(body, { partial: false });
  if (invalid) return res.status(400).json({ error: invalid });

  const id = newId("a_");
  await pool.query(
    `INSERT INTO articles (id, author_id, title, subtitle, body, tags, published)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [
      id,
      req.user.id,
      String(body.title).trim(),
      String(body.subtitle || "").trim(),
      String(body.body).trim(),
      JSON.stringify(normalizeTags(body.tags)),
      body.published === true
    ]
  );

  const article = await getArticleRow(id, req.user.id);
  res.status(201).json({ article: serializeArticle(article) });
}));

api.patch("/articles/:id", requireAuth, asyncHandler(async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM articles WHERE id = $1", [req.params.id]);
  const current = rows[0];
  if (!current) return res.status(404).json({ error: "Story not found." });
  if (current.author_id !== req.user.id) {
    return res.status(403).json({ error: "You can only edit your own stories." });
  }

  const patch = req.body || {};
  const invalid = validateArticleFields(patch, { partial: true });
  if (invalid) return res.status(400).json({ error: invalid });

  const next = {
    title: patch.title != null ? String(patch.title).trim() : current.title,
    subtitle: patch.subtitle != null ? String(patch.subtitle).trim() : current.subtitle,
    body: patch.body != null ? String(patch.body).trim() : current.body,
    tags: patch.tags != null
      ? normalizeTags(patch.tags)
      : (Array.isArray(current.tags) ? current.tags : JSON.parse(current.tags || "[]")),
    published: patch.published != null ? !!patch.published : current.published
  };

  await pool.query(
    `UPDATE articles
     SET title = $1, subtitle = $2, body = $3, tags = $4::jsonb,
         published = $5, updated_at = now()
     WHERE id = $6`,
    [next.title, next.subtitle, next.body, JSON.stringify(next.tags), next.published, current.id]
  );

  const article = await getArticleRow(current.id, req.user.id);
  res.json({ article: serializeArticle(article) });
}));

api.delete("/articles/:id", requireAuth, asyncHandler(async (req, res) => {
  const { rows } = await pool.query("SELECT author_id FROM articles WHERE id = $1", [req.params.id]);
  const current = rows[0];
  if (!current) return res.status(404).json({ error: "Story not found." });
  if (current.author_id !== req.user.id) {
    return res.status(403).json({ error: "You can only delete your own stories." });
  }
  await pool.query("DELETE FROM articles WHERE id = $1", [req.params.id]);
  res.json({ ok: true });
}));

api.post("/articles/:id/like", requireAuth, asyncHandler(async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM articles WHERE id = $1", [req.params.id]);
  const article = rows[0];
  if (!article || (!article.published && article.author_id !== req.user.id)) {
    return res.status(404).json({ error: "Story not found." });
  }

  const existing = await pool.query(
    "SELECT 1 FROM likes WHERE article_id = $1 AND user_id = $2",
    [article.id, req.user.id]
  );

  if (existing.rowCount > 0) {
    await pool.query("DELETE FROM likes WHERE article_id = $1 AND user_id = $2", [
      article.id,
      req.user.id
    ]);
  } else {
    await pool.query("INSERT INTO likes (article_id, user_id) VALUES ($1, $2)", [
      article.id,
      req.user.id
    ]);
  }

  const count = await pool.query(
    "SELECT COUNT(*)::int AS count FROM likes WHERE article_id = $1",
    [article.id]
  );

  res.json({ liked: existing.rowCount === 0, likeCount: count.rows[0].count });
}));

api.use((req, res) => res.status(404).json({ error: "Not found." }));

app.use("/api", api);

/* ------------------------------------------------------------------ */
/* frontend                                                            */
/* ------------------------------------------------------------------ */

app.use("/assets", express.static(path.join(ROOT, "assets"), { index: false, maxAge: "1h" }));

const PAGES = new Set(["index.html", "article.html", "write.html", "auth.html", "profile.html"]);

app.get("/", (req, res) => res.sendFile(path.join(ROOT, "index.html")));

app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  const name = req.path.replace(/^\/+/, "");
  if (PAGES.has(name)) return res.sendFile(path.join(ROOT, name));
  next();
});

app.use((req, res) => res.status(404).type("text/plain").send("Not found"));

/* ------------------------------------------------------------------ */
/* errors + startup                                                    */
/* ------------------------------------------------------------------ */

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON body." });
  }
  console.error(err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: "Something went wrong on the server." });
});

let server;

async function start() {
  await initDb();
  const removed = await cleanupLegacyDemoData();
  if (removed.users || removed.articles) {
    console.log(
      `Removed legacy demo data: ${removed.users} account(s), ${removed.articles} article(s).`
    );
  }
  await pool.query("DELETE FROM sessions WHERE expires_at < now()");

  server = app.listen(PORT, () => {
    let host = "PostgreSQL";
    try {
      host = new URL(DATABASE_URL).host;
    } catch (err) {
      /* keep the generic label */
    }
    console.log(`Inkwell is running at http://localhost:${PORT}`);
    console.log(`Database: ${host}`);
  });
}

function shutdown(signal) {
  console.log(`${signal} received, shutting down…`);
  const done = () => pool.end().then(() => process.exit(0)).catch(() => process.exit(0));
  if (server) {
    server.close(done);
    setTimeout(() => process.exit(1), 8000).unref();
  } else {
    done();
  }
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

start().catch((err) => {
  console.error("Inkwell failed to start:", err.message);
  console.error("Check DATABASE_URL, network access, and PostgreSQL permissions.");
  process.exit(1);
});
