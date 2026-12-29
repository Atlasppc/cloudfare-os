# AtlasPPC.RAG — office Free Edition

This branch is the office production branch. It must not be force-synced from the personal repository. Review and merge updates from main deliberately.

**Application:** https://atlasppc-rag.supportatlasppc.workers.dev/rag

## Responsibility model
- Guest: no login; search only explicitly published passages; never upload, list the private library or browse raw staff documents.
- Staff user: individual username/password, local spreadsheet analysis, shared authenticated office library and upload attribution. New uploads are private to authenticated staff until an administrator publishes them.
- Administrator: create staff accounts, reset temporary passwords, enable/disable staff, publish/unpublish confirmed documents and delete saved files. Recent audit history records actor, action, document/user, and time.
- New users change their temporary password before opening staff documents. Sessions expire after eight hours; password resets and disable actions revoke sessions.

The source file stays on the device. Saving sends the chosen extracted text or spreadsheet selection, not the original binary; the saved selection is bounded to 180 KB per request, 120 passages, and 200 saved files. Split large selections. Guests get exact matching passages, not fabricated answers or access to private files. Local spreadsheet calculations work without AI; Workers AI interpretation is capped at five calls per UTC day. No paid provider, database upgrade, or storage add-on is required. Free quotas and service availability remain governed by Cloudflare.

## Deployment
Use Workers Free, the existing `atlasppc-rag` D1 database and AI binding. Run `migrations/0004_office_rbac.sql` on the office database. Configure encrypted runtime secret `OFFICE_PASSWORD_PEPPER` (random 43+ characters; never commit, reveal or rotate it without a password reset plan). Provision the first administrator directly in D1 with a unique 16-byte salt, browser PBKDF2-SHA256 (600,000 rounds, 32-byte proof, base64url), and HMAC-SHA256 over `password:v1:username:salt:proof` using the runtime pepper. Never store a plaintext password. Set must_change=1 for the initial admin.

Build uses `src/office-worker.mjs`, with static-assets `run_worker_first: true` so legacy routes cannot bypass the office Worker. Use the existing Cloudflare Free build command and `pnpm run deploy:manual`. Run `pnpm test` including `test/office.test.mjs` before every deployment. Keep the account on Workers Free and retain the daily AI limit of five.

The previous Orbit routes and legacy token are not accepted by the new office Worker. The separate legacy tables remain untouched; legacy documents were not auto-published or migrated.
