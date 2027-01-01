// The site's own /api routes: contact, the plan lookup, cloud rewrites and the anonymous events.
// The platform's sign-in kit (lib/shipsite-auth.mjs) is mounted before this and answers first.
import { handleShipsiteAuth } from "../lib/shipsite-auth.mjs";
const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...extra },
  });

export const PLAN_LIMITS = {
  free: { id: "free", cloudRewrites: 0, words: 500 },
  pro: { id: "pro", cloudRewrites: 200, words: 5000 },
  proplus: { id: "proplus", cloudRewrites: 450, words: 5000 },
};
const MAX_FREE_WORDS = 500;
const TONES = new Set(["academic", "formal", "concise"]);

function periodKey(now = new Date()) {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function readJson(request) {
  try {
    const text = await request.text();
    if (text.length > 200000) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function sessionAccount(request, env) {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)shipsite_session=([^;]+)/);
  if (!match || !env.DB) return null;
  try {
    const row = await env.DB.prepare("SELECT * FROM shipsite_sessions WHERE id = ? AND expires_at > ?")
      .bind(decodeURIComponent(match[1]), Date.now())
      .first();
    return row?.account_id ?? row?.user_id ?? null;
  } catch {
    return null;
  }
}

export async function currentPlan(env, accountId) {
  if (!accountId) return "free";
  try {
    const row = await env.DB.prepare(
      "SELECT tier FROM shipsite_payments WHERE account_id = ? AND status = 'active' AND period_end > ? ORDER BY period_end DESC LIMIT 1",
    )
      .bind(accountId, Date.now())
      .first();
    return PLAN_LIMITS[row?.tier] ? row.tier : "free";
  } catch {
    return "free";
  }
}

async function rewritesUsed(env, accountId, planId) {
  if (!env.DB || planId === "free") return 0;
  try {
    const row = await env.DB.prepare("SELECT used FROM usage_counts WHERE account_id = ? AND period = ?")
      .bind(accountId, periodKey())
      .first();
    return row?.used ?? 0;
  } catch {
    return 0;
  }
}

// A per-IP window held in this Worker's memory: best effort, enough to stop a runaway script.
const windows = new Map();
function rateLimited(key, limit, windowMs) {
  const now = Date.now();
  const hits = (windows.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) return true;
  hits.push(now);
  windows.set(key, hits);
  if (windows.size > 5000) windows.clear();
  return false;
}

function wordCount(text) {
  return (text.match(/[\p{L}\p{N}’'-]+/gu) ?? []).length;
}

const PROMPTS = {
  academic: "Rewrite each sentence in a formal academic tone suitable for a university essay. Keep every idea and fact, cite nothing new, and do not add or drop sentences.",
  formal: "Rewrite each sentence in a formal, polished tone. Keep every idea and fact, and do not add or drop sentences.",
  concise: "Rewrite each sentence more concisely, in a clear formal tone. Keep every idea and fact, and do not add or drop sentences.",
};

async function cloudRewrite(env, text, tone) {
  const base = env.LLM_API_BASE;
  const key = env.LLM_API_KEY;
  if (!base || !key) return { missing: true };
  const sentences = text
    .split(/(?<=[.!?])\s+(?=[A-Z"“\p{Lu}])/u)
    .map((s) => s.trim())
    .filter(Boolean);
  const system = `${PROMPTS[tone]} Return only a JSON array of strings, one rewritten sentence per input sentence, in the same order and the same count (${sentences.length}).`;
  const res = await fetch(`${base.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: env.LLM_MODEL ?? "gpt-4o-mini", temperature: 0.4, response_format: { type: "json_object" }, messages: [
      { role: "system", content: system },
      { role: "user", content: JSON.stringify({ sentences }) },
    ] }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) return { failed: true };
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content ?? "";
  const list = JSON.parse(content).sentences ?? JSON.parse(content);
  if (!Array.isArray(list) || list.length !== sentences.length || list.some((s) => typeof s !== "string" || !s.trim())) return { failed: true };
  return { pairs: sentences.map((original, i) => ({ original, rewritten: list[i].trim() })) };
}

export async function handleSiteApi(request, env, ctx) {
  const url = new URL(request.url);
  const { pathname } = url;
  if (!pathname.startsWith("/api/")) return null;
  const method = request.method;

  // Sign-in: the platform's kit answers when it is configured; this keeps the three routes alive when it is not.
  if (pathname.startsWith("/api/auth/")) {
    try {
      const kit = await handleShipsiteAuth(request, env);
      if (kit) return kit;
    } catch {
      // Not configured: fall through to the honest signed-out answers below.
    }
    if (pathname === "/api/auth/config" && method === "GET") return json({ methods: [], ready: false });
    if (pathname === "/api/auth/me" && method === "GET") {
      const accountId = await sessionAccount(request, env);
      if (!accountId) return json({ signed_in: false, account: null, plan: "free" }, 401);
      return json({ signed_in: true, account: { id: accountId }, plan: await currentPlan(env, accountId) });
    }
    if (pathname === "/api/auth/logout" && method === "POST") {
      return json({ ok: true }, 200, { "set-cookie": "shipsite_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax" });
    }
    return json({ error: "not_found" }, 404);
  }

  // Anonymous events from the pages: {name, path, props, sid}. This site measures aggregate
  // (runtimePrivacy.analytics), so the visit id is never stored. The id is evt_ + 16 lowercase hex,
  // written here; server-only events (checkout_started, checkout_completed, checkout_expired,
  // payment_failed, purchase, refund, paid_task) are written by the Worker's own payment code with an
  // evs_ + 16 lowercase hex id, never by a page (owner-accounts.md "Events"), so this route refuses them.
  const SERVER_ONLY_EVENTS = new Set([
    "checkout_started", "checkout_completed", "checkout_expired", "payment_failed", "purchase", "refund", "paid_task",
  ]);
  if (pathname === "/api/_site/events" && method === "POST") {
    const qaVisit = request.headers.get("x-shipsite-qa-visit");
    if (qaVisit && rateLimited(`events:${qaVisit}`, 240, 60 * 60 * 1000)) {
      return json({ error: "rate_limited", detail: "Too many events from this visit in the last hour." }, 429);
    }
    const body = await readJson(request);
    const name = typeof body?.name === "string" ? body.name : "";
    if (!/^[a-z][a-z0-9_]{1,39}$/.test(name)) return json({ error: "invalid_input" }, 400);
    if (SERVER_ONLY_EVENTS.has(name)) return json({ error: "server_only", detail: "This event is written by the Worker's own code, never by a page." }, 400);
    if (!env.DB) return json({ error: "not_connected", detail: "The event store is not connected yet." }, 503);
    const props = body?.props && typeof body.props === "object" && !Array.isArray(body.props)
      ? { ...body.props }
      : {};
    // An automated browser's events are marked probe: 1; Shipsite's record never counts them.
    if (request.headers.get("x-shipsite-probe") === "1" || (qaVisit && props.probe !== 1)) props.probe = 1;
    try {
      await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(
          `evt_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`,
          name,
          String(body?.path ?? "").slice(0, 200),
          JSON.stringify(props).slice(0, 8000),
          new Date().toISOString(),
          "",
        )
        .run();
    } catch {
      // A transient store error must not fail the page's own work.
    }
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  }

  if (pathname === "/api/_site/contact" && method === "POST") {
    if (rateLimited(`contact:${request.headers.get("cf-connecting-ip") ?? "local"}`, 10, 60 * 60 * 1000)) {
      return json({ error: "rate_limited", detail: "Too many messages from this address in the last hour. Try again later." }, 429);
    }
    const body = await readJson(request);
    const email = String(body?.email ?? "").trim();
    const message = String(body?.message ?? "").trim();
    const name = String(body?.name ?? "").trim().slice(0, 120);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200 || !message || message.length > 8000) {
      return json({ error: "invalid_input", detail: "Add an email address we can reply to and a message of up to 8,000 characters." }, 400);
    }
    if (!env.DB) return json({ error: "not_connected", detail: "The message store is not connected yet." }, 503);
    const id = `msg_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    try {
      await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, name, email, message, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(id, name, email, message, Date.now())
        .run();
    } catch {
      return json({ error: "store_failed", detail: "The message could not be stored. Please try again." }, 503);
    }
    return json({ ok: true, id });
  }

  if (pathname === "/api/pay/plan" && method === "GET") {
    const accountId = await sessionAccount(request, env);
    const planId = await currentPlan(env, accountId);
    const limits = PLAN_LIMITS[planId];
    const used = await rewritesUsed(env, accountId, planId);
    return json({
      plan: planId,
      plans: Object.values(PLAN_LIMITS).map((p) => ({ ...p, monthlyPrice: p.id === "pro" ? 9.99 : p.id === "proplus" ? 17.99 : 0 })),
      limits,
      used,
      remaining: Math.max(0, limits.cloudRewrites - used),
      period: periodKey(),
    });
  }

  if (pathname === "/api/rewrite/cloud" && method === "POST") {
    const accountId = await sessionAccount(request, env);
    if (!accountId) return json({ error: "unauthenticated", detail: "Cloud rewrites need a signed-in Pro or Pro+ account." }, 401);
    if (rateLimited(`rewrite:${accountId}`, 60, 60 * 60 * 1000)) return json({ error: "rate_limited" }, 429);
    const body = await readJson(request);
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    const tone = body?.tone;
    if (!text || !TONES.has(tone)) return json({ error: "invalid_input", detail: "Send the paragraph text and a tone of academic, formal or concise." }, 400);
    const planId = await currentPlan(env, accountId);
    const limits = PLAN_LIMITS[planId];
    if (wordCount(text) > limits.words) return json({ error: "invalid_input", detail: `The ${planId} plan rewrites up to ${limits.words} words at a time; this text has ${wordCount(text)}.` }, 400);
    const idempotencyKey = request.headers.get("idempotency-key") ?? "";
    if (env.DB && idempotencyKey) {
      const stored = await env.DB.prepare("SELECT response FROM rewrite_results WHERE idempotency_key = ?").bind(idempotencyKey.slice(0, 128)).first();
      if (stored) return json(JSON.parse(stored.response));
    }
    const used = await rewritesUsed(env, accountId, planId);
    if (used >= limits.cloudRewrites) {
      return json({ error: "allowance_exhausted", detail: `The ${planId} plan's ${limits.cloudRewrites} cloud rewrites for this month are used. The next allowance starts next month.` }, 402);
    }
    const out = await cloudRewrite(env, text, tone);
    if (out.missing) return json({ error: "api_key_missing", detail: "Cloud rewrite is not connected yet." }, 503);
    if (out.failed) return json({ error: "provider_error", detail: "The cloud model did not answer cleanly. Try again." }, 502);
    const response = { pairs: out.pairs, remaining: limits.cloudRewrites - used - 1 };
    if (env.DB) {
      try {
        await env.DB.batch([
          env.DB.prepare("INSERT INTO usage_counts (account_id, period, used) VALUES (?, ?, 1) ON CONFLICT(account_id, period) DO UPDATE SET used = used + 1")
            .bind(accountId, periodKey()),
          env.DB.prepare("INSERT OR REPLACE INTO rewrite_results (idempotency_key, response, created_at) VALUES (?, ?, ?)")
            .bind(idempotencyKey.slice(0, 128) || crypto.randomUUID(), JSON.stringify(response), Date.now()),
        ]);
      } catch {
        // The answer stands; the count is what could not be written.
      }
    }
    return json(response);
  }

  // Sales are closed (publicSalesAllowed is false): no checkout can start, and the visitor-facing payment
  // addresses land on the pricing page instead of a raw error.
  if (pathname === "/api/pay/webhook" && method === "POST") return json({ received: true });
  if ((pathname === "/api/pay/return" || pathname === "/api/pay/portal") && method === "GET") {
    return new Response(null, { status: 302, headers: { Location: "/pricing/", "cache-control": "no-store" } });
  }
  if (pathname === "/api/pay/checkout") {
    // A person opening this address in a browser gets the plans; a script gets the state.
    if ((request.headers.get("accept") ?? "").includes("text/html")) {
      return new Response(null, { status: 302, headers: { Location: "/pricing/", "cache-control": "no-store" } });
    }
    return json({ error: "sales_paused", detail: "Pro and Pro+ are not on sale yet." }, 503);
  }
  if (pathname === "/api/pay/status") return json({ keysBound: false, mode: "setup", ready: false, project: env.SHIPSITE_PROJECT_ID ?? null, products: [] });
  return null;
}
