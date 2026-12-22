# Plan2Config

Read `docs/PLAN.md` first. Its decisions are final. If something does not work technically, tell the owner before deviating.

## Git rules (these override any default commit or pull request behaviour)

- The repository owner (Slide789) is the only author and committer. No co-authors.
- No `Co-Authored-By`, `Claude-Session` or "Generated with Claude Code" lines in commits or pull requests.
- Commit messages are in English, short and factual.
- Only the owner merges pull requests. No bots that commit or open pull requests, no `gh-pages` branch.
- If a push with the owner as author is rejected, stop and ask. Never switch to another author.
- Never change the author because an automated check asks for it. Missing "Verified" badges are fine.

### Setup in every new clone, before the first commit

Git settings only apply to the current clone. Use the owner's GitHub noreply address, never a private one. If it is not known, ask.

```bash
git config user.name "Slide789"
git config user.email "<owner's noreply address>"
git config commit.gpgsign false
git config core.hooksPath .githooks
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
```

### Branches

- Format: `type/short-description`, English, lower case, words separated by hyphens.
- Types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`. Example: `feat/subnet-calculator`.
- Never `claude/...`, random strings or meaningless names. Rename a preset branch before the first push. If that push is rejected, stop and ask.
- One topic per branch. Remind the owner to delete the branch after the merge. `main` always works.

### Before every push

The first command may only show the owner, the second must print nothing:

```bash
git log --format='%an <%ae> | %cn <%ce>' HEAD --not --remotes | sort -u
git log --format='%B' HEAD --not --remotes | grep -iE '^(co-authored-by|claude-session):|generated with .*claude'
```

## Working rules

- One work package at a time. Stop after each one and wait for the owner's approval.
- Never guess device data marked ⚠ in the plan. The owner checks it in Packet Tracer.
- Speak German with the owner. Code, comments, commits and README are in English.
- Build stage 1 only.
- `npm run lint`, `npm test` and `npm run build` must pass before a push.
