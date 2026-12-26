# Agent and contributor instructions

- Read README.md and STATUS.md at session start; follow linked conceptual-model specifications.
- Treat a branch as a unit of work. Name the objective, run relevant tests, record evidence and update STATUS.md before handoff. Use a PR for substantive changes after the initial bootstrap.
- Keep specification changes in spec-conceptual-model; link related PRs. Distinguish test results, proposals, and implemented features.
- Preserve separation of the application core, optional AI engines, storage bindings, and host services. Manual writing must work without an AI account.
- Never put real personal journals, messages, photos, account identifiers, access tokens, refresh tokens, secrets, live deployment configuration or private backups in Git, including branches/issues/test logs. Use strictly fictional fixtures. Never use a production storage connection in automated tests.
- All writes must operate within owner-authorized resource scope; maintain exact original backups, concurrency checks, explicit human approval, and read-back verification. Do not treat AI output as owner certification or silently modify published history.
- Do not deploy, grant permissions, publish private data or merge proposed substantive work without appropriate authorization. Do not add dependencies casually; document purpose, license and security implications.
