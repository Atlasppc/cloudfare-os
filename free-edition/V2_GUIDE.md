# Orbit Workspace Plus (v2): Cloudflare Free

The existing fork, Worker, D1 database, workspace token and GitHub Actions deployment remain in place. The original upstream Cloudflare OS is not modified. This is a bounded personal application, not the upstream paid Dynamic Workers runtime.

## Deploy safely

1. Keep Workers Free. Back up the database or record its Time Travel bookmark before changing the schema.
2. On the existing `orbit-workspace-free` D1 database, apply `0003_workspace_plus.sql` **before** the v2 Worker deployment. It adds documents, chunks, settings and daily automation history without altering original tables. It is idempotent. Existing manually initialized databases should use the D1 SQL console; do not create a second database. The deployment credential is still scoped only to the Worker. Future migration history should be reviewed manually.
3. Use GitHub Actions on main. The workflow tests the code, assembles pinned self-hosted PDF.js assets, deploys to the existing Worker and verifies the anonymous API. No new paid service is provisioned.
4. Sign in using the existing `WORKSPACE_TOKEN` secret. Keep it private. Confirm the Documents, Analytics, Automation and Backup & integrations tabs.

## Features and limits

- **Documents** — XLSX up to 32 MB, other files up to 8 MB. Workbook processing runs in a browser worker and skips unrelated ZIP members. The first preview covers rows 1–5,000. Select up to 10,000 consecutive Excel rows and 256 columns. Big workbooks open one sheet at a time. Preview reads saved formula values only, keeps raw date serials and executes no macros. The reader bounds worksheet XML at 128 MB, shared strings at 64 MB and selected XML at 200 MB. Large selections are divided into numbered documents on confirmation. Each library entry supports 60,000 characters and up to 60 chunks. The library holds 100 documents. PDFs require selectable text and support up to 100 pages. Only the reviewed text is saved.
- **Retrieval-augmented chat:** the document search endpoint ranks up to five matched lexical terms via bound SQL, with bounded excerpts and named chunk references. Opt in to document retrieval in AI chat. This is lexical RAG, not semantic embeddings, vector search or NotebookLM.
- **AI model selection:** GLM 4.7 Flash and Gemma 4 are allowlisted, subject to availability. The shared five-attempt daily app cap is unchanged. No automatic paid fallback, no automatic retries, no actual neuron meter. See Cloudflare account-level usage; the Free plan can refuse requests after limits.
- **Analytics:** import a worksheet or CSV, select planned and actual numeric columns, calculate totals, gap and achievement. First nonempty row is the header; invalid/blank pairs are skipped and counted. Exclude subtotal/total rows before import if they would double-count. Save a KPI gadget. Spreadsheet parsing does not calculate formulas.
- **Automation:** one scheduled daily digest at 09:00 IST (03:30 UTC), with manual Run now, one record per Indian calendar date, 90 days of history, no retries. Only aggregate open and due counts are calculated. Disable using the UI. One Cron Trigger counts against the account's Free limit of five.
- **Telegram:** optional, disabled by default. No Telegram data leaves the app before credentials are configured and the owner opts into delivery. Only counts and date are sent; no titles or document text.
- **Backup:** manual full JSON download includes v1 records plus ready document chunks. Opt-in browser setting downloads a copy on the first workspace login/open each UTC day, when browser is available. This is not an unattended cloud/off-site backup service. D1 Free also has seven-day Time Travel recovery. Keep exported files safely on independent storage.
- **Restore:** merge version 2 or 3 backup JSON, skip existing IDs, report failures; no destructive replacement or AI usage resets. Message IDs are preserved where no conflict exists; records that conflict are skipped. Do not import untrusted backups. Backup does not include secrets or automation preferences.
- **MCP:** optional stateless Streamable HTTP route `/mcp`; Bearer auth uses a separate secret; legacy read-only access covers open tasks, titles and document excerpts. The owner may enable note and task editing in Settings. No arbitrary tool execution, free AI inference or OAuth server implementation. Clients must support a manually supplied Authorization header and JSON-only HTTP responses, not SSE-only/OAuth-only clients.

## Google Drive (optional, user-provided configuration)

This uses Google Picker with the limited `drive.file` scope. No Google service account keys or refresh tokens are stored in D1 or on GitHub. Only a selected file is downloaded by the browser, then extracted and previewed before saving. Google Docs export as text; Sheets export as XLSX; other supported uploaded files download as-is.

1. Create/select a Google Cloud project and enable Google Drive API and Google Picker API. Do not enable billing or add paid services just for this feature.
2. Configure OAuth consent. For personal testing add your own account as a test user if required.
3. Create an OAuth web client with the exact Worker URL in Authorized JavaScript origins, e.g. `https://orbit-workspace-free.sk143sathyabusiness.workers.dev`.
4. Create an API key restricted to that HTTPS site and the Google Picker API. Record the Cloud project number.
5. In Documents, expand Google Drive. Enter the public OAuth client ID, restricted API key and numeric project number. Load Picker, choose one file, consent, review the preview and save. Credentials are not persisted by Orbit; tokens live only in memory during selection and download.

Official setup: https://developers.google.com/workspace/drive/picker/guides/web-picker and https://developers.google.com/identity/oauth2/web/guides/use-token-model. The external Google integration must be verified using your configured project and account; testing/consent restrictions can affect access. The user is responsible for provider terms and quotas.

## Telegram and MCP (optional secrets)

Cloudflare Worker Settings → Runtime variables and secrets → Add variable (Secret):
- `TELEGRAM_BOT_TOKEN`: token from your own Telegram bot.
- `TELEGRAM_CHAT_ID`: approved destination numeric chat ID. Start the bot from that chat first. Enable delivery in Automation and Run now if no digest has already run for the day. If the day's digest ran while disabled, wait until tomorrow; the system will not duplicate it.
- `MCP_TOKEN`: distinct 43–128 character URL-safe cryptographically random token. Do not reuse your master workspace login or deployment API token.

