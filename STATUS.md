# Status and session handoff

## 2026-12-26 — bootstrap

Repository registered in Sharealedger community and created as the public implementation home for related personal management tools, with Journal Studio first. The design proposal remains in the conceptual-model repository: [PR #1](https://github.com/sharealedger-org/spec-conceptual-model/pull/1).

The first portable extraction replaces the private prototype's hardcoded author, years and provider-specific revision assumptions. Core, composition, in-memory adapter and injected AI draft adapter are present. **22 synthetic tests passed** locally on December 26. No real user data, credentials, or private deployment settings were imported. No production app or remote service is deployed from this repository.

## Next work

1. Add durable local file storage binding and tests for backup, atomic replace, lock and stale-write recovery. Design retry-safe installment IDs and manifest closure.
2. Separate the Dropbox adapter from hosting and owner identity; implement secure renewable credentials, revocation, exact resource allowlist and failure cases. Validate only in an authorized private deployment.
3. Port the browser UI and capture inbox, preserving no-AI operation; introduce provider-neutral draft handoff and optional MCP/REST adapter.
4. Optional phone and local message-enrichment adapters, with strict source provenance and no guessed authors.
5. Verify export/import and equivalence across independent durable storage bindings before claiming interoperability.

Future tools may share infrastructure in this repository; no commitment to build them yet. The current private prototype is unchanged and must remain operational.

## 2026-12-26 — browser-only pilot

Branch: journal-browser-pilot. Added dependency-free responsive static UI, sample journal, local file import and explicit backup/updated downloads, editable continuation stamp, formatted/raw reader, author and location fields, GPS (permission required), source insertion and journal search. Dropbox adapter uses short-lived PKCE browser sessions; it never stores tokens persistently. No client ID or live settings included. Conditional revision updates and exact-byte backup tested against a mock provider. 25 synthetic Node tests passed. A local browser smoke test was attempted but the installed Chromium executable is missing its binary; real browser and iPhone tests remain outstanding. No live Dropbox write tested. Capture inbox, message enrichment, AI workflow, city resolution and certification remain deferred. No dedicated backend planned unless a concrete need develops. Existing private prototype untouched.

Next: review browser UI on GitHub Pages; register public Dropbox app ID and callback; validate direct CORS, OAuth and save/backup against a disposable authorized test file. Assess session expiry UX. Do not migrate private records to Git.

### Pages preview verification

GitHub Pages enabled from journal-browser-pilot, root directory. [Build and deployment #1](https://github.com/sharealedger-org/tool-personal-management/actions/runs/51984196837) succeeded. [Public preview](https://sharealedger-org.github.io/tool-personal-management/tools/journal-studio/web/) loaded in cloud Chrome. Opened fictional sample, continued today's entry, observed editable timestamp, saved and confirmed the continuation in both formatted and raw Markdown views, then closed sample. This supersedes the earlier unavailable local Chromium smoke test for those specific flows. Real iPhone/Safari, local file download, live Dropbox, GPS and AI remain unverified. Public preview contains no private content or credentials; main remains unmerged.

### 2026-12-26 — resilient browser saves and portable capture

Added installment IDs and SHA-256 payload fingerprints, retry detection, explicit conflict review, and recovery file export/import (no plaintext personal content stored in shared-origin Web Storage). Backup and conditional revision writes remain mandatory; only verified results clear the draft. Added add-only annual journal creation, disconnect, browser CSP, portable capture JSON with original text/supplied metadata/ID, capture route and import at writing point, plus AI-neutral manual draft handoff and engine label. No real journal data, credentials, or deployment settings added. **31 synthetic tests pass**, including injected lost-write response, duplicate prevention, stale writes and add-only creation. Browser and live Dropbox testing follow. Captured files remain in user-owned storage; direct inbox sync/listing and Mac enrichment remain pending. Spec PR #1 remains the design reference. Existing private app untouched.
