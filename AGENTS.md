# AGENTS.md

Entry point for any coding agent. `CLAUDE.md` is the single source; this file does not repeat it.

## Read in order

1. `CLAUDE.md`
2. `docs/rules.md`
3. `docs/memory.md`
4. For your task, in `docs/`: `prd.md`, `architecture.md`, `database.md`, `phases.md`, `design.md`

## Protocol

| Step | Action |
|---|---|
| Start | State the phase, requirement IDs and files you will touch |
| Check | Look up every table, column, endpoint and role name in the source. None from memory |
| Block | Open `[CONFIRM]` or `[Qn]` item in scope: ask before writing |
| Build | One vertical slice: migration → policy → service → API → mobile → tests |
| Verify | Run the checks; report real output, including failures and skips |
| Close | Update `docs/memory.md`; update other docs if behaviour changed |

## Parallel work

- One writer per set of files.
- Only one agent at a time adds migrations.
- Delegated agents get: goal, files in scope, files forbidden, definition of done.
- Verify a delegated result before reporting it.

## Forbidden without explicit owner approval

Destructive SQL, production access, deployment, history rewrite, push, publishing, sending messages.
