# Journal Studio — portable reference extraction
Working browser-only pilot for Sharealedger review. Not a production release.

## Run
Node.js 20+; no external dependencies.
```sh
node --test test/*.mjs
```

## Modules
- src/core.mjs — Markdown annual journal validation, preview and continuation; revision check, backup, conditional write, verification. Host must inject authenticated author, authorized year and matching revision; never trust a client-supplied author in production.
- src/compose.mjs — source insertion and capture markers.
- src/memory-store.mjs — fictional in-memory storage port; never durable.
- src/draft.mjs — optional injected AI adapter returning review-required wording. No save or storage access. Source claims remain unverified until reviewed.
- test/ — fictional regression and portability cases.

The application-specific Markdown convention is a starting point, not a normative shared ledger standard. It currently supports English month/weekday headings, current-entry changes only, and explicit continuation stamps. This extraction is independent of ChatGPT Sites, Dropbox, and a particular AI model. The browser pilot adds a web UI, local file exchange, and an optional Dropbox adapter; live browser integration has been verified on a disposable Dropbox app-folder journal. No capture inbox service or Mac access is included. Durable local and remote bindings must supply actual conditional writes and backup semantics; retries and annual certification need further design. No private data or runtime configuration included.

## Repository placement
Specification review: Sharealedger spec-conceptual-model, branch journal-studio-generalization, projects/shared-storage/personal-journal-portability.md. Existing conceptual repo is not the distribution home for app code. Avoid a new repo per app; decide a coherent shared tools repository when appropriate. Sharealedger's code license is Apache 2.0.

## Browser-only pilot
Serve this directory with a static HTTP server (for example, `python -m http.server 8000`) and open `/web/`. The browser UI needs no backend, build pipeline, AI account, or dependencies. Sample mode is fictional and ephemeral. File mode opens UTF-8 Markdown, creates an in-memory exact backup, and offers separate downloads; it cannot silently replace the original file. Keep both downloads. The reader supports basic Markdown; links are shown as text and remote images/HTML are not loaded.

Dropbox is an optional direct browser storage adapter, using OAuth authorization code with PKCE and short-lived in-memory access tokens. Register a Dropbox app, preferably with App Folder access for new journals, and the exact displayed HTTPS redirect URL. The developer may configure the public client ID (not a secret). An existing journal outside an App Folder requires a separately authorized Full Dropbox app or manual file mode. The app requests file read/write and metadata read scopes; it only constructs annual journal and backup paths within the chosen folder. Dropbox imposes the real authorization boundary. Create an annual journal file beforehand, e.g. `# Journal 2026` in Journal-2026.md. Reconnect after token expiry or tab closure. There is no server-side credential storage, analytics or external rendering service. Live browser authorization, add-only creation, backup upload, conditional save, read-back and close/reopen succeeded on a fictional test journal in a separate app folder. Local automated tests use a fake provider only. Real iPhone/Safari and existing-journal access are not yet verified.

To host on GitHub Pages, serve the repository root and link to `tools/journal-studio/web/`. Keep private data and secrets outside this repository. This pilot does not yet implement a synchronized capture inbox, automated Mac journal amendments, automatic AI generation, automatic city lookup, or annual certification.

## Recovery, capture and optional AI handoff
Browser saves carry a random installment ID and digest in an invisible Markdown comment. If the response is interrupted after the provider writes, retrying identical data finds the original ID and avoids a second append. Reusing an ID with changed wording fails closed. A stale revision requires explicit review of the latest journal before applying the draft, not an automatic merge. Review after a failed save either detects the completed installment or enables a deliberate rebase. The local-file mode cannot detect edits to the user's original file outside the browser and only exports a separate updated copy.

An interrupted connection keeps the draft in tab memory. Download an explicit recovery JSON to preserve it across tab closure or reauthorization, then reopen the same journal and select Recover draft. The recovery contains private draft wording and original revision/digest, but no access token or complete journal. Keep it in private Files or Dropbox storage; do not upload it to Git. No automatic plaintext journal or draft persistence in Web Storage: project sites on the same github.io hostname share an origin. The limited browser session storage used for PKCE contains only temporary OAuth handshake values. Review origin isolation and code changes before production authorization.

