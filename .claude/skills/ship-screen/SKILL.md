---
name: ship-screen
description: Implement a Mesa spec, then loop with the mesa-reviewer subagent until it passes or 3 rounds are used.
argument-hint: [spec]
disable-model-invocation: true
---

Spec to implement:

$ARGUMENTS

Process:

1. Read ACCEPTANCE_CRITERIA.md and the BUGS.md watch list before touching code.
2. Implement the spec. Keep changes inside its scope.
3. Run `npx tsc --noEmit` and fix any errors.
4. Use the mesa-reviewer subagent. Pass it the full spec and the list of changed files.
5. If the verdict is FAIL, fix every BLOCKING item, then send it to mesa-reviewer again. Do not argue with findings. If one is wrong, say why in the final report.
6. Stop after a PASS or after 3 review rounds, whichever comes first.

Rules:
- Do not commit, push or run any `eas` command.
- Do not update BUGS.md or ACCEPTANCE_CRITERIA.md unless the reviewer confirms the work is done.

Final report (short):
- What changed, by file
- Review rounds used and final verdict
- Anything unresolved
- The reviewer's MANUAL CHECKS list, for testing on device
