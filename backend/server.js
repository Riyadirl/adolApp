// adolApp / AdoSupport backend — zero-dependency Node.js (>=22.5 for node:sqlite).
// Run:  node server.js        (PORT, JWT_SECRET, DB_PATH via environment)
// Implements the exact API contract the Expo frontend already calls
// (Django-style trailing-slash routes, {success, data, message} envelopes,
//  Bearer JWT access/refresh, multipart post creation, SSE chatbot stream).
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { replyFor } = require("./chatbot");

const PORT = Number(process.env.PORT || 8000);
const HOST = process.env.HOST || "0.0.0.0";
const JWT_SECRET = process.env.JWT_SECRET || "dev-only-change-me-in-production";
if (!process.env.JWT_SECRET) console.warn("[warn] JWT_SECRET not set — using dev secret. Set it before going live.");
const DB_PATH = process.env.DB_PATH || path.join(__dirname, "data", "adol.db");
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, "uploads");
// Expo web export (dist/ at repo root). Served by this same process so the
// whole app deploys as ONE service; override with STATIC_DIR if needed.
const STATIC_DIR = process.env.STATIC_DIR
  ? path.resolve(process.env.STATIC_DIR)
  : path.join(__dirname, "..", "dist");
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'adolescent', gender TEXT, dob TEXT,
  avatar TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS posts(
  id INTEGER PRIMARY KEY AUTOINCREMENT, author_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL, content TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'general',
  tags TEXT NOT NULL DEFAULT '[]', views_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS post_images(
  id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  url TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reactions(
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id), reaction_type TEXT NOT NULL,
  PRIMARY KEY(post_id,user_id));
CREATE TABLE IF NOT EXISTS saved_posts(
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id), PRIMARY KEY(post_id,user_id));
CREATE TABLE IF NOT EXISTS comments(
  id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id INTEGER NOT NULL REFERENCES users(id), parent_id INTEGER REFERENCES comments(id) ON DELETE CASCADE,
  content TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS comment_likes(
  comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id), PRIMARY KEY(comment_id,user_id));
CREATE TABLE IF NOT EXISTS products(
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, price REAL NOT NULL,
  price_display TEXT, image TEXT, tag TEXT, description TEXT, stock INTEGER NOT NULL DEFAULT 50);
CREATE TABLE IF NOT EXISTS reviews(
  id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER NOT NULL REFERENCES products(id),
  user_id INTEGER NOT NULL REFERENCES users(id), rating INTEGER NOT NULL, comment TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS orders(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'Pending', subtotal REAL NOT NULL, tax REAL NOT NULL, total REAL NOT NULL,
  shipping_address TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS order_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER, title TEXT NOT NULL, price REAL NOT NULL, quantity INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS notifications(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id),
  type TEXT NOT NULL DEFAULT 'info', title TEXT NOT NULL, body TEXT,
  is_read INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS chat_messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id),
  sender TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS parental_consents(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  adolescent_id INTEGER NOT NULL REFERENCES users(id),
  parent_email TEXT NOT NULL COLLATE NOCASE, scopes TEXT NOT NULL DEFAULT '[]',
  granted INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(adolescent_id,parent_email));
`);

// Seed products from the frontend catalogue (single source of truth).
(function seedProducts() {
  const file = path.join(__dirname, "..", "assets", "data", "product.json");
  let items = [];
  try { items = JSON.parse(fs.readFileSync(file, "utf8")); } catch { items = []; }
  const stmt = db.prepare(
    `INSERT INTO products(id,title,price,price_display,image,tag,description)
     VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,
     price=excluded.price, price_display=excluded.price_display, image=excluded.image, tag=excluded.tag`);
  for (const p of items) {
    const price = parseFloat(String(p.price).replace(/[^0-9.]/g, "")) || 0;
    stmt.run(Number(p.id), p.title, price, String(p.price), p.image, p.tag || null,
      `${p.title} — healthcare and wellness product from the AdoSupport store. Always follow the label directions and ask a pharmacist or doctor if unsure.`);
  }
})();

// ---------- helpers ----------
const nowISO = () => new Date().toISOString();
const ok = (res, status, body) => send(res, status, { success: true, ...body });
const fail = (res, status, message) => send(res, status, { success: false, message, error: message });
function send(res, status, obj) {
  const data = JSON.stringify(obj);
  res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) });
  res.end(data);
}
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(pw, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(pw, salt, 64);
  return crypto.timingSafeEqual(candidate, Buffer.from(hash, "hex"));
}
const b64u = (buf) => Buffer.from(buf).toString("base64url");
function signJWT(payload, ttlSec) {
  const head = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64u(JSON.stringify({ ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + ttlSec }));
  const sig = crypto.createHmac("sha256", JWT_SECRET).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}
function verifyJWT(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const [head, body, sig] = parts;
  const expected = crypto.createHmac("sha256", JWT_SECRET).update(`${head}.${body}`).digest("base64url");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}
function tokensFor(user) {
  return {
    access: signJWT({ sub: user.id, email: user.email, role: user.role, type: "access" }, 60 * 60 * 24),
    refresh: signJWT({ sub: user.id, type: "refresh" }, 60 * 60 * 24 * 30),
  };
}
function publicUser(u) {
  return { id: u.id, username: u.username, name: u.username, email: u.email, role: u.role,
    gender: u.gender, dob: u.dob, avatar: u.avatar, created_at: u.created_at };
}
function authUser(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const payload = verifyJWT(token);
  if (!payload || payload.type !== "access") return null;
  return db.prepare("SELECT * FROM users WHERE id=?").get(payload.sub) || null;
}
function notify(userId, type, title, body) {
  if (!userId) return;
  db.prepare("INSERT INTO notifications(user_id,type,title,body) VALUES(?,?,?,?)").run(userId, type, title, body || null);
}
const isEmail = (s) => /^\S+@\S+\.\S+$/.test(String(s || ""));
const clean = (s, max = 5000) => String(s ?? "").trim().slice(0, max);

// simple per-IP rate limit for auth + chatbot
const hits = new Map();
function rateLimited(req, bucket, limit = 60, windowMs = 60000) {
  const key = `${bucket}:${req.socket.remoteAddress}`;
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  arr.push(now); hits.set(key, arr);
  return arr.length > limit;
}

function readBody(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on("data", (c) => { size += c.length; if (size > limit) { reject(new Error("Body too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
// Minimal multipart/form-data parser (fields + files), enough for RN FormData.
function parseMultipart(buf, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType || "");
  if (!m) return { fields: {}, files: [] };
  const boundary = Buffer.from("--" + (m[1] || m[2]).trim());
  const fields = {}; const files = [];
  let start = buf.indexOf(boundary);
  while (start !== -1) {
    start += boundary.length;
    if (buf[start] === 45 && buf[start + 1] === 45) break; // closing --
    if (buf[start] === 13 && buf[start + 1] === 10) start += 2;
    const headerEnd = buf.indexOf("\r\n\r\n", start);
    if (headerEnd === -1) break;
    const headers = buf.slice(start, headerEnd).toString("utf8");
    const next = buf.indexOf(boundary, headerEnd + 4);
    if (next === -1) break;
    let data = buf.slice(headerEnd + 4, next);
    if (data.length >= 2 && data[data.length - 2] === 13 && data[data.length - 1] === 10) data = data.slice(0, -2);
    const nameM = /name="([^"]+)"/.exec(headers);
    const fileM = /filename="([^"]*)"/.exec(headers);
    const typeM = /Content-Type:\s*([^\r\n]+)/i.exec(headers);
    if (nameM) {
      if (fileM && fileM[1]) files.push({ field: nameM[1], filename: fileM[1], contentType: typeM ? typeM[1].trim() : "application/octet-stream", data });
      else fields[nameM[1]] = data.toString("utf8");
    }
    start = next;
  }
  return { fields, files };
}
async function parseRequest(req) {
  const buf = await readBody(req);
  const ct = req.headers["content-type"] || "";
  if (ct.includes("multipart/form-data")) return parseMultipart(buf, ct);
  if (!buf.length) return { fields: {}, files: [] };
  try { return { fields: JSON.parse(buf.toString("utf8")), files: [] }; }
  catch { return { fields: {}, files: [], badJson: true }; }
}
function saveUpload(file) {
  const ext = (path.extname(file.filename || "") || ".jpg").toLowerCase().replace(/[^.a-z0-9]/g, "").slice(0, 8) || ".jpg";
  const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), file.data);
  return `/uploads/${name}`;
}
// Respect the proxy's protocol (Render/hosts terminate HTTPS in front of us),
// otherwise upload URLs would be http:// and browsers would block them as mixed content.
const absUrl = (req, url) => {
  if (!url || !url.startsWith("/")) return url;
  const proto = String(req.headers["x-forwarded-proto"] || "http").split(",")[0].trim();
  return `${proto}://${req.headers.host || `localhost:${PORT}`}${url}`;
};

