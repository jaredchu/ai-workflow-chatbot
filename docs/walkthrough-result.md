# Walkthrough results

Run on 2026-11-28 with the fictional Workspace support chatbot. The Git tags
`demo-start` and `demo-finished` mark the baseline and verified result.

| Skill | What happened |
| --- | --- |
| Context Docs | The [project context](project-context.md) carried the acceptance criteria into the worktree and recorded the chosen request contract and next action. |
| ProbeStep | “What if it’s empty?” alone produced a clarification. The same question after the export question and reply produced the empty CSV answer. Each probe used the successful mock attempt, so the simulated rate limit could not affect the comparison. |
| Agents Collab | A Claude CLI writer implemented the change and a fresh Codex-native reviewer found that an in-flight retry could lose the user turn. After the fix, the follow-up confirmed the retry behavior and caught a separate draft-loss case when the user clicked the example. The owner authorized one additional round. The writer fixed the draft handling and the final review passed. |
| ProcLease | A local browser preview under a 15-minute lease showed the mock provider, the simulated rate limit and a successful retry with one copy of the follow-up. A new chat asked for clarification. A forced terminal error exercised draft preservation. The job was stopped and the loopback URL stopped responding. |

## Verification

- `node --test` passed ten tests. The route tests cover history, new-chat
  isolation, retry, duplicate sends and invalid input. Stubbed HTTP tests
  cover the mock default and the OpenAI and DeepSeek adapters. The walkthrough
  made no live provider calls.
- The first browser run reported Retry as visible because the check read the
  button's own attribute while its parent was hidden. Checking rendered
  visibility corrected the harness. The final browser run also checked the
  layout at a narrow viewport.
- A copied test line differed from the generated final review packet. The
  reviewer checked the canonical packet before giving the final verdict.

[Run the walkthrough](../README.md#the-four-skill-walkthrough)
