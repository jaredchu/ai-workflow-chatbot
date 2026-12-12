# Reproduce my Codex-led workflow

This is the development setup behind the [chatbot walkthrough](workflow-guide.md).
I start in Codex with Context Docs, bring in a named team through Agents
Collab, and use ProcLease for previews. When a decision needs evidence, I put
the check in the task prompt. The chatbot runs on the Cloudflare Worker described
in the [starter README](../README.md).

## Quickstart: try the mock storefront

With Git and Node.js 24, you can run Lantern Cove locally with the bundled
catalog and deterministic mock replies. This quickstart needs no Cloudflare
login, API keys, or AI coding CLIs.

```sh
git clone https://github.com/jaredchu/ai-workflow-chatbot.git
cd ai-workflow-chatbot
npx --yes wrangler@4.113.0 dev --local --ip 127.0.0.1 --port 8787
```

1. Open [the local storefront](http://127.0.0.1:8787/) and choose **Ask the guide**.
2. Ask **How much does standard shipping cost?** The reply should cite the
   shipping policy and show the sample $6.95 rate.
3. In the same chat, ask **What about Alaska?** The reply should cite the
   shipping policy again and explain that the standard rate applies to the
   contiguous United States.

Press `Ctrl+C` in the terminal when you are done. Continue below to reproduce
my full development setup, or see the [README](../README.md#run-it-locally) for
more demo scenarios.

<a id="1-install-and-sign-in-to-the-four-clis"></a>

## 1. Install and sign in to the coding CLIs

These are the versions I checked on macOS arm64 on December 12, 2026.
Use the vendor instructions for your platform and sign in with your own
subscriptions.

| CLI | Version checked | Role in my profile | Setup |
| --- | --- | --- | --- |
| `codex` | `0.177.1` | Leads the session and handles small changes | [Codex CLI](https://learn.chatgpt.com/docs/codex/cli) |
| `claude` | `2.1.346` | Runs Opus or Fable for implementation or review | [Claude Code setup](https://code.claude.com/docs/en/setup) |
| `freehand` | `0.1.5` | Runs GPT-6.3 Astra for writing or review | [FreeHand v0.1.5](https://github.com/microsoft/FreeHand/releases/tag/v0.1.5) |
| `agy` | `1.5.29` | Runs Gemini Neon or Carbon for review of a frozen packet | [Antigravity CLI setup](https://antigravity.google/docs/getting-started/?tab=cli) |
| `grok` (optional) | `1.0.106` | Provides the `grok` agent for explicit review assignments | [Grok Build version compatibility](https://docs.grok.com/build/whats-new#how-do-i-go-back-to-an-earlier-version) |

```sh
codex --version
claude --version
freehand --version
agy --version
grok --version  # If you use the grok agent.
```

Use `freehand login` to continue with ChatGPT. Check
`freehand models --provider openai-responses` for Astra and `agy models`
for Neon and Carbon. Check that your Claude sign-in has access to Opus and
Fable. For explicit Grok reviews, check `grok models` and use the vendor's
legacy-channel instructions if you need the documented `1.x` setup.
[FreeHand setup](https://github.com/microsoft/FreeHand/blob/v0.1.5/README.md#quick-start)

<a name="2-install-the-four-workflow-skills"></a>

## 2. Install the three workflow skills

### Context Docs

I use Context Docs `0.2.10` and its adoption helper `0.1.17` from the
`v0.2.10` release. Install `skills/context-docs` and
`skills/adopt-context-docs` together in `~/.agents/skills/` using the pinned
guide. In this chatbot repo, `AGENTS.md` already points Codex to
[`docs/project-context.md`](project-context.md). I read it at the start and
update it after a decision, handoff, or verified release. Use the adoption
helper when setting up those conventions in a new repo.
[Context Docs installation for Codex](https://github.com/jaredchu/context-docs/blob/v0.2.10/docs/getting-started.md#install-in-codex)

### Agents Collab and my profile

I use the Agents Collab skill `v0.2.0-preview.13` with the separate `0.1.10`
record backend. The skill installer needs Node.js 22.20+ and Git. The
profile validator and backend installer need Python 3.9+.

```sh
npx skills add jaredchu/agents-collab@v0.2.0-preview.13 --skill agents-collab --global --agent codex
```

Download the macOS arm64 backend archive from the pinned release, verify
its digest against the downloaded `SHA256SUMS`, and enable the backend.
Run these commands in the directory containing both files. The installer
creates the separate `backend.json` for your machine. Use physical paths for
the archive and any custom install locations. If the download directory is
symlinked, `cd -P` into it first. FreeHand, Antigravity, and Grok review use
the enabled backend.
[Downloads and checksums](https://github.com/jaredchu/agents-collab/blob/v0.2.0-preview.13/docs/releases/v0.2.0-preview.13.md#downloads) ·
[Backend installation](https://github.com/jaredchu/agents-collab/blob/v0.2.0-preview.13/docs/cli.md#optional-backend-installation)

```sh
collab_archive=agents-collab-0.1.10-darwin-arm64.tar.gz
collab_sha256=$(awk -v file="$collab_archive" '{ sub(/^\*/, "", $2); if ($2 == file) print $1 }' SHA256SUMS)
python3 "$HOME/.agents/skills/agents-collab/scripts/install_backend.py" \
  --archive "$collab_archive" --sha256 "$collab_sha256" --enable
```

From the chatbot repo root, validate the [December 12 profile](../examples/agents-collab.profile.2026-12-12.json).
The snapshot records the routing settings I shared. `records_root` is `~/Stash`.
Use a private directory outside the checkout if that location is unsuitable.

```sh
skill="$HOME/.agents/skills/agents-collab"
python3 "$skill/scripts/validate_profile.py" examples/agents-collab.profile.2026-12-12.json
python3 -B "$skill/scripts/backend.py" --profile examples/agents-collab.profile.2026-12-12.json status
"$HOME/.local/bin/agents-collab" backend capabilities --json
```

Expect valid profile structure and `mode: cli`. The backend needs to advertise
`freehand-cli`, `claude-cli`, `antigravity-cli`, and `grok-build-cli`, plus
`writer_recipes` and `freehand_writer`. FreeHand writing and review are
experimental. Use the documented isolation procedure for fresh FreeHand
sessions. Profile validation checks structure. Each assignment still checks
access, model support, and reasoning controls. The backend stores records and
seals packets. Codex launches the agents and owns the result.
[FreeHand review setup](https://github.com/jaredchu/agents-collab/blob/v0.2.0-preview.13/docs/guide.md#add-an-experimental-freehand-reviewer) ·
[FreeHand writer setup](https://github.com/jaredchu/agents-collab/blob/v0.2.0-preview.13/docs/guide.md#add-an-experimental-freehand-writer)

Agents Collab reads `~/.config/agents-collab/profile.json` by default. To make
this snapshot your default on a fresh setup, copy it there with mode `0600`.
To try it for one task, specify `examples/agents-collab.profile.2026-12-12.json`
from the repo root. Relative paths work from the current working directory.

### ProcLease

I use ProcLease `0.1.12` to give local previews an expiry. Install the CLI
and its Codex skill using the pinned instructions, then check
`proclease --version`. The storefront preview also needs Wrangler `4.113.0`,
as shown in the [starter README](../README.md#run-it-locally).
[ProcLease 0.1.12 installation](https://github.com/jaredchu/proclease/blob/v0.1.12/README.md#install) ·
[Install the Codex skill](https://github.com/jaredchu/proclease/blob/v0.1.12/README.md#install-the-skill)

From the chatbot repo root, use an unused loopback port and a key for this
preview. Run the tests, open the local storefront, and check the behavior
you changed. The default Worker preview uses the mock provider and bundled
catalog.

```sh
node --test &&
  proclease run --owner codex --task chatbot-preview --key chatbot-preview-1 --ttl 15m \
    --url http://127.0.0.1:4180 --wait-for-port 4180 --wait-timeout 30s \
    -- wrangler dev --ip 127.0.0.1 --port 4180 --show-interactive-dev-session=false &&
  curl -fsS http://127.0.0.1:4180/api/info
```

Keep the returned job ID. When verification is done, stop that job with
`proclease stop JOB_ID`, check its state with `proclease list --all --json`,
and confirm the URL no longer responds. Use a new key for a deliberately new
preview.

## 3. Use the named recipes from Codex

Run `codex` from the project root. I usually ask for the work or name a recipe
such as `R1-Team`. The profile supplies the model IDs, reasoning preferences,
and candidate order. The lead keeps the current model and effort. Delegates use
`auto` unless the prompt requests a supported effort. If Codex does not pick up
the recipe, invoke `$agents-collab` explicitly for that task.

I call `E-Team` **Editorials**. It is my preferred recipe for natural,
in-depth writing. I call the `R*-Team` recipes **Reviewers**. Each review
recipe selects the reviewers listed for that team in the profile.

| What I ask for | How the profile routes it |
| --- | --- |
| A small change | The current Codex lead handles it |
| Substantial implementation | Opus through Claude Code by default |
| `E-Team` for editorial writing | Fable first, with Astra next in the recipe |
| `C-Team` to write | Astra first, with Opus next in the recipe |
| `R1-Team` to review | Astra through FreeHand and Neon through Antigravity |
| `R4-Team` to review | Astra through FreeHand and Carbon through Antigravity |
| `R5-Team` to review | Opus through Claude Code and Carbon through Antigravity |

A writer recipe selects one writer. If the first choice is unavailable before
launch, the recipe can advance. After launch, continuation requires a supported
recorded handoff. For the default single review, the profile tries Astra, Neon,
Carbon, Fable, then Opus, preferring a different model from the writer.

Ask for one named review when you want a specific pair. Codex freezes the
source after the writer finishes and gives the selected reviewers the same
snapshot. To check the setup, use a small docs change on a branch you own
and ask for a read-only review. Choose `R4-Team` to exercise FreeHand and
Carbon together, or `R5-Team` for Claude Code and Carbon.

## 4. Prompts I use to steer the work

<a name="probestep"></a>

When a decision depends on evidence, add this instruction to the task.

> Run the smallest authorized check on the actual path that could change your
> next action. Then act on the result.

The [historical ProbeStep walkthrough](workflow-guide.md#2-check-the-conversation-assumption-with-probestep)
compares the same follow-up with and without the earlier export exchange. That
check established when the answer needed conversation history. The ProbeStep
skill was retired in December 2026. The [notebook](https://probestep.com/#notebook),
[checkpoint revision used in the walkthrough](https://github.com/jaredchu/probestep/blob/1fe29cb1b1b0277e3efc8b8e17d7053bac1547e3/skills/probestep/SKILL.md),
and [tagged preview setup](https://github.com/jaredchu/probestep/blob/v0.1.0-preview.2/README.md)
preserve the original experiment.

I usually give Codex a short request and name the team when I want a specific
review. These examples assume my default profile is already set up. I send
each request as a separate turn and adapt it to the current result.

**Start from project context.**

```text
Read the project context and pick up the chatbot follow-up work. Use the recorded acceptance criteria and tell me what is still unverified.
```

**Check the assumption that could change the fix.**

```text
Before changing the chatbot, compare the same follow-up with and without the earlier turns. Tell me what the result says about where conversation state should live.
```

**Have Editorials write.**

```text
Have E-Team write a natural, in-depth walkthrough of this feature. Explain why each step matters and ground it in what we actually tested.
```

**Start a review.**

```text
Let R1-Team review the ai-workflow-chatbot changes. Report findings and missing regression coverage without editing files.
```

**Fix the findings.**

```text
Fix the remaining review findings, add regression tests for the missed variants, and rerun the full suite.
```

**Authorize one follow-up when needed.**

```text
Have R1-Team do one more round on the latest fixes and their regression tests.
```

**Stop the review loop and set the release bar.**

```text
Define the supported scenarios, acceptable outcomes, and release blockers for ai-workflow-chatbot. Keep the hard checks, relax brittle wording assertions, and rerun the full suite without another R1-Team round.
```

**Verify a temporary preview.**

```text
Start a local preview for 15 minutes, check the shipping follow-up and cart confirmation, then stop the preview and verify it is closed.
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

### Lantern Cove cart replay

I combined the review, fix, and follow-up prompts above to verify the cart
in a real browser. The ticket specified an empty cart before
confirmation, two kits after reload, and a read-only saved offer. For a
routine change, the existing task and checks may be enough. Independent
tickets can run in parallel.

R1-Team, the independent review pair in my profile, found that cancellation
could leave Chrome running and that a transient navigation error could stop
the replay. Against the local mock, I sent a signal to the Node runner alone
and injected a DevTools context error during reload. After fixing both
issues, I reran those checks, the full browser replay, and all 248 Node tests.
[Local replay instructions](../README.md#run-it-locally)

I authorized one follow-up within the review limit on pushed commit
`eee9904` and kept the review result outside the PR branch. After I separately
authorized the merge, Codex used `gh pr merge --match-head-commit` with the
reviewed SHA, so GitHub would reject the merge if the head had moved.
[Merged PR #1](https://github.com/jaredchu/ai-workflow-chatbot/pull/1)

The [historical four-skill walkthrough](workflow-guide.md#the-four-skill-walkthrough)
shows how I recorded the task in Context Docs, tested an assumption with ProbeStep,
routed the work with Agents Collab, and verified the result in a ProcLease
preview. The [storefront release contract](support-harness.md#storefront-release-contract)
defines the shipping checks, and the [December 6 release](https://github.com/jaredchu/ai-workflow-chatbot/releases/tag/storefront-2026-12-06)
shows what I recorded after production verification.
