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

### 2026-12-26 — Mac attribution and connection continuity

Published browser continuation/cancel tested on fictional sample; Dropbox developer setup prepared outside Git with App Folder scope and limited metadata/content permissions. Added capture metadata separation (exact text inside marker), clearing imported source after insertion, and tab-lifetime remembrance of the public client identifier only. Ported optional Mac read-only SQLite attribution pilot into tools/journal-studio/mac, including exact unique matching, author labels, optional timestamps, opt-in omission of verified attachment-only rows, and a hash-bound review-only proposal; no source file writes. **33 Node and 11 Python synthetic tests pass.** Real Mac database schema, iPhone shortcut and live Dropbox OAuth/write still need validation. No private content or developer configuration committed; no automatic historical journal mutation. Existing private prototype unchanged.

### 2026-12-26 — live isolated Dropbox integration verification

Cloud browser OAuth completed with S256 PKCE against a development App Folder app. The consent page explicitly limited access to its own folder. Created a disposable annual file for year 2099 (add-only), saved a fictional test entry, received backup-success acknowledgement and verified saved content by read-back, then closed and reopened in the same tab without reconnecting. No private annual journal accessed or modified. The test file and its backup remain in the isolated private app folder for inspection; no personal account identifiers/configuration included here. Independent connector listing of the app folder was unavailable, so backup bytes were not independently checked live (exact-byte backup and revision check remain covered by synthetic tests). Updated connection wording and hide the redundant Connect button while authorized; expired sessions expose it again. **33 Node, 11 Python synthetic tests pass.** Actual iPhone/Safari, cross-device conflict and Mac real schema validation pending. Existing-journal access requires a separately scoped decision; do not move or copy production data automatically.

### 2026-12-26 — live journal setup

Owner requested a live continuation test. Prepared a separate owner-only development Dropbox app outside Git, with individual metadata and content read/write scopes and the exact HTTPS callback. No broad access granted yet; owner must approve Dropbox consent. Implemented optional namespace-qualified folder input (`ns:123456//Private/Journal`, fictional example) using the Dropbox API path-root header consistently across reads, backups and writes, and optional public client-ID-only setup fragment. No private account path, identifier, draft or OAuth secret committed. **35 Node tests pass**, plus 11 previously verified Python tests. Workspace namespace CORS and real journal access remain to be tested. No production journal was changed.


### 2026-12-28 — human authorship and optional AI assistance

Live pilot troubleshooting identified missing human author as the pre-save validation failure; owner confirmed successful retry after filling author. The UI now highlights an empty author, shows save progress, and separates author from optional AI Assisted attribution and optional engine name. AI-assisted material is explicitly marked on the installment while the human remains the author; checked attribution survives recovery and affects installment identity. Unchecked entries retain the previous fingerprint and format. **40 synthetic Node tests passed** (35 existing tests retrieved locally and five added attribution tests); browser and live tests of the revised version pending. No private content, credentials or settings committed. Main unchanged.


### 2026-12-28 — visible location and editable entry header

Location detection previously kept coordinates in a separate hidden variable. The new control puts the detected coordinates into the editable location field and reports status there. It preserves a manually entered city, replaces previous generated GPS on repeat, and does not send coordinates to a geocoding service. New entries now show the actual Markdown heading and authorship table, editable with explicit regeneration from fields. The core verifies the selected date and human author in the edited header, rejects structural injection, and includes custom headers in recovery and retry identity. Existing drafts without header overrides remain compatible. **45 synthetic Node tests passed** (40 prior retrieved and five new header/location checks); JS syntax checks passed; live location permission and browser layout remain unverified. No private data or credentials committed.


### 2026-12-28 — provisional journal agent and author review queue

Owner agreed the annual Markdown journal is the integration point: agent asks for an outline, searches authorized relevant materials starting at the prior entry's beginning timestamp (older relevant sources allowed), formats and saves an explicitly directed provisional entry without certification, and author reviews/certifies in Journal Studio. Private journal-folder AGENTS instructions prepared separately; no private records/configuration in Git. Browser now lists explicit entry headings lacking final Cert: KMT, distinguishes provisional and AI-assisted entries, refreshes the live Dropbox journal, and opens a scoped full Markdown editor for unambiguous uncertified entries. Only an author-typed final certificate changes status; an actual saved certificate clears the provisional marker. Ambiguous boundaries or non-final certificate markers require full journal review. Scoped saves preserve neighboring material, use existing exact-byte backup, conditional revision and verification. **50 Node tests passed** (45 prior retrieved, five new review queue tests) and app syntax check passed. No live updated UI or provisional journal write tested yet. Main unchanged.

### 2026-12-30 — simplify manual editor and move message preparation outside Safari

Objective: keep the browser stable for writing and review. On a separate branch from the deployed browser pilot, remove the active Insert material and AI-assisted drafting/attribution UI (preserve legacy attributed records, optional core functions, provisional review and recovery compatibility), improve the Dropbox primary action placement, and add direct Heading 2 and Heading 3 controls. Ordinary H2 is now accepted in installments and not treated as an entry boundary; continuation respects legacy older authored sections and certification. Reader recognizes prior no-space subheadings. No new browser-based message screen. Owner prefers native iOS/iPadOS Share Sheet/Shortcuts review and clipboard paste to the existing Safari tab. Existing shortcut has an unconditional Get Clipboard action that may disregard share input: use Shortcut Input with clipboard fallback, native Ask for Input review and Copy to Clipboard instead of URL encoding/opening Safari. This shortcut procedure needs owner device testing; no iOS shortcut was installed. **65 synthetic Node tests passed**, including seven added heading/boundary tests; app syntax and HTML/JS ID consistency checks passed. Local Chromium binary unavailable; actual mobile rendering/reconnect and native Shortcut remain unverified. No private journal content, names, paths, account identifiers, credentials or live storage settings committed; journal itself was inspected read-only and never changed. Proposed changes require owner review before deployment to browser pilot; main unchanged.

### 2026-12-30 — saved journal reference beneath editor

Owner requested the prior journal be visible while editing. Added a shared, independently scrollable formatted read-only pane beneath the writing controls in new/continue, full-journal and scoped-review modes. The existing rendered annual journal is moved into the pane (no second rendering on open, no added Dropbox requests or new storage); on editor exit it returns to the normal reader, preserving Read/Markdown selection. Explicitly adopting a newer reviewed storage revision updates the pane. No journal data or draft edits are changed by the reference. **69 synthetic Node tests passed**, including four new reference lifecycle/markup tests; syntax and HTML/JS ID checks pass. Actual Safari/iPhone layout is not yet tested because the local browser executable is unavailable. Added to the existing simplification PR; not deployed pending owner authorization.

### 2026-12-30 — controls before the journal reference

Owner requested H2/H3 buttons directly below the edit box and no controls below the long read-only journal. Both writing modes now position heading controls immediately after their textarea and the reference as their final section. The conditional latest-revision review (with actions before its own bounded scroll area) and local-file download controls are above the reference as well. **70 synthetic Node tests passed**, including the new markup-order regression check; app syntax and static element IDs checked. No journal data or storage changes. Actual Safari/iPhone layout remains unverified. Included in pending simplification PR, not deployed.