// ---------- serializers ----------
function postJSON(req, post, viewerId) {
  const author = db.prepare("SELECT id,username,avatar FROM users WHERE id=?").get(post.author_id);
  const images = db.prepare("SELECT url FROM post_images WHERE post_id=? ORDER BY id").all(post.id)
    .map((r) => absUrl(req, r.url));
  const comments = db.prepare("SELECT COUNT(*) c FROM comments WHERE post_id=?").get(post.id).c;
  const reactions = db.prepare("SELECT COUNT(*) c FROM reactions WHERE post_id=?").get(post.id).c;
  const mine = viewerId ? db.prepare("SELECT reaction_type FROM reactions WHERE post_id=? AND user_id=?").get(post.id, viewerId) : null;
  const saved = viewerId ? !!db.prepare("SELECT 1 FROM saved_posts WHERE post_id=? AND user_id=?").get(post.id, viewerId) : false;
  const rt = mine ? mine.reaction_type : null;
  let tags = []; try { tags = JSON.parse(post.tags || "[]"); } catch { tags = []; }
  return {
    id: post.id, title: post.title, content: post.content, category: post.category, tags, images,
    author: author ? { id: author.id, name: author.username, username: author.username, avatar: author.avatar } : null,
    stats: { comments_count: comments, views_count: post.views_count, reactions_count: reactions, likes_count: reactions },
    user_interaction: { is_saved: saved, reaction_type: rt,
      is_liked: rt === "like", is_loved: rt === "love", is_supported: rt === "support", is_celebrated: rt === "celebrate" },
    created_at: post.created_at, updated_at: post.updated_at,
  };
}
function commentJSON(comment, viewerId) {
  const author = db.prepare("SELECT id,username,avatar FROM users WHERE id=?").get(comment.author_id);
  const likes = db.prepare("SELECT COUNT(*) c FROM comment_likes WHERE comment_id=?").get(comment.id).c;
  const liked = viewerId ? !!db.prepare("SELECT 1 FROM comment_likes WHERE comment_id=? AND user_id=?").get(comment.id, viewerId) : false;
  const replies = db.prepare("SELECT * FROM comments WHERE parent_id=? ORDER BY id").all(comment.id)
    .map((r) => commentJSON(r, viewerId));
  return { id: comment.id, content: comment.content, parent_id: comment.parent_id,
    author: author ? { id: author.id, name: author.username, username: author.username, avatar: author.avatar } : null,
    stats: { likes_count: likes }, user_interaction: { is_liked: liked }, replies, created_at: comment.created_at };
}
const productJSON = (p) => ({ id: p.id, title: p.title, price: p.price, price_display: p.price_display,
  image: p.image, tag: p.tag, description: p.description, stock: p.stock });
