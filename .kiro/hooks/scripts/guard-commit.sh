#!/usr/bin/env bash
# PreToolUse guard: before any shell command that commits or pushes, run the
# secret scan. Exit 2 blocks the command; anything else lets it through.
input=$(cat)
if printf '%s' "$input" | grep -qE 'git[^"]*\b(commit|push)\b'; then
  exec "$(git rev-parse --show-toplevel)/.kiro/hooks/scripts/check-secrets.sh"
fi
exit 0
