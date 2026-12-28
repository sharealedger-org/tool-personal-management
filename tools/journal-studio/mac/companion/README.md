# Journal Studio Mac Messages companion — session pilot

This is a local, read-only source adapter, not a browser server or automatic monitoring tool. Start once in an owner-authorized Terminal on a Mac. The companion waits for a narrowly scoped request and requires the human to approve the contact and date window before any source retrieval. This first pilot accepts outgoing direct conversation records only, with an explicit range of at most 48 hours and up to 100 records. It does not read group conversations, grant permissions, access arbitrary files, modify Messages or the annual journal, or send anything over the network.

## Local setup

Copy these three source files into an owner-private local directory (mode 700) and build the decoder from the same directory:

    xcrun clang -fobjc-arc -framework Foundation decode.m -o decode
    ./decode --test
    python3 bridge.py

If Terminal lacks OS permission to read Messages, the owner must decide whether to enable Full Disk Access. This is broad OS permission; the companion scopes its own reads, and permission may be revoked. Leave Terminal open during the journal session. Stop with Ctrl-C; the process closes after 15 idle minutes.

A participating local agent writes an owner-private regular file named request.json in that directory, atomically, with the following fictional example:

    {"id":"00000000000000000000000000000000","name":"Example Contact","start":"2099-12-27T17:00:00-05:00","end":"2099-12-28T00:00:00-05:00","direction":"outgoing"}

Use a unique 32-character lowercase hexadecimal ID. On approval the companion resolves a direct contact; if the name is unavailable, the owner supplies an exact phone or iMessage email locally. This association is retained in process memory for the session only, not in the repository. Output is reply-<id>.json with mode 600. The requesting agent may review the selected records and offer candidates; no journal insertion is automatic. Never put requests, replies, contact identifiers, real messages, configuration, or compiled local artifacts in the public repo. Delete private outputs after review according to the owner's retention choice. No live browser handoff is implemented.

Apple rich text: the local Foundation decoder successfully round-tripped fictional typedstream and secure keyed attributed strings. The owner-approved pilot retrieved and exactly decoded five outgoing records from one direct conversation, then prepared one selected source for import. The session companion's envelope validation and private request/reply checks passed locally; the live companion loop is not yet tested. Only the user's own outgoing attributed bodies are decoded; unsupported archives fail closed, with no guessed wording. No private records are included.

The separate find_messages.py CLI is also usable for a bounded one-off query. The companion combines retrieval and decoding without asking the owner to run separate commands each time. Browser candidate selection and a durable launch mechanism remain future work.
