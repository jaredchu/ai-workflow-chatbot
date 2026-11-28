# How I work with AI on a chatbot feature

This is the original four-skill walkthrough, kept as a historical guide. It
uses the fictional Workspace support chatbot in `server.mjs`, which still runs
as a local Node.js demo. The repository's main project is now the
[Cloudflare RAG boilerplate](../README.md). **The LiveChatAI integration on my
CV is a separate project.** This demo uses invented support data and defaults
to a deterministic mock.

I use AI for implementation and review. I keep responsibility for what the
code must guarantee, which checks can prove it, and whether to ship. My global
`~/.codex/AGENTS.md` contains one bullet about keeping scratch files, backups,
and private artifacts in the right places. Project conventions live with the
project. The task carries its own scope and acceptance criteria.

## Try the finished chatbot

Use Node.js 24. The demo has no package dependencies.

```sh
node --test
CHAT_PROVIDER=mock node server.mjs
```

Open `http://127.0.0.1:4180/`. Click **How do I export a project?** and then
send **What if it’s empty?** The mock deliberately fails the first contextual
follow-up. Click **Retry**. The answer should say the CSV contains column
headers and no data rows, with one copy of your follow-up in the transcript.
Start a **New chat** and ask the follow-up by itself. The mock should ask
which feature you mean.

The starter is tagged `demo-start` and the checked result `demo-finished`.
Use `git diff demo-start..demo-finished` to see the change.
[Walkthrough results](walkthrough-result.md)

## The four-skill walkthrough

### 1. Ground the task with Context Docs

Read [project context](project-context.md) at `demo-start`. I want the next
session to know the user-visible contract and how to check it. A follow-up
should use earlier turns. A recoverable failure should show a retry action.
A successful retry should add one answer to one visible user turn. A new
chat should have its own context.
[Context Docs](https://context-docs.com/)

### 2. Check the conversation assumption with ProbeStep

Compare the same follow-up with and without the earlier export exchange. I
use the mock's successful attempt for both calls so the simulated failure
doesn't obscure the history check. The bare follow-up asks for clarification.
With both earlier messages it answers the export question. This tells me
where conversation state belongs. The app will own the transcript and send
the relevant messages on each turn. [ProbeStep](https://probestep.com/) ·
[DeepSeek multi-turn guide](https://api-docs.deepseek.com/guides/multi_round_chat/)

### 3. Delegate implementation and review

I assign the writer the chat state, client behavior, and regression tests.
The user turn gets a stable ID. On retry, the app sends the same ID and text.
The server attaches the user and assistant pair to the conversation only
after a successful answer, and it returns the saved reply for repeats of a
completed turn. I give a fresh reviewer the frozen changes and ask them to
trace retries, duplicate sends, and new-chat isolation.

The [sanitized Agents Collab profile](../examples/agents-collab.profile.example.json)
keeps the lead on `inherit` and the delegates on `auto`. Replace the synthetic
model IDs with yours and choose a private records directory outside the repo.
Use Agents Collab v0.2.0-preview.1 or a compatible newer release. The cross-file
scope resolves to High for the implementation and review.
[Agents Collab reasoning rules](https://github.com/jaredchu/agents-collab/blob/v0.2.0-preview.1/skills/agents-collab/references/configuration.md#opt-in-automatic-effort)

### 4. Verify under a temporary preview

Use an unused port and run this from the repository root.

```sh
node --test &&
proclease run --owner codex --task chatbot-follow-up --ttl 15m \
  --url http://127.0.0.1:4180/ --wait-for-port 4180 --wait-timeout 30s \
  -- env CHAT_PROVIDER=mock PORT=4180 node server.mjs
```

Keep the job ID. Reachability is only the first check. Confirm the browser
shows the mock provider, reproduce the failed follow-up, and check that retry
leaves one copy of the question and one answer. Start a new chat and verify
the context is separate. Stop the job by its ID and check that it is stopped
and the loopback URL no longer responds.

```sh
JOB_ID='replace-with-job-id'
proclease stop "$JOB_ID"
proclease list --all --json
```

Record the decision, review outcome, browser behavior, cleanup, and next
action back in Context Docs. [ProcLease](https://proclease.com/)

## Reuse the Node demo

- Change the fictional support instructions and conversation rules in
  `src/chat.mjs`.
- Change the deterministic replies and optional provider setup in
  `src/providers.mjs`. The Cloudflare Worker reuses the same provider adapter.
- Adapt the chat UI in `public/`. The server and HTTP routes are in
  `server.mjs`.

The loopback server keeps conversations in memory. Restarting it clears them.
Mock mode runs without credentials. For an optional live run, copy
`.env.example` to `.env`. Set `CHAT_PROVIDER` to `openai` for a supported GPT
model or `deepseek` for a supported DeepSeek model. Set `CHAT_MODEL` to the
exact model ID accepted by that provider's Chat Completions endpoint. Export
the matching key (`OPENAI_API_KEY` or `DEEPSEEK_API_KEY`) into the server
process and start it with
`node --env-file=.env server.mjs`. Provider keys remain in the server
environment. A live run sends the conversation messages to the selected
provider. The walkthrough uses mock replies, and the adapter tests check
request formatting through stubbed HTTP responses.
[OpenAI Chat reference](https://developers.openai.com/api/reference/resources/chat) ·
[DeepSeek chatbot guide](https://api-docs.deepseek.com/guides/build_a_chatbot/)

[Back to the Cloudflare RAG boilerplate](../README.md)