The capture page at `web/capture/` accepts a URL fragment `#text=` followed by percent-encoded shared text, or a manually pasted selection. The fragment is cleared after loading; never use a query parameter for personal text. A browser or OS may retain navigation history, so this is not strong secrecy against the device owner or installed extensions. Download a portable JSON capture to your private folder, then import it under Insert material while composing. Captures retain original text, optional sender, original time, context, capture timestamp and random source ID; source markers survive insertion. The browser cannot infer authors or times that Messages did not include, and does not yet provide automatic Dropbox inbox browsing or Mac enrichment.

AI-assisted drafting is an optional manual, provider-neutral handoff: copy instructions, submit them in an AI tool of your choice, review and paste the result, identify the engine and insert into the editor. This does not automatically access or send the journal. No hosted model or backend is required.

## Optional local Mac message attribution
The [Mac pilot](mac/README.md) uses the selected conversation and stable capture marker to propose exact message author labels from a locally available Messages database. No screenshots, network, or source writes. It can generate a review-only proposal tied to the exact annual file hash; never auto-applies it. Capture metadata is kept outside the marked wording to make subsequent matching possible. It can optionally omit verified attachment-only rows, reports omissions, and otherwise refuses ambiguous matches. Real Mac validation remains pending. Test with `python3 -m unittest discover -s mac -v`.
 
When reconnecting, the nonsecret public Dropbox client identifier is remembered for the current browser tab, not permanently across devices. The access token remains in memory; a reload or expiry still requires authorization. No personal paths or names are stored by this change.

### First real iPhone pilot (2026-12-26)
The journal owner successfully appended a continuation to the existing annual journal from an iPhone. Independent Dropbox metadata showed the new file size and a matching prior-size backup. Scripture retrieval and handing off AI research exposed workflow gaps: a separate-tab/application jump may cause Safari to reload and lose its in-memory Dropbox access token. The owner elected to keep both the token and drafts out of Web Storage. The composer now resolves scripture references to official Gospel Library pages, links to Church source search for topics and conference talks, accepts copied wording, and returns visibly to the writing point. It does not retrieve scripture text automatically. Before leaving, download the optional private recovery file, which now includes unsaved source and AI notes as well as the main draft. Return to the original Safari tab, not a new Journal Studio link; if reloaded, reconnect, reopen the same journal, and recover the file. No new credentials, journal text, or personal paths are stored in the public repo.

### Annual journal editing
Edit journal opens the whole annual Markdown file, with an entry-heading jump selector and text search. Save uses the same original-byte backup, conditional revision update, and read-back verification as adding an entry. Equal content causes no write; concurrent changes fail closed rather than merging. No timestamps or installment markers are added to full-file edits. An edited copy can be downloaded explicitly into private Files for manual recovery. Uniform line endings are preserved; a mixed-line-ending file requires manual review of the downloaded copy. Existing certification markers prompt for review before committing changes; this editor does not recertify. No credentials or journal contents are saved in Web Storage.

### Optional device setup preferences
The user can choose Remember setup on this device to retain the author, annual year, Dropbox folder and public client ID in local storage. Other projects sharing the same GitHub Pages origin may read these nonsecret but potentially personal values; uncheck to remove them. No token or journal text is stored. A successful Dropbox OAuth callback with matching remembered setup and a named author opens the selected annual journal automatically; if opening fails, the existing connection remains available for manual selection. LastPass may manage Dropbox login independently. Preferences are per browser/device and are not synchronized by Journal Studio.

### Human authorship and AI assistance
The Author field always names the human journal author. Check AI Assisted for an installment that received AI help; optionally identify the engine. Inserting a reviewed AI draft checks AI Assisted and records the selected engine. This adds a visible attribution to that installment, not a second author, and is preserved by recovery files. Unchecked entries have no AI attribution. A missing author is highlighted before saving.

### Location and editable entry header
Use current location requests browser geolocation permission and inserts the coordinates into the editable Location field. Replace them with a city or other place if desired; no external reverse geocoding is used. The full generated Markdown heading and authorship table are visible and editable for a new entry. Field changes refresh an unmodified header; if edited manually, the text is preserved and a regenerate button is available. The entry date and human author must still match the selected fields, and the established heading/table structure must be maintained. Custom header text survives recovery and is included in retry identity. Continuations retain their editable time/location stamp.
