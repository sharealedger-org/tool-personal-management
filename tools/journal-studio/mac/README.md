# Daybook Studio — iMessage author enrichment pilot

## Purpose

Capture noteworthy conversations on the iPhone as you do now (select messages, Share → Copy, Back Tap, Save). Insert the captured exchange in a journal entry when it is useful. A stable invisible Markdown comment marks the original source block:

```markdown
<!-- journal-studio:capture AbcdEfghIjklMnopQRSTuv12 begin -->

> Can we meet next week?
> Yes.

<!-- journal-studio:capture AbcdEfghIjklMnopQRSTuv12 end -->
```

Later, on a Mac, match that exact selected wording to locally synced Messages and recover author labels from the underlying records. Keep the existing entry intact until a reviewed amendment is ready. Original individual timestamps are optional and off by default. The journal's raw Markdown remains readable without the inbox or this utility.

## What the prototype does

- Uses read-only SQLite mode and query-only protection; no network calls or upload, no changes to Messages, Dropbox, or journal files.
- Requires an exact chat GUID and a bounded date range. Does not export all conversations.
- Matches complete consecutive message wording after ignoring whitespace and inline attachment placeholders. Exact unique match required; ambiguous, partial, unknown, or intervening content fails closed.
- Labels outgoing messages with the supplied owner label, incoming messages using the recorded handle and optional explicit contact mapping. No invented sender names.
- Prints a reviewable attributed transcript or JSON. No automatic insertion, replacement, or certification.
- Reads the source block directly from a marked annual Markdown file, so the capture inbox does not need to be reachable.

## Mac validation (not yet performed)

1. Ensure Messages are synced to this Mac (Messages → Settings → iMessage). The local database only has locally available messages. No need to share or upload it.
2. Run with Python 3. If macOS denies access, the executable/Terminal may require Full Disk Access. Only grant it if you choose to use this pilot; this is broad device permission and the script itself limits its reads.
3. List recent chats: `python3 enrich.py --list-chats --days 7` (local result only).
4. List markers: `python3 enrich.py --list-markers /path/to/Journal-2026.md`.
5. Select the exact conversation GUID and marker. Example using fictional data:

```sh
python3 enrich.py --chat 'exact-chat-guid' --days 30 \
  --journal-file /path/to/Journal-2026.md \
  --marker AbcdEfghIjklMnopQRSTuv12 \
  --me Kip --label 'example@example.test=Example friend'
```

Or use `--clipboard` after copying the known exchange, or `--capture-file exchange.txt`. Add `--times` only if desired. Add `--json` to produce structured output.

## Known limitations and future work

This prototype is deliberately conservative. It reads the common Messages SQLite schema and the plain-text column. Modern macOS Messages may store wording only in attributedBody, or include attachment-only messages/reactions amid the selected text. Those currently cause a no-match rather than guessing or silently dropping intervening content. A robust production integration should use a vetted read-only exporter/parser, such as https://github.com/ReagentX/imessage-exporter, for modern rich-message decoding, contact lookup, and optional attachments; no third-party software is installed by this package. Apple's iMessage app extension API works with its own extension messages, not arbitrary past conversations. Screenshots are not the proposed long-term source.

The matching logic has been tested on fictional SQLite data; no real iMessage database was accessed and no Mac-specific permissions or production schema were tested. Do not use on a certified historical journal for automatic edits. Review each proposed attribution and apply through a backup + revision-checked journal edit workflow.

## Tests

`python3 -m unittest -v`

Includes exact collapsed-message matching, sender/owner labels, omission of timestamps, unknown sender handling, repeated ambiguous text refusal, marker extraction and malformed marker refusal, and SQLite read-only checks.

### Reviewable amendment proposal

Use the same command with `--proposal` to print a private JSON proposal containing the exact annual-file SHA-256, the selected source ID, original wording, attributed text, and proposed replacement quote. It is **not** applied automatically. Do not put the proposal in Git. Review it before any subsequent journal amendment. A later editor must verify the original file hash and unique marker, back up the exact original bytes, and conditionally save; this CLI intentionally does not perform those writes.

For an exchange that also held a photo, `--skip-attachments` permits omission of only an intervening row verified by the attachment join table to be attachment-only, with no undecoded rich text or reaction. Omissions are reported; unknown text, unattributed rich messages, repeated matches and gaps in ordinary messages remain refusals. Timestamps remain off by default. The newer browser capture keeps optional sender/context outside the marked original text; older captures with metadata inside the span may need manual review.
