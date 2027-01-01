# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
- 2027-01-01 · D1 limit resolved for this site: paraphrasing-tool-for-essays-db (preview, 3918bf5f…) and paraphrasing-tool-for-essays-db-prod (production, 406d03cb…) exist and are bound as DB in wrangler.toml per environment; /api/_sit — why: 2026-12-29 open issue said D1 was at the account limit and contact/sign-in answered not_connected; run 2027-01-01 created/bound the site's own databases and applied migrations (d1_migrations has 0001_init.sql). (from run_e98c8040-c29)
- 2027-01-01 · Zone paraphrasingtoolforessays.com created in Cloudflare (pending): nameservers aarav.ns.cloudflare.com and evangeline.ns.cloudflare.com — the owner must set these at the registrar. Zone id 3a78b76b95c444c91c40920e693f20 — why: Task run: zone did not exist (account had 5 other zones, none matching); created per domain setup rules, HTTPS settings applied while pending. (from run_09c9750d-55a)
- 2026-12-29 · Cloudflare D1 is at the account limit (35 databases, none for this site): the contact form and sign-in store answer not_connected until a database named paraphrasing-tool-for-essays-db is created and bound as DB. — why: wrangler d1 create refused on 2026-12-29; deleting another site's database is not ours to do, so the owner must free one slot. (from run_41f3d96e-a71)
- 2026-12-29 · The home first-screen draft (states empty/working/result) was never rendered: the owner's Cloudflare browser allowance was spent. Its look follows the "Paired lines" system in the design document; the engineer should che — why: render_draft refused with owner_browser_unavailable in the design run. (from run_dbc87a06-e9a-design)

## Lessons
_(none yet)_
