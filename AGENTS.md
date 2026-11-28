# Chatbot instructions

Read [the README](README.md) and [the project context](docs/project-context.md).
The main app is the Cloudflare Worker in `worker/` (`wrangler.jsonc`). The
original Node demo (`server.mjs`, `src/`, `public/`) is a historical demo.
Keep its behavior unchanged.

Use Node.js and Workers built-ins and fictional sample data, with no npm
dependencies. Keep the mock and the bundled catalog as the default, and run
`node --test`. Keep credentials, account IDs, local `.dev.vars` files, active profiles,
raw receipts, and transcripts outside Git. Domain-specific rules belong in
`worker/domain/`, not in the scope, retrieval, or provider code.

## Context maintenance

```text
Method: context-docs
Adopted: 2026-11-28
Entry point: docs/project-context.md
```

Use Context Docs to preserve confirmed decisions, relevant evidence, and the
next action. Check links and content after a meaningful update.