function orderJSON(order) {
  const items = db.prepare("SELECT * FROM order_items WHERE order_id=?").all(order.id)
    .map((i) => ({ id: i.id, product_id: i.product_id, title: i.title, price: i.price, quantity: i.quantity }));
  return { id: order.id, status: order.status, subtotal: order.subtotal, tax: order.tax, total: order.total,
    shipping_address: order.shipping_address, shippingAddress: order.shipping_address,
    items, date: order.created_at, created_at: order.created_at };
}

// ---------- route handlers ----------
async function handle(req, res, url) {
  const method = req.method;
  const p = url.pathname.endsWith("/") || url.pathname === "/" ? url.pathname : url.pathname + "/";
  const seg = p.split("/").filter(Boolean); // e.g. ['api','community','posts','3']
  const needAuth = () => { const u = authUser(req); if (!u) fail(res, 401, "Authentication required. Please log in again."); return u; };

  if (p === "/" || p === "/api/health/") return ok(res, 200, { message: "adolApp API is running", data: { status: "ok", time: nowISO() } });

  // ----- auth -----
  if (p === "/api/register/" && method === "POST") {
    if (rateLimited(req, "auth", 30)) return fail(res, 429, "Too many attempts. Try again in a minute.");
    const { fields } = await parseRequest(req);
    const username = clean(fields.username, 80), email = clean(fields.email, 160).toLowerCase();
    const password = String(fields.password || "");
    const role = ["adolescent", "parent", "guardian"].includes(String(fields.role || "").toLowerCase())
      ? String(fields.role).toLowerCase() : "adolescent";
    const gender = clean(fields.gender, 30) || null, dob = clean(fields.dob, 20) || null;
    if (!username || !isEmail(email)) return fail(res, 400, "A username and a valid email are required.");
    if (password.length < 6) return fail(res, 400, "Password must be at least 6 characters.");
    if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return fail(res, 400, "Date of birth must be YYYY-MM-DD.");
    if (db.prepare("SELECT id FROM users WHERE email=?").get(email)) return fail(res, 409, "An account with this email already exists. Please log in.");
    const info = db.prepare("INSERT INTO users(username,email,password_hash,role,gender,dob) VALUES(?,?,?,?,?,?)")
      .run(username, email, hashPassword(password), role, gender, dob);
    const user = db.prepare("SELECT * FROM users WHERE id=?").get(info.lastInsertRowid);
    notify(user.id, "welcome", "Welcome to AdoSupport", "Ask the assistant a health question, join the community, or browse the store.");
    const t = tokensFor(user);
    return ok(res, 201, { message: "Registration successful", ...publicUser(user), ...t, token: t.access, access_token: t.access,
      data: { ...publicUser(user), ...t } });
  }
  if (p === "/api/login/" && method === "POST") {
    if (rateLimited(req, "auth", 30)) return fail(res, 429, "Too many attempts. Try again in a minute.");
    const { fields } = await parseRequest(req);
    const email = clean(fields.email, 160).toLowerCase();
    const user = db.prepare("SELECT * FROM users WHERE email=?").get(email);
    if (!user || !verifyPassword(String(fields.password || ""), user.password_hash))
      return fail(res, 401, "Invalid email or password.");
    const t = tokensFor(user);
    return ok(res, 200, { message: "Login successful", ...publicUser(user), ...t, token: t.access, access_token: t.access,
      data: { ...publicUser(user), ...t } });
  }
  if ((p === "/api/token/refresh/" || p === "/api/refresh/") && method === "POST") {
    const { fields } = await parseRequest(req);
    const payload = verifyJWT(fields.refresh || fields.refresh_token);
    if (!payload || payload.type !== "refresh") return fail(res, 401, "Invalid or expired refresh token.");
    const user = db.prepare("SELECT * FROM users WHERE id=?").get(payload.sub);
    if (!user) return fail(res, 401, "User not found.");
    const t = tokensFor(user);
    return ok(res, 200, { ...t, token: t.access, access_token: t.access, data: t });
  }
  if (p === "/api/change-password/" && (method === "PATCH" || method === "POST")) {
    const user = needAuth(); if (!user) return;
    const { fields } = await parseRequest(req);
    const current = String(fields.current_password || fields.currentPassword || "");
    const next = String(fields.new_password || fields.newPassword || "");
    if (!verifyPassword(current, user.password_hash)) return fail(res, 400, "Current password is incorrect.");
    if (next.length < 6) return fail(res, 400, "New password must be at least 6 characters.");
    db.prepare("UPDATE users SET password_hash=? WHERE id=?").run(hashPassword(next), user.id);
    return ok(res, 200, { message: "Password changed successfully" });
  }
  if (p === "/api/me/" && method === "GET") {
    const user = needAuth(); if (!user) return;
    return ok(res, 200, { ...publicUser(user), data: publicUser(user) });
  }
  if (p === "/api/profile/" && (method === "PATCH" || method === "PUT")) {
    const user = needAuth(); if (!user) return;
    const { fields } = await parseRequest(req);
    const username = clean(fields.username, 80) || user.username;
    const gender = fields.gender !== undefined ? clean(fields.gender, 30) || null : user.gender;
    const dob = fields.dob !== undefined ? clean(fields.dob, 20) || null : user.dob;
    if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return fail(res, 400, "Date of birth must be YYYY-MM-DD.");
    db.prepare("UPDATE users SET username=?,gender=?,dob=? WHERE id=?").run(username, gender, dob, user.id);
    const updated = db.prepare("SELECT * FROM users WHERE id=?").get(user.id);
    return ok(res, 200, { message: "Profile updated", ...publicUser(updated), data: publicUser(updated) });
  }

  // ----- dashboard -----
  if (p === "/api/dashboard/" && method === "GET") {
    const user = needAuth(); if (!user) return;
    const counts = {
      my_posts: db.prepare("SELECT COUNT(*) c FROM posts WHERE author_id=?").get(user.id).c,
      saved_posts: db.prepare("SELECT COUNT(*) c FROM saved_posts WHERE user_id=?").get(user.id).c,
      orders: db.prepare("SELECT COUNT(*) c FROM orders WHERE user_id=?").get(user.id).c,
      unread_notifications: db.prepare("SELECT COUNT(*) c FROM notifications WHERE user_id=? AND is_read=0").get(user.id).c,
      chat_messages: db.prepare("SELECT COUNT(*) c FROM chat_messages WHERE user_id=? AND sender='user'").get(user.id).c,
    };
    const dash = {
      username: user.username, user: publicUser(user), stats: counts,
      features: [
        { title: "AI Health Assistant", description: "Ask general questions about adolescent health, privately." },
        { title: "Community", description: "Share experiences and support each other." },
        { title: "Healthcare Store", description: "Browse wellness and healthcare products." },
        { title: "Parental Dashboard", description: "Parents see only the summary you approve." },
      ],
      guides: [
        { title: "Understanding Puberty", description: "What changes to expect and when to ask a doctor." },
        { title: "Healthy Habits", description: "Sleep, nutrition, exercise and hygiene basics." },
        { title: "Staying Safe Online", description: "Privacy, strangers, and what never to share." },
        { title: "Talking to Parents", description: "How to start a difficult conversation." },
      ],
    };
    return ok(res, 200, { ...dash, data: dash });
  }

  // ----- community -----
  if (p === "/api/community/posts/" && method === "GET") {
    const user = needAuth(); if (!user) return;
    const category = url.searchParams.get("category");
    const rows = category && category !== "all"
      ? db.prepare("SELECT * FROM posts WHERE category=? ORDER BY id DESC LIMIT 200").all(category)
      : db.prepare("SELECT * FROM posts ORDER BY id DESC LIMIT 200").all();
    return ok(res, 200, { data: { posts: rows.map((r) => postJSON(req, r, user.id)) } });
  }
  if (p === "/api/community/posts/" && method === "POST") {
    const user = needAuth(); if (!user) return;
    const { fields, files } = await parseRequest(req);
    const title = clean(fields.title, 200), content = clean(fields.content, 10000);
    const category = ["general", "questions", "experiences", "resources"].includes(clean(fields.category, 30))
      ? clean(fields.category, 30) : "general";
    if (!title || !content) return fail(res, 400, "Title and content are required.");
    const tags = Array.isArray(fields.tags) ? fields.tags.map(String)
      : clean(fields.tags, 300) ? clean(fields.tags, 300).split(",").map((t) => t.trim().replace(/^#/, "")).filter(Boolean) : [];
    const info = db.prepare("INSERT INTO posts(author_id,title,content,category,tags) VALUES(?,?,?,?,?)")
      .run(user.id, title, content, category, JSON.stringify(tags));
    for (const f of files.filter((x) => x.field === "images" || x.field === "image").slice(0, 5))
      db.prepare("INSERT INTO post_images(post_id,url) VALUES(?,?)").run(info.lastInsertRowid, saveUpload(f));
    if (Array.isArray(fields.images)) for (const u of fields.images.slice(0, 5))
      if (typeof u === "string" && /^https?:\/\//.test(u)) db.prepare("INSERT INTO post_images(post_id,url) VALUES(?,?)").run(info.lastInsertRowid, u);
    const post = db.prepare("SELECT * FROM posts WHERE id=?").get(info.lastInsertRowid);
    return ok(res, 201, { message: "Post created successfully", data: postJSON(req, post, user.id) });
  }
  const postMatch = /^\/api\/community\/posts\/(\d+)\/$/.exec(p);
  if (postMatch) {
    const user = needAuth(); if (!user) return;
    const post = db.prepare("SELECT * FROM posts WHERE id=?").get(Number(postMatch[1]));
    if (!post) return fail(res, 404, "Post not found.");
    if (method === "GET") {
      db.prepare("UPDATE posts SET views_count=views_count+1 WHERE id=?").run(post.id);
      const fresh = db.prepare("SELECT * FROM posts WHERE id=?").get(post.id);
      const comments = db.prepare("SELECT * FROM comments WHERE post_id=? AND parent_id IS NULL ORDER BY id").all(post.id)
        .map((c) => commentJSON(c, user.id));
      return ok(res, 200, { data: { ...postJSON(req, fresh, user.id), comments } });
    }
    if (post.author_id !== user.id) return fail(res, 403, "You can only modify your own posts.");
    if (method === "DELETE") {
      db.prepare("DELETE FROM posts WHERE id=?").run(post.id);
      return ok(res, 200, { message: "Post deleted successfully" });
    }
    if (method === "PATCH" || method === "PUT") {
      const { fields, files } = await parseRequest(req);
      const title = clean(fields.title, 200) || post.title;
      const content = clean(fields.content, 10000) || post.content;
      const category = ["general", "questions", "experiences", "resources"].includes(clean(fields.category, 30))
        ? clean(fields.category, 30) : post.category;
      let tags = post.tags;
      if (fields.tags !== undefined) tags = JSON.stringify(Array.isArray(fields.tags) ? fields.tags.map(String)
        : clean(fields.tags, 300).split(",").map((t) => t.trim().replace(/^#/, "")).filter(Boolean));
      db.prepare("UPDATE posts SET title=?,content=?,category=?,tags=?,updated_at=datetime('now') WHERE id=?")
        .run(title, content, category, tags, post.id);
      const newFiles = files.filter((x) => x.field === "images" || x.field === "image").slice(0, 5);
      // Edit screen re-sends existing image URIs as files; only store real uploads
      // (non-empty bodies) and replace the set when at least one real file arrives.
      const realFiles = newFiles.filter((f) => f.data && f.data.length > 0);
      if (realFiles.length) {
        db.prepare("DELETE FROM post_images WHERE post_id=?").run(post.id);
        for (const f of realFiles) db.prepare("INSERT INTO post_images(post_id,url) VALUES(?,?)").run(post.id, saveUpload(f));
      }
      const fresh = db.prepare("SELECT * FROM posts WHERE id=?").get(post.id);
      return ok(res, 200, { message: "Post updated successfully", data: postJSON(req, fresh, user.id) });
    }
  }
  const reactMatch = /^\/api\/community\/posts\/(\d+)\/reactions\/$/.exec(p);
  if (reactMatch && method === "POST") {
    const user = needAuth(); if (!user) return;
    const post = db.prepare("SELECT * FROM posts WHERE id=?").get(Number(reactMatch[1]));
    if (!post) return fail(res, 404, "Post not found.");
    const { fields } = await parseRequest(req);
    const type = fields.reaction_type ?? null;
    if (type === null || type === "") db.prepare("DELETE FROM reactions WHERE post_id=? AND user_id=?").run(post.id, user.id);
    else if (["like", "love", "support", "celebrate"].includes(type))
      db.prepare("INSERT INTO reactions(post_id,user_id,reaction_type) VALUES(?,?,?) ON CONFLICT(post_id,user_id) DO UPDATE SET reaction_type=excluded.reaction_type")
        .run(post.id, user.id, type);
    else return fail(res, 400, "reaction_type must be like, love, support, celebrate or null.");
    return ok(res, 200, { message: "Reaction updated", data: postJSON(req, post, user.id) });
  }
  const saveMatch = /^\/api\/community\/posts\/(\d+)\/save\/$/.exec(p);
  if (saveMatch && method === "POST") {
    const user = needAuth(); if (!user) return;
    const post = db.prepare("SELECT * FROM posts WHERE id=?").get(Number(saveMatch[1]));
    if (!post) return fail(res, 404, "Post not found.");
    await parseRequest(req).catch(() => {});
    const existing = db.prepare("SELECT 1 FROM saved_posts WHERE post_id=? AND user_id=?").get(post.id, user.id);
    if (existing) db.prepare("DELETE FROM saved_posts WHERE post_id=? AND user_id=?").run(post.id, user.id);
    else db.prepare("INSERT INTO saved_posts(post_id,user_id) VALUES(?,?)").run(post.id, user.id);
    return ok(res, 200, { message: existing ? "Post unsaved" : "Post saved", data: { is_saved: !existing, post: postJSON(req, post, user.id) } });
  }
  const commentCreate = /^\/api\/community\/posts\/(\d+)\/comments\/$/.exec(p);
  if (commentCreate && method === "POST") {
    const user = needAuth(); if (!user) return;
    const post = db.prepare("SELECT * FROM posts WHERE id=?").get(Number(commentCreate[1]));
    if (!post) return fail(res, 404, "Post not found.");
    const { fields } = await parseRequest(req);
    const content = clean(fields.content, 2000);
    if (!content) return fail(res, 400, "Comment content is required.");
    let parentId = fields.parent_id ? Number(fields.parent_id) : null;
    if (parentId && !db.prepare("SELECT id FROM comments WHERE id=? AND post_id=?").get(parentId, post.id)) parentId = null;
    const info = db.prepare("INSERT INTO comments(post_id,author_id,parent_id,content) VALUES(?,?,?,?)")
      .run(post.id, user.id, parentId, content);
    if (post.author_id !== user.id) notify(post.author_id, "comment", "New comment on your post", `${user.username} commented on "${post.title}"`);
    const comment = db.prepare("SELECT * FROM comments WHERE id=?").get(info.lastInsertRowid);
    return ok(res, 201, { message: "Comment added", data: commentJSON(comment, user.id) });
  }
  const commentLike = /^\/api\/community\/comments\/(\d+)\/like\/$/.exec(p);
  if (commentLike && method === "POST") {
    const user = needAuth(); if (!user) return;
    const comment = db.prepare("SELECT * FROM comments WHERE id=?").get(Number(commentLike[1]));
    if (!comment) return fail(res, 404, "Comment not found.");
    await parseRequest(req).catch(() => {});
    const existing = db.prepare("SELECT 1 FROM comment_likes WHERE comment_id=? AND user_id=?").get(comment.id, user.id);
    if (existing) db.prepare("DELETE FROM comment_likes WHERE comment_id=? AND user_id=?").run(comment.id, user.id);
    else db.prepare("INSERT INTO comment_likes(comment_id,user_id) VALUES(?,?)").run(comment.id, user.id);
    return ok(res, 200, { message: existing ? "Comment unliked" : "Comment liked", data: commentJSON(comment, user.id) });
  }
  const commentDelete = /^\/api\/community\/comments\/(\d+)\/$/.exec(p);
  if (commentDelete && method === "DELETE") {
    const user = needAuth(); if (!user) return;
    const comment = db.prepare("SELECT * FROM comments WHERE id=?").get(Number(commentDelete[1]));
    if (!comment) return fail(res, 404, "Comment not found.");
    if (comment.author_id !== user.id) return fail(res, 403, "You can only delete your own comments.");
    db.prepare("DELETE FROM comments WHERE id=?").run(comment.id);
    return ok(res, 200, { message: "Comment deleted" });
  }

  // ----- store: products, reviews, orders -----
  if (p === "/api/products/" && method === "GET") {
    const tag = url.searchParams.get("tag");
    const rows = tag ? db.prepare("SELECT * FROM products WHERE tag=? ORDER BY id").all(tag)
      : db.prepare("SELECT * FROM products ORDER BY id").all();
    return ok(res, 200, { data: { products: rows.map(productJSON) }, products: rows.map(productJSON) });
  }
  const productMatch = /^\/api\/products\/(\d+)\/$/.exec(p);
  if (productMatch && method === "GET") {
    const product = db.prepare("SELECT * FROM products WHERE id=?").get(Number(productMatch[1]));
    if (!product) return fail(res, 404, "Product not found.");
    const reviews = db.prepare(`SELECT r.*,u.username FROM reviews r JOIN users u ON u.id=r.user_id
      WHERE r.product_id=? ORDER BY r.id DESC`).all(product.id)
      .map((r) => ({ id: r.id, user: r.username, rating: r.rating, comment: r.comment, created_at: r.created_at }));
    return ok(res, 200, { data: { ...productJSON(product), reviews } });
  }
  const reviewMatch = /^\/api\/products\/(\d+)\/reviews\/$/.exec(p);
  if (reviewMatch && method === "GET") {
    const rows = db.prepare(`SELECT r.*,u.username,p.title AS product_title FROM reviews r
      JOIN users u ON u.id=r.user_id JOIN products p ON p.id=r.product_id
      WHERE r.product_id=? ORDER BY r.id DESC`).all(Number(reviewMatch[1]));
    return ok(res, 200, { data: { reviews: rows.map((r) => ({ id: r.id, product_id: r.product_id, product_title: r.product_title,
      user: r.username, rating: r.rating, comment: r.comment, created_at: r.created_at })) } });
  }
  if (reviewMatch && method === "POST") {
    const user = needAuth(); if (!user) return;
    const product = db.prepare("SELECT * FROM products WHERE id=?").get(Number(reviewMatch[1]));
    if (!product) return fail(res, 404, "Product not found.");
    const { fields } = await parseRequest(req);
    const rating = Math.round(Number(fields.rating));
    const comment = clean(fields.comment, 1000);
    if (!(rating >= 1 && rating <= 5)) return fail(res, 400, "Rating must be between 1 and 5.");
    if (!comment) return fail(res, 400, "Review comment is required.");
    const info = db.prepare("INSERT INTO reviews(product_id,user_id,rating,comment) VALUES(?,?,?,?)")
      .run(product.id, user.id, rating, comment);
    return ok(res, 201, { message: "Review submitted", data: { id: info.lastInsertRowid, product_id: product.id,
      user: user.username, rating, comment } });
  }
  if (p === "/api/reviews/" && method === "GET") {
    const user = needAuth(); if (!user) return;
    const rows = db.prepare(`SELECT r.*,u.username,p.title AS product_title FROM reviews r
      JOIN users u ON u.id=r.user_id JOIN products p ON p.id=r.product_id ORDER BY r.id DESC LIMIT 100`).all();
    return ok(res, 200, { data: { reviews: rows.map((r) => ({ id: r.id, product_id: r.product_id, product_title: r.product_title,
      user: r.username, rating: r.rating, comment: r.comment, created_at: r.created_at })) } });
  }
  if (p === "/api/orders/" && method === "GET") {
    const user = needAuth(); if (!user) return;
    const rows = db.prepare("SELECT * FROM orders WHERE user_id=? ORDER BY id DESC").all(user.id);
    return ok(res, 200, { data: { orders: rows.map(orderJSON) }, orders: rows.map(orderJSON) });
  }
  if (p === "/api/orders/" && method === "POST") {
    const user = needAuth(); if (!user) return;
    const { fields } = await parseRequest(req);
    const items = Array.isArray(fields.items) ? fields.items : [];
    if (!items.length) return fail(res, 400, "Order items are required.");
    const lines = [];
    for (const item of items.slice(0, 50)) {
      const qty = Math.max(1, Math.min(99, Math.round(Number(item.quantity) || 1)));
      const pid = Number(item.product_id ?? item.id) || null;
      const product = pid ? db.prepare("SELECT * FROM products WHERE id=?").get(pid) : null;
      if (product) lines.push({ product_id: product.id, title: product.title, price: product.price, quantity: qty });
      else if (clean(item.title, 160) && Number(item.price) > 0)
        lines.push({ product_id: null, title: clean(item.title, 160), price: Number(item.price), quantity: qty });
      else return fail(res, 400, "Each order item needs a valid product_id or title+price.");
    }
    const subtotal = Math.round(lines.reduce((s, l) => s + l.price * l.quantity, 0) * 100) / 100;
    const tax = Math.round(subtotal * 0.05 * 100) / 100;
    const total = Math.round((subtotal + tax) * 100) / 100;
    const address = clean(fields.shipping_address || fields.shippingAddress || fields.address, 300) || null;
    const info = db.prepare("INSERT INTO orders(user_id,subtotal,tax,total,shipping_address) VALUES(?,?,?,?,?)")
      .run(user.id, subtotal, tax, total, address);
    for (const l of lines) db.prepare("INSERT INTO order_items(order_id,product_id,title,price,quantity) VALUES(?,?,?,?,?)")
      .run(info.lastInsertRowid, l.product_id, l.title, l.price, l.quantity);
    notify(user.id, "order", "Order placed", `Order #${info.lastInsertRowid} is pending. Total $${total.toFixed(2)}.`);
    const order = db.prepare("SELECT * FROM orders WHERE id=?").get(info.lastInsertRowid);
    return ok(res, 201, { message: "Order placed successfully", data: orderJSON(order) });
  }
  const orderMatch = /^\/api\/orders\/(\d+)\/$/.exec(p);
  if (orderMatch && method === "GET") {
    const user = needAuth(); if (!user) return;
    const order = db.prepare("SELECT * FROM orders WHERE id=? AND user_id=?").get(Number(orderMatch[1]), user.id);
    if (!order) return fail(res, 404, "Order not found.");
    return ok(res, 200, { data: orderJSON(order) });
  }

  // ----- notifications / alerts -----
  if ((p === "/api/notifications/" || p === "/api/alerts/") && method === "GET") {
    const user = needAuth(); if (!user) return;
    const rows = db.prepare("SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100").all(user.id)
      .map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, is_read: !!n.is_read, created_at: n.created_at }));
    return ok(res, 200, { data: { notifications: rows, unread_count: rows.filter((n) => !n.is_read).length } });
  }
  const notifRead = /^\/api\/notifications\/(\d+)\/read\/$/.exec(p);
  if (notifRead && method === "PATCH") {
    const user = needAuth(); if (!user) return;
    db.prepare("UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?").run(Number(notifRead[1]), user.id);
    return ok(res, 200, { message: "Notification marked as read" });
  }
  if (p === "/api/notifications/read-all/" && method === "PATCH") {
    const user = needAuth(); if (!user) return;
    db.prepare("UPDATE notifications SET is_read=1 WHERE user_id=?").run(user.id);
    return ok(res, 200, { message: "All notifications marked as read" });
  }

  // ----- parental consent + dashboard (consent-based only) -----
  if (p === "/api/parental/consent/" && method === "GET") {
    const user = needAuth(); if (!user) return;
    const rows = db.prepare("SELECT * FROM parental_consents WHERE adolescent_id=?").all(user.id)
      .map((c) => ({ id: c.id, parent_email: c.parent_email, scopes: JSON.parse(c.scopes || "[]"),
        granted: !!c.granted, updated_at: c.updated_at }));
    return ok(res, 200, { data: { consents: rows } });
  }
  if ((p === "/api/parental/consent/" || p === "/api/parental/link/") && method === "POST") {
    const user = needAuth(); if (!user) return;
    if (user.role === "parent") return fail(res, 403, "Only the adolescent can grant or revoke consent.");
    const { fields } = await parseRequest(req);
    const parentEmail = clean(fields.parent_email, 160).toLowerCase();
    if (!isEmail(parentEmail)) return fail(res, 400, "A valid parent_email is required.");
    if (parentEmail === user.email) return fail(res, 400, "Parent email cannot be your own email.");
    const allowed = ["interests", "activity", "community", "orders"];
    const scopes = (Array.isArray(fields.scopes) ? fields.scopes : allowed).filter((s) => allowed.includes(s));
    const granted = fields.granted === false || fields.granted === 0 ? 0 : 1;
    db.prepare(`INSERT INTO parental_consents(adolescent_id,parent_email,scopes,granted,updated_at)
      VALUES(?,?,?,?,datetime('now')) ON CONFLICT(adolescent_id,parent_email)
      DO UPDATE SET scopes=excluded.scopes, granted=excluded.granted, updated_at=datetime('now')`)
      .run(user.id, parentEmail, JSON.stringify(scopes), granted);
    const parent = db.prepare("SELECT id FROM users WHERE email=?").get(parentEmail);
    if (parent) notify(parent.id, "consent", granted ? "Parental dashboard access granted" : "Parental dashboard access revoked",
      `${user.username} ${granted ? "approved" : "revoked"} sharing: ${scopes.join(", ") || "nothing"}.`);
    return ok(res, 200, { message: granted ? "Consent granted" : "Consent revoked",
      data: { parent_email: parentEmail, scopes, granted: !!granted } });
  }
  if (p === "/api/parental/dashboard/" && method === "GET") {
    const user = needAuth(); if (!user) return;
    const adolescentEmail = clean(url.searchParams.get("adolescent_email"), 160).toLowerCase();
    if (!isEmail(adolescentEmail)) return fail(res, 400, "adolescent_email query parameter is required.");
    const adolescent = db.prepare("SELECT * FROM users WHERE email=?").get(adolescentEmail);
    if (!adolescent) return fail(res, 404, "Adolescent account not found.");
    const consent = db.prepare("SELECT * FROM parental_consents WHERE adolescent_id=? AND parent_email=? AND granted=1")
      .get(adolescent.id, user.email);
    if (!consent) return fail(res, 403, "No active consent from this adolescent. They must approve sharing first.");
    const scopes = JSON.parse(consent.scopes || "[]");
    const summary = { adolescent: { username: adolescent.username, role: adolescent.role }, scopes,
      note: "Consent-based summary only. Chat contents and private post contents are never shared." };
    if (scopes.includes("interests")) {
      summary.interests = db.prepare(`SELECT category, COUNT(*) c FROM posts WHERE author_id=? GROUP BY category`)
        .all(adolescent.id).map((r) => ({ category: r.category, posts: r.c }));
      const tagRows = db.prepare("SELECT tags FROM posts WHERE author_id=?").all(adolescent.id);
      const tagCount = {};
      for (const r of tagRows) { try { for (const t of JSON.parse(r.tags || "[]")) tagCount[t] = (tagCount[t] || 0) + 1; } catch {} }
      summary.top_tags = Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 10)
        .map(([tag, count]) => ({ tag, count }));
    }
    if (scopes.includes("activity")) summary.activity = {
      chat_questions_asked: db.prepare("SELECT COUNT(*) c FROM chat_messages WHERE user_id=? AND sender='user'").get(adolescent.id).c,
      last_active: db.prepare("SELECT MAX(created_at) m FROM chat_messages WHERE user_id=?").get(adolescent.id).m };
    if (scopes.includes("community")) summary.community = {
      posts: db.prepare("SELECT COUNT(*) c FROM posts WHERE author_id=?").get(adolescent.id).c,
      comments: db.prepare("SELECT COUNT(*) c FROM comments WHERE author_id=?").get(adolescent.id).c,
      saved_posts: db.prepare("SELECT COUNT(*) c FROM saved_posts WHERE user_id=?").get(adolescent.id).c };
    if (scopes.includes("orders")) {
      const o = db.prepare("SELECT COUNT(*) c, COALESCE(SUM(total),0) t FROM orders WHERE user_id=?").get(adolescent.id);
      summary.orders = { count: o.c, total_spent: Math.round(o.t * 100) / 100 };
    }
    return ok(res, 200, { data: summary, ...summary });
  }

  // ----- chatbot (SSE stream, exact format the frontend parses) -----
  if (p === "/api/chatbot/" && method === "POST") {
    if (rateLimited(req, "chat", 60)) return fail(res, 429, "Too many messages. Please wait a minute.");
    const { fields } = await parseRequest(req);
    const query = clean(fields.query || fields.message || fields.text, 2000);
    if (!query) return fail(res, 400, "query is required.");
    const user = authUser(req); // optional: frontend may send empty Bearer
    const reply = replyFor(query);
    if (user) {
      db.prepare("INSERT INTO chat_messages(user_id,sender,content) VALUES(?,'user',?)").run(user.id, query);
      db.prepare("INSERT INTO chat_messages(user_id,sender,content) VALUES(?,'bot',?)").run(user.id, reply);
    }
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    const words = reply.split(/(?<=\s)/);
    let i = 0;
    const timer = setInterval(() => {
      const chunk = words.slice(i, i + 6).join(""); i += 6;
      if (chunk) res.write(`data: ${JSON.stringify({ type: "chunk", content: chunk })}\n\n`);
      if (i >= words.length) {
        clearInterval(timer);
        res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
        res.end();
      }
    }, 15);
    req.on("close", () => clearInterval(timer));
    return;
  }
  if (p === "/api/chatbot/history/" && method === "GET") {
    const user = needAuth(); if (!user) return;
    const rows = db.prepare("SELECT id,sender,content,created_at FROM chat_messages WHERE user_id=? ORDER BY id DESC LIMIT 100")
      .all(user.id).reverse();
    return ok(res, 200, { data: { messages: rows } });
  }

  return fail(res, 404, `Route not found: ${method} ${p}`);
}

// ---------- static web app (Expo export in STATIC_DIR) ----------
// Serves the built website from the same process/port as the API.
// Never intercepts /api/ or /uploads/. Returns true if it handled the request;
// false when no web build exists, so API-only runs keep their old behaviour.
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".map": "application/json; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8",
  ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf",
};
function sendFile(req, res, file) {
  const ext = path.extname(file).toLowerCase();
  const stat = fs.statSync(file);
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "Content-Length": stat.size,
    // index.html must never be cached (it points at hashed bundles);
    // hashed assets can be cached hard.
    "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=31536000, immutable",
  });
  if (req.method === "HEAD") return res.end();
  return fs.createReadStream(file).pipe(res);
}
function serveStatic(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/uploads/")) return false;
  const indexFile = path.join(STATIC_DIR, "index.html");
  if (!fs.existsSync(indexFile)) return false; // no web build — API-only mode

  let decoded;
  try { decoded = decodeURIComponent(url.pathname); } catch { decoded = url.pathname; }
  // Resolve inside STATIC_DIR and reject anything that escapes it (../, %2e%2e, ...).
  const file = path.resolve(STATIC_DIR, "." + decoded);
  const rel = path.relative(STATIC_DIR, file);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return true;
  }
  if (rel && fs.existsSync(file) && fs.statSync(file).isFile()) {
    sendFile(req, res, file);
    return true;
  }
  // Missing file WITH an extension is a real 404 (broken asset), not a route.
  if (path.extname(decoded)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return true;
  }
  // SPA fallback: extensionless routes (deep links) get the app shell.
  sendFile(req, res, indexFile);
  return true;
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", process.env.CORS_ORIGIN || "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  // static uploads
  if (url.pathname.startsWith("/uploads/") && req.method === "GET") {
    const name = path.basename(url.pathname);
    const file = path.join(UPLOAD_DIR, name);
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end("Not found"); }
    const types = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp" };
    res.writeHead(200, { "Content-Type": types[path.extname(name).toLowerCase()] || "application/octet-stream" });
    return fs.createReadStream(file).pipe(res);
  }
  // static website (everything that is not /api/ or /uploads/)
  if (serveStatic(req, res, url)) return;
  try { await handle(req, res, url); }
  catch (err) {
    console.error(err);
    if (!res.headersSent) fail(res, 500, "Internal server error.");
    else res.end();
  }
});
if (require.main === module) server.listen(PORT, HOST, () => {
  const web = fs.existsSync(path.join(STATIC_DIR, "index.html")) ? `, web app from ${STATIC_DIR}` : ", API only (no dist/ web build found)";
  console.log(`adolApp listening on http://${HOST}:${PORT} (db: ${DB_PATH}${web})`);
});
module.exports = { server, db };
