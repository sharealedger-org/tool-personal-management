# Journal Studio — portable reference extraction
Pre-release reference extraction for Sharealedger review. Not a deployed application or a production release.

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

The application-specific Markdown convention is a starting point, not a normative shared ledger standard. It currently supports English month/weekday headings, current-entry changes only, and explicit continuation stamps. This extraction is independent of ChatGPT Sites, Dropbox, and a particular AI model. It is not a full standalone app: no web UI, durable storage, account authentication, capture inbox service, Mac access, or live provider integration. Durable local and remote bindings must supply actual conditional writes and backup semantics; retries and annual certification need further design. No private data or runtime configuration included.

## Specification and license

See the [design proposal](https://github.com/sharealedger-org/spec-conceptual-model/pull/1) in Sharealedger's conceptual-model repository. This module is licensed under [Apache 2.0](../../LICENSE).
