# Reproduce my Codex-led workflow

This is the development setup behind the [chatbot walkthrough](workflow-guide.md).
Start in Codex, use a named Agents Collab recipe when you want another agent,
and give each turn an outcome to check. The chatbot runs on the Cloudflare
Worker described in the [starter README](../README.md).

## 1. Install and sign in to the four CLIs

These are the versions I checked on macOS arm64 on December 6, 2026.
Use the vendor instructions for your platform and sign in with your own
subscriptions.

| CLI | Version checked | Role in my profile | Setup |
| --- | --- | --- | --- |
| `codex` | `0.173.0-alpha.4.1` | Leads the session, handles small changes, and runs Astra as a native subagent | [Codex CLI](https://learn.chatgpt.com/docs/codex/cli) |
| `claude` | `2.1.337` | Runs Opus or Fable for implementation or review | [Claude Code setup](https://code.claude.com/docs/en/setup) |
| `agy` | `1.5.25` | Runs Gemini Neon for review of a frozen packet | [Antigravity CLI setup](https://antigravity.google/docs/getting-started/?tab=cli) |
| `grok` | `1.0.97` | Runs Grok 4.7 for review of a frozen packet | [Grok Build version compatibility](https://docs.grok.com/build/whats-new#how-do-i-go-back-to-an-earlier-version) |

```sh
codex --version
claude --version
agy --version
grok --version
```

If Grok reports `2.x`, use the vendor's legacy-channel instructions to
reproduce the `1.x` setup. Check
`agy models` and `grok models` for model availability. Also check that your
Claude sign-in has access to Opus and Fable and that your Codex session can
launch native subagents with the Astra model in the profile. If a model or its
reasoning control is unavailable, report it before using a different setup.
[Codex subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents)

## 2. Install Agents Collab and load my profile

I use the Agents Collab skill `v0.2.0-preview.8` with the separate `0.1.7`
record backend. The skill installer needs Node.js 22.20+ and Git. The
profile validator and backend installer need Python 3.9+.

```sh
npx skills add jaredchu/agents-collab@v0.2.0-preview.8 --skill agents-collab --global --agent codex
```

Download the macOS arm64 backend archive from the pinned release, verify
its digest against the downloaded `SHA256SUMS`, and enable the backend.
Run these commands in the directory containing both files. The installer
creates the separate `backend.json` for your machine. Use physical paths for
the archive and any custom install locations. If the download directory is
symlinked, `cd -P` into it first. Antigravity and Grok review use the enabled
backend.
[Downloads and checksums](https://github.com/jaredchu/agents-collab/blob/v0.2.0-preview.8/docs/releases/v0.2.0-preview.8.md#downloads) ·
[Backend installation](https://github.com/jaredchu/agents-collab/blob/v0.2.0-preview.8/docs/cli.md#optional-backend-installation)

```sh
collab_archive=agents-collab-0.1.7-darwin-arm64.tar.gz
collab_sha256=$(awk -v file="$collab_archive" '{ sub(/^\*/, "", $2); if ($2 == file) print $1 }' SHA256SUMS)
python3 "$HOME/.agents/skills/agents-collab/scripts/install_backend.py" \
  --archive "$collab_archive" --sha256 "$collab_sha256" --enable
```

From the chatbot repo root, validate the [December 6 profile](../examples/agents-collab.profile.2026-12-06.json).
It is the exact routing profile I shared. `records_root` is `~/Stash`.
Use a private directory outside the checkout if that location is unsuitable.

```sh
skill="$HOME/.agents/skills/agents-collab"
python3 "$skill/scripts/validate_profile.py" examples/agents-collab.profile.2026-12-06.json
python3 -B "$skill/scripts/backend.py" --profile examples/agents-collab.profile.2026-12-06.json status
"$HOME/.local/bin/agents-collab" backend capabilities --json
```

Expect valid profile structure and `mode: cli`. The backend needs to advertise
`codex-native`, `claude-cli`, `antigravity-cli`, and `grok-build-cli`. Profile
validation checks structure. Each assignment still checks access, model support,
and reasoning controls. The backend stores records and seals packets. Codex
launches the agents and owns the result.

To use the profile for this repo, give Codex the absolute path to the JSON in
your first prompt. To make it your default on a fresh setup, copy it to
`~/.config/agents-collab/profile.json` with mode `0600`. If you already have
a default profile, keep it and use the explicit path when trying this one.

## 3. Use the named recipes from Codex

Run `codex` from the project root and use `$agents-collab` in the prompt.
The published JSON contains the exact model IDs, reasoning preferences,
and candidate order. The lead keeps the current model and effort. Delegates
use `auto` unless the prompt requests a supported effort.

| What I ask for | How the profile routes it |
| --- | --- |
| A small change | The current Codex lead handles it |
| Substantial implementation | Opus through Claude Code by default |
| `E-Team` to write | Fable first, then Astra as the configured fallback. One writer takes the assignment |
| `R1-Team` to review | Astra in Codex and Neon through `agy`. This pair reviewed the storefront fixes |
| `R4-Team` to review | Opus through Claude Code and Grok through `grok` |

Ask for one named review when you want a specific pair. Codex freezes the
source after the writer finishes and gives the selected reviewers the same
snapshot. To check the setup, use a small docs change on a branch you own
and ask for a read-only review. Choose `R1-Team` to exercise agy or `R4-Team`
to exercise Claude and Grok.

## 4. Prompts I use to steer the work

These examples follow the wording and order I use in Codex. Send them as
separate turns and adapt the scope to the task. In the first turn, replace
`/absolute/path/to/profile.json` with the profile you validated.

**Start a review.**

```text
Use $agents-collab with /absolute/path/to/profile.json. Have R1-Team review the ai-workflow-chatbot changes. Give Astra and Neon the same frozen diff. Report findings and missing regression coverage without editing files.
```

**Fix the findings.**

```text
Fix the remaining issues Astra and Neon found, add regression tests for the missed variants, and rerun the full suite.
```

**Authorize one follow-up when needed.**

```text
I authorize one more R1-Team round. Have Astra and Neon review the latest fixes and their regression tests.
```

**Stop the review loop and set the release bar.**

```text
Define the supported scenarios, acceptable outcomes, and release blockers for ai-workflow-chatbot. Keep the hard checks, relax brittle wording assertions, and rerun the full suite without another R1-Team round.
```

**Check the live behavior.**

```text
Run one bounded live-provider evaluation against the release contract. Use a small held-out set of paraphrases and report any release blockers. No more R1-Team rounds.
```

**Close the rollout.**

```text
Deploy the verified checkout, confirm the active Worker version, and run a quick smoke test against the release contract. Record the results in the project context.
```

**Publish the verified release.**

```text
Commit and push the deployed fixes and regression tests. Tag the deployed commit and publish a GitHub release with the active Worker version and smoke test results.
```

For a writer assignment, I name the team and the behavior to preserve. For
example, “Use $agents-collab and E-Team to implement the follow-up fix. Keep the
same turn ID on retry and add a regression covering one saved reply.” I ask
for review after the changes and test outputs are ready to freeze.

The [four-skill walkthrough](workflow-guide.md#the-four-skill-walkthrough)
shows how I record the task in Context Docs, test an assumption with ProbeStep,
route the work with Agents Collab, and verify the result in a ProcLease
preview. The [storefront release contract](support-harness.md#storefront-release-contract)
defines the shipping checks, and the [December 6 release](https://github.com/jaredchu/ai-workflow-chatbot/releases/tag/storefront-2026-12-06)
shows what I recorded after production verification.
