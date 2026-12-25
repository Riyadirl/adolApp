// End-to-end API smoke test. Usage:
//   PORT=18000 DB_PATH=/tmp/adol-test.db JWT_SECRET=test node server.js &
//   BASE=http://localhost:18000 node smoke-test.js
const BASE = process.env.BASE || "http://localhost:8000";
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`PASS ${name}`); }
  else { failed++; console.log(`FAIL ${name} ${extra}`); }
}
async function call(method, path, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  const res = await fetch(BASE + path, { method, headers, body: payload });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
}
(async () => {
  const stamp = Date.now();
  const email = `teen${stamp}@example.com`, parentEmail = `parent${stamp}@example.com`;

  let r = await call("GET", "/api/health/");
  check("health", r.status === 200 && r.json.success);

  r = await call("POST", "/api/register/", { body: { username: "Test Teen", email, password: "secret123", role: "adolescent", gender: "female", dob: "2010-05-01" } });
  check("register adolescent", r.status === 201 && r.json.success && !!r.json.access && !!r.json.refresh, r.text.slice(0, 200));
  const token = r.json.access, refresh = r.json.refresh, userId = r.json.id;

  r = await call("POST", "/api/register/", { body: { username: "Dup", email, password: "secret123" } });
  check("register duplicate rejected", r.status === 409);

  r = await call("POST", "/api/login/", { body: { email, password: "wrong-pass" } });
  check("login wrong password rejected", r.status === 401);

  r = await call("POST", "/api/login/", { body: { email, password: "secret123" } });
  check("login shape (id/username/email/role/access/refresh)", r.status === 200 && r.json.id === userId &&
    r.json.username === "Test Teen" && r.json.role === "adolescent" && !!r.json.access && !!r.json.refresh);
  const tok = r.json.access;

  r = await call("POST", "/api/token/refresh/", { body: { refresh } });
  check("token refresh", r.status === 200 && !!r.json.access);

  r = await call("GET", "/api/dashboard/", { token: tok });
  check("dashboard shape (username/features/guides)", r.status === 200 && r.json.username === "Test Teen" &&
    Array.isArray(r.json.features) && Array.isArray(r.json.guides));

  // community: multipart create exactly like CreatePostScreen
  const form = new FormData();
  form.append("title", "My study routine");
  form.append("content", "Sharing what helped me focus before exams.");
  form.append("category", "experiences");
  form.append("tags", "study, focus");
  r = await call("POST", "/api/community/posts/", { token: tok, form });
  check("create post (multipart)", r.status === 201 && r.json.success && r.json.data.author.id === userId, r.text.slice(0, 200));
  const postId = r.json.data.id;

  r = await call("GET", "/api/community/posts/?category=experiences", { token: tok });
  check("list posts shape data.posts[] + user_interaction", r.status === 200 && Array.isArray(r.json.data.posts) &&
    r.json.data.posts.some((p) => p.id === postId && p.user_interaction && p.stats && Array.isArray(p.tags)));

  r = await call("POST", `/api/community/posts/${postId}/reactions/`, { token: tok, body: { reaction_type: "support" } });
  check("reaction support", r.status === 200 && r.json.data.user_interaction.reaction_type === "support" && r.json.data.user_interaction.is_supported);

  r = await call("POST", `/api/community/posts/${postId}/save/`, { token: tok });
  check("save post toggle on", r.status === 200 && r.json.data.is_saved === true);

  r = await call("POST", `/api/community/posts/${postId}/comments/`, { token: tok, body: { content: "Thanks for sharing!" } });
  check("create comment", r.status === 201 && r.json.data.content.includes("Thanks"));
  const commentId = r.json.data.id;

  r = await call("POST", `/api/community/posts/${postId}/comments/`, { token: tok, body: { content: "Reply here", parent_id: commentId } });
  check("create reply", r.status === 201 && r.json.data.parent_id === commentId);

  r = await call("POST", `/api/community/comments/${commentId}/like/`, { token: tok });
  check("like comment", r.status === 200 && r.json.data.user_interaction.is_liked === true);

  r = await call("GET", `/api/community/posts/${postId}/`, { token: tok });
  check("post detail with nested comments", r.status === 200 && r.json.data.comments.length === 1 &&
    r.json.data.comments[0].replies.length === 1);

  const editForm = new FormData();
  editForm.append("title", "My study routine (updated)");
  editForm.append("content", "Updated content.");
  editForm.append("category", "resources");
  r = await call("PATCH", `/api/community/posts/${postId}/`, { token: tok, form: editForm });
  check("edit post (multipart PATCH)", r.status === 200 && r.json.data.title.includes("updated"));

  // store
  r = await call("GET", "/api/products/");
  check("products seeded (10)", r.status === 200 && r.json.data.products.length === 10 && r.json.data.products[0].title === "Multi Vitamin");

  r = await call("POST", "/api/products/1/reviews/", { token: tok, body: { rating: 5, comment: "Good quality." } });
  check("create review", r.status === 201 && r.json.data.rating === 5);

  r = await call("GET", "/api/reviews/", { token: tok });
  check("list reviews", r.status === 200 && r.json.data.reviews.length >= 1);

  r = await call("POST", "/api/orders/", { token: tok, body: { items: [{ product_id: 1, quantity: 2 }, { product_id: 8, quantity: 1 }] } });
  check("create order (server total 31.98+5% tax=33.58)", r.status === 201 && Math.abs(r.json.data.total - 33.58) < 0.01, r.text.slice(0, 200));

  r = await call("GET", "/api/orders/", { token: tok });
  check("list orders", r.status === 200 && r.json.data.orders.length === 1 && r.json.data.orders[0].items.length === 2);

  r = await call("GET", "/api/notifications/", { token: tok });
  check("notifications (welcome + order)", r.status === 200 && r.json.data.notifications.length >= 2);

  // chatbot SSE
  const chatRes = await fetch(BASE + "/api/chatbot/", { method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` },
    body: JSON.stringify({ query: "How can I deal with exam stress?" }) });
  const chatText = await chatRes.text();
  const chunks = chatText.split("\n").filter((l) => l.startsWith("data:"))
    .map((l) => { try { return JSON.parse(l.slice(5)); } catch { return null; } }).filter(Boolean);
  const fullReply = chunks.filter((c) => c.type === "chunk").map((c) => c.content).join("");
  check("chatbot SSE chunks + safe reply", chatRes.status === 200 && chunks.length > 2 &&
    fullReply.toLowerCase().includes("sleep") && fullReply.includes("not a doctor"), fullReply.slice(0, 160));

  const crisisRes = await fetch(BASE + "/api/chatbot/", { method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` },
    body: JSON.stringify({ query: "I want to kill myself" }) });
  const crisisText = await crisisRes.text();
  check("chatbot crisis safe-completion (999 + trusted adult)", crisisText.includes("999") && crisisText.toLowerCase().includes("trusted adult"));

  r = await call("GET", "/api/chatbot/history/", { token: tok });
  check("chat history stored", r.status === 200 && r.json.data.messages.length >= 4);

  // parental consent flow
  r = await call("POST", "/api/register/", { body: { username: "Test Parent", email: parentEmail, password: "secret123", role: "parent", gender: "male", dob: "1985-01-01" } });
  const parentTok = r.json.access;
  check("register parent", r.status === 201 && r.json.role === "parent");

  r = await call("GET", `/api/parental/dashboard/?adolescent_email=${encodeURIComponent(email)}`, { token: parentTok });
  check("parental dashboard blocked without consent", r.status === 403);

  r = await call("POST", "/api/parental/consent/", { token: tok, body: { parent_email: parentEmail, scopes: ["interests", "community"], granted: true } });
  check("adolescent grants consent", r.status === 200 && r.json.data.granted === true);

  r = await call("GET", `/api/parental/dashboard/?adolescent_email=${encodeURIComponent(email)}`, { token: parentTok });
  check("parental dashboard scoped (no orders/activity/chat content)",
    r.status === 200 && !!r.json.data.interests && !!r.json.data.community && !r.json.data.orders && !r.json.data.activity,
    r.text.slice(0, 300));

  r = await call("POST", "/api/parental/consent/", { token: tok, body: { parent_email: parentEmail, scopes: [], granted: false } });
  r = await call("GET", `/api/parental/dashboard/?adolescent_email=${encodeURIComponent(email)}`, { token: parentTok });
  check("parental dashboard blocked after revoke", r.status === 403);

  // change password + delete post/comment cleanup paths
  r = await call("PATCH", "/api/change-password/", { token: tok, body: { email, current_password: "secret123", new_password: "newsecret456" } });
  check("change password", r.status === 200 && r.json.success);
  r = await call("POST", "/api/login/", { body: { email, password: "newsecret456" } });
  check("login with new password", r.status === 200);
  const tok2 = r.json.access;

  r = await call("DELETE", `/api/community/comments/${commentId}/`, { token: tok2 });
  check("delete own comment", r.status === 200);
  r = await call("DELETE", `/api/community/posts/${postId}/`, { token: tok2 });
  check("delete own post", r.status === 200 && r.json.success);

  r = await call("GET", "/api/community/posts/");
  check("unauthenticated posts rejected", r.status === 401);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
