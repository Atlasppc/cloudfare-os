# Free Edition verification

Local verification (Node 24, 28 December 2026):
- **14/14 automated tests passed.**
- Node syntax validation for backend, gadget schemas, frontend modules, config utility and browser smoke test.
- Actual SQL migrations executed against in-memory SQLite, D1 API shape simulated, AI responses mocked; verified authentication, origin checks, session invalidation, notes, tasks, chat history, opt-in context, gadget create/edit/delete/export, strict gadget schema, rejected arbitrary code types, shared AI quota, concurrent reservations, failure accounting and config/frontend contracts.
- Config test verifies exactly the ordinary ASSETS, DB and AI bindings and no Dynamic Workers / Containers / R2 / KV / service / queue bindings.
- Frontend test verifies unique HTML IDs and every referenced element exists, script files exist, no innerHTML or eval, same-origin API paths.
- Real browser smoke test is included. The local execution host does not have a working Chromium binary; a previous attempt failed at browser launch. GitHub Actions can run the browser test if workflow access and runner installation are available. Do not claim a passed live browser test until it runs.
- Cloudflare Wrangler cloud deployment and Workers AI live inference have not been tested against the owner's account. Free-tier eligibility follows documented service requirements, not measured live billing or guarantees. Check target account plan, D1 migrations, API, browser, model availability and usage after deployment.
- Original monorepo packages were not modified or rebuilt. This edition is independent; upstream CI remains unchanged.

## GitHub verification
- First GitHub Actions contract job passed. The browser job stopped at dependency installation because pnpm 11 blocked the esbuild and workerd lifecycle scripts.
- The independent workspace now explicitly permits only those two required build scripts (no blanket approval). On corrected main commit `19229f11f7bc957897fbdb86452e0a59ed04cf0a`, both contract and Chromium browser jobs passed in [GitHub Actions run 52205214433](https://github.com/Sathyamoorthy143/cloudflare-os/actions/runs/52205214433). This is an end-to-end browser test with mocked bindings, not a live Cloudflare deployment.

## Cloudflare setup (28 December 2026)
- The dedicated Worker and D1 database were provisioned on the owner's verified Workers Free account. Both migrations were executed in the D1 console; six application tables were verified. Manual SQL initialization does not track migration filenames.
- An account-owned Individual Workers Editor API token was scoped to the dedicated Worker and stored as an encrypted GitHub Actions repository secret. The account and existing D1 IDs are repository variables. The workflow checks the live public frontend and anonymous API response after deployment; authenticated data and live Workers AI still require the private workspace login secret.

## Workspace Plus v2 verification
- Local automated API, SQLite, parser and security regression suite: 21/21 passed. Tests cover private documents and retrieval, allowlisted models, daily automation deduplication, safe restore and separately authenticated read-only MCP. Browser smoke now covers CSV, XLSX and text PDF import, analytics, automation and backup. GitHub Actions browser and production deployment results must be confirmed separately. External credentials and live model inference remain owner-dependent.
