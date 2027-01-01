-- Paraphrasing Tool for Essays: the tables the site's Worker reads and writes.
-- Monthly cloud rewrites used per account and billing period.
CREATE TABLE IF NOT EXISTS usage_counts (
  account_id TEXT NOT NULL,
  period TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  UNIQUE(account_id, period)
);

-- Stored results of cloud rewrites, keyed by the client's idempotency key (a replay returns the stored answer).
CREATE TABLE IF NOT EXISTS rewrite_results (
  idempotency_key TEXT PRIMARY KEY,
  response TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- Messages from the contact form, until the owner deletes them in Studio.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- Paid plans: tier and when the current period ends.
CREATE TABLE IF NOT EXISTS shipsite_payments (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  tier TEXT NOT NULL,
  status TEXT NOT NULL,
  period_end INTEGER NOT NULL
);

-- Anonymous events from the pages and the Worker (task starts, outcomes, funnel steps).
-- id is evt_ + 16 lowercase hex for page events, evs_ + 16 hex for server-written ones
-- (checkout_started after creation, verified purchase/refund, trial tasks); rows are never
-- retagged in place. The site measures aggregate (runtimePrivacy.analytics), so sid is empty.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT,
  sid TEXT
);
CREATE INDEX IF NOT EXISTS shipsite_events_occurred_idx ON shipsite_events (occurred_at);
