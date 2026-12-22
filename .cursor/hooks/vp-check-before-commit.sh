#!/usr/bin/env bash
set -euo pipefail

# Cursor project hooks run from the repository root.
root="$(git rev-parse --show-toplevel)"
cd "$root"
status_before=$(git status --porcelain 2>/dev/null || true)

if ! bun fmt --no-script; then
  printf '%s\n' \
    '{"permission":"deny","user_message":"Commit blocked: bun fmt failed. Fix format errors before committing.","agent_message":"bun fmt failed. Resolve the reported issues, then retry the commit."}'
  exit 2
fi

if ! bun lint --fix --no-script; then
  printf '%s\n' \
    '{"permission":"deny","user_message":"Commit blocked: bun lint --fix failed. Fix lint errors before committing.","agent_message":"bun lint --fix failed. Resolve the reported issues, then retry the commit."}'
  exit 2
fi

if ! bun run check; then
  printf '%s\n' \
    '{"permission":"deny","user_message":"Commit blocked: bun check failed. Fix type errors before committing.","agent_message":"bun check failed. Resolve the reported issues, then retry the commit."}'
  exit 2
fi

status_after=$(git status --porcelain 2>/dev/null || true)
if [[ "$status_before" != "$status_after" ]]; then
  printf '%s\n' \
    '{"permission":"deny","user_message":"Commit blocked: bun fmt/lint --fix modified files. Re-stage the changes and commit again.","agent_message":"bun fmt/lint --fix auto-fixed files. Stage the updated files before committing again."}'
  exit 2
fi

printf '%s\n' '{"permission":"allow"}'