### Connect your MCP client

1. Sign in to Orbit and open **Settings → MCP server**. Select **Create read/write key** and confirm with your workspace token. Keep the workspace token private.
2. Copy the one-time header into your trusted client’s secret storage. For separate fields, set the name to `Authorization` and the value to `Bearer <key>`. Use Streamable HTTP at `https://orbit-workspace-free.sk143sathyabusiness.workers.dev/mcp`. Use JSON responses. Browser requests must come from the workspace origin.
3. Refresh tools. The optional Worker secret `MCP_TOKEN` remains read-only with `list_tasks`, `list_notes` and `search_documents`. The owner-issued key adds IDs, `all_tasks`, `get_note`, `create_note`, `update_note`, `create_task` and `set_task_done`. Pass the current `updated_at` from `get_note` for edits. Refresh Orbit to see client changes.
4. One read/write key is active at a time. It stays valid until replaced or revoked in Settings, including after logout. Revoke it if lost. This does not disable the separate read-only Worker secret. D1 creates `orbit_mcp_key` on first key management and stores only a digest, excluded from workspace backups. No manual migration is needed on v2.

Treat retrieved content as untrusted. Require approval for writes in your client. No delete, arbitrary SQL, messaging or AI tools are exposed.

## Security and operational checks

Keep the account on Workers Free; ordinary Workers, D1, static assets, Workers AI and one Cron Trigger only. No R2, Dynamic Workers, Durable Objects, Containers, Vectorize, paid AI Gateway or external paid APIs. Google and Telegram are optional third-party integrations; no claim that their terms will remain free forever. Workspace authentication and encrypted secrets remain. No scripts or imported formulas execute. Imported documents are untrusted reference data; AI answers are not guaranteed accurate. Use data you are authorized to store and share.

Daily Workers/D1/AI limits are account-wide; the app's attempt cap is supplementary. If limits are reached, wait for reset; never upgrade automatically. Workers Free CPU is tight, so operating on bounded data and parsing in the browser is deliberate. Large backups or slow upstream services may fail; export smaller sets or retry after the limit resets.

Tests: `pnpm test` (SQLite-backed contract and import tests); `pnpm run test:browser` (bundles PDF.js and runs actual Chromium with mock D1/AI, including local CSV, XLSX and PDF fixtures). Live authenticated database, external credentials and inference must be verified separately with the owner after deploy.

## Interactive Colab and the daily digest

For scheduled work, put each follow-up in Tasks and give it a due date. In Automation, enable the daily digest and save. The 03:30 UTC trigger runs at 09:00 IST. Run now consumes the same daily slot. Recent runs shows counts even without Telegram. Enabling Telegram requires both Worker secrets described above, and sends counts only. The digest does not run a model or reimport spreadsheets.

For interactive reasoning, open [Orbit_Colab.ipynb](https://colab.research.google.com/github/Sathyamoorthy143/cloudflare-os/blob/main/free-edition/notebooks/Orbit_Colab.ipynb) and run cells 1 and 2. The notebook uses Ollama's local OpenAI-compatible chat API and selects one model based on GPU memory. Use auto for a standard runtime. Resource availability varies.

In AI assistant, create a conversation, check **Use Google Colab**, type the question and select **Get code**. Paste the code into cell 3's hidden prompt. Review the proposed response and type SEND. Select **Check reply** in Orbit. If you navigated away, reopen the chat. A code allows reading one question and returning one answer within 20 minutes. A newer message invalidates it. Keep it private. No chat history, notes, documents or MCP credentials are transferred automatically. A returned answer becomes part of chat history just like other replies.

This interactive option does not consume a Workers AI attempt. It never exposes the notebook as a public service. Leave the checkbox clear for regular Workers AI chat and in-app document retrieval.

## GPU usage email dashboard

Open the dashboard link in an Orbit GPU email to view a dated snapshot after signing in. The URL fragment contains only a timestamp, six elapsed time values and two running flags. It is a client-side report, not an authoritative balance or a command link. Reply STATUS for a fresh email.

Send START COLAB, STOP COLAB, START KAGGLE or STOP KAGGLE as the first line of a reply from the configured Gmail account to itself. Timers are independent and continue until STOP. They do not control provider runtimes. Times use IST, Monday weeks and calendar months. Personal budgets per provider are 2, 10 and 40 hours. Scheduled summaries are separate from the daily Orbit task digest.

## Interactive Studio client API

Open [the Colab notebook](https://colab.research.google.com/github/Sathyamoorthy143/cloudflare-os/blob/main/free-edition/notebooks/Orbit_Colab.ipynb) and use cells 1, 2, 5 and 6. In Settings → Colab Studio API enter only the pairing code from cell 5. This registers two separate key digests and a model. The client key can submit a job and list the model. The notebook key can retrieve and answer the current job only. Rotate by pairing a new setup secret, or revoke in Settings. The workspace login and MCP tokens are unrelated.

Use the displayed base URL ending in `/api/v1`, with bearer authentication. Supports GET `/models` and POST `/chat/completions`. Use one non-streaming text request, up to 16 messages and 6,000 characters total, 1–1,600 output tokens, no tools, no automatic retries. Set a client timeout above 95 seconds. In Colab, run cell 6 in Process one mode and review the text before typing RUN. The endpoint waits up to 90 seconds. Requests can expire during slow model startup. No background notebook polling. D1 keeps one temporary job, clears it after the request, and purges interrupted jobs on replacement or daily cleanup. The task digest schedule is unchanged.
