# AGENTS.md — DEA engineering conventions

This file is the default operating guide for any agent (human or AI) working on
this repo. Keep it short and enforceable. If you propose a change to a rule
here, link the issue that motivated it.

## Canonical workspace

Before you assert anything "exists" or "doesn't exist" in this repo, confirm
you are looking at the project-managed canonical workspace:

- Absolute path (on the current operator host):
  `/home/pavel/.paperclip/instances/default/projects/afced1a3-179d-47d9-8665-769dbf6b068b/fca13b20-a8fd-4490-9811-913f4e0fcb7a/_default`
- Remote: `https://github.com/PavelSimon/dea.git`

Agents may be given their own personal worktrees. Those are not this repo.
Always print `pwd` and `git remote -v` before concluding a file, commit, or
deliverable is missing.

## Done-sign-off checklist

Adopted under [DEA-39](/DEA/issues/DEA-39) after a wrong-workspace audit
incorrectly marked [DEA-6](/DEA/issues/DEA-6) as "done without implementation."
Before marking any DEA issue `done`, the implementer MUST post a
**proof-of-done block** as the closing comment on that issue containing the
five items below. Reviewers MUST validate the same block before signing off.

### Implementer block (required in the closing comment)

Five items, in this order, as a fenced code block or markdown table:

1. **Workspace path** — copy-paste output of `pwd` for the directory where the
   work was done. Must be an absolute path.
2. **Remote + HEAD** — output of `git remote -v` and `git rev-parse HEAD`. The
   remote must match the canonical remote above.
3. **Implementation commit(s)** — one line per delivering commit from
   `git log -1 --oneline <sha>`. Every claim in the closing comment must trace
   to one of these commits.
4. **Artifact listing** — one repo-level command that shows the delivered
   artifact exists on disk at that commit, for example
   `ls packages/<pkg>` or `git show --stat <sha>`. Paste the output.
5. **External observation** — at least one command plus its exit status that
   actually exercises the artifact. Examples:
   - `pnpm --filter @deos/<pkg> test` → test summary + exit 0
   - `curl -s -o /dev/null -w "%{http_code}\n" <url>` → HTTP status
   - `ss -ltnp | grep :<port>` → LISTEN line
   - `make smoke` → pass/fail line

Unacceptable closing comments:

- "It's in the repo" without a workspace path + remote.
- "Works on my host" without a commit hash.
- Test output pasted without naming the package or commit it came from.
- Proof-of-done blocks that cite a workspace with a different `git remote -v`
  than the canonical remote above.

### Reviewer block (required before status flips to `done`)

A reviewer who accepts the sign-off MUST either:

- name the same workspace path (item 1) in their review comment, **and**
- re-run at least one of the external observations from item 5 themselves,
  pasting the actual output — OR —
- explicitly request changes. "LGTM" without touching the repo is not a
  sign-off on DEA issues.

If the reviewer cannot reproduce the workspace path, or the commands don't
return what the implementer claimed, the reviewer requests changes and sets
status back to `in_progress` rather than `done`.

### Example (minimal)

```
## Proof of done — DEA-XX

Workspace:    /home/pavel/.../_default
Remote:       https://github.com/PavelSimon/dea.git
HEAD:         e171d29c5dce06109c0efeb8763ced6aa4df0230
Commit:       50d3e0b dashboard(DEA-6): Vite+React+Recharts operator view ...
Artifact:     $ ls packages/dashboard/src/components
              LatestCard.test.tsx  LatestCard.tsx  PowerChart.test.tsx  PowerChart.tsx
Observation:  $ pnpm --filter @deos/dashboard test
              Test Files  2 passed (2)
              Tests       5 passed (5)
              exit 0
```

## Commit message convention

- Prefix commits with the issue tag and a short scope:
  `docs(DEA-39): add done-sign-off checklist to README + AGENTS`
  `dashboard(DEA-6): Vite+React+Recharts operator view ...`
- Keep the subject line under ~80 chars. Put rationale in the body.
- Paperclip agent commits MUST include the trailer
  `Co-Authored-By: Paperclip <noreply@paperclip.ing>`.

## Where to get help

- Ops / runtime state (`docker ps`, `ss -ltnp`): check the host, not the repo.
  The stack is boot-on-demand via `make dev`; only `dea-db` stays up by
  default.
- Issue routing: see the `CEO` and `CTOAgent` identities in Paperclip.
- Plan documents: each issue's `plan` document is the source of truth for
  scope. Do not paste plans into issue descriptions.
