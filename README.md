# How I work with AI on a chatbot feature

This local chatbot is a fictional portfolio sample of how I use Context Docs,
ProbeStep, Agents Collab, and ProcLease. The LiveChatAI integration on my CV is
a separate project. This demo uses an invented support scenario and starts in
mock mode, so readers can run it without sending messages to a provider.

I keep global instructions small. My `~/.codex/AGENTS.md` contains one bullet
about where to put scratch files, backups, and private artifacts. Project rules
belong in the repository, and acceptance criteria belong to the task. I use AI
for implementation and review while keeping responsibility for the evidence
and decision to ship.

The walkthrough changes a single-turn chat into one that can answer a
follow-up and recover from a failed send. It uses a fictional project export
question to make the expected answer observable. See the
[project context](docs/project-context.md).
