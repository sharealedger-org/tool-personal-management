# Sharealedger Personal Management Tools

Open-source tools for individuals to maintain and understand their own records, independent of AI engines, storage services, and application hosts. Daybook Studio (formerly Journal Studio) is the first tool. Keep additional related tools in this repository where they can share infrastructure rather than creating a repository for each application.

## Current tool

- [Daybook Studio](tools/journal-studio/README.md) — browser-only pilot with sample, local Markdown file and optional Dropbox storage modes; no server required. Live Dropbox integration is not yet verified.

## Specifications and governance

- [Personal journal portability design (review proposal)](https://github.com/sharealedger-org/spec-conceptual-model/pull/1)
- [Sharealedger Shared Storage](https://github.com/sharealedger-org/spec-conceptual-model/tree/main/projects/shared-storage)
- [Community repository and registry](https://github.com/sharealedger-org/community)

The conceptual-model repository owns specifications and conceptual contracts. This repository owns executable tools, adapter implementations, conformance tests, and implementation-specific documentation. Do not duplicate normative specifications here.

## Getting started

Node.js 20 or later, no external dependencies for tests:

```sh
node --test tools/journal-studio/test/*.mjs
```

Read [AGENTS.md](AGENTS.md) and [STATUS.md](STATUS.md) before contributing. Private records, captures, credentials, and production configuration stay outside this public repository. Code is licensed under [Apache 2.0](LICENSE).
