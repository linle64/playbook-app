#!/usr/bin/env bash
# Fails (exit 2) if any file git would commit contains something that looks
# like a real secret used by this project, or if a secret file is tracked.
# Prints only file:line and the pattern name, never the matched value.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

status=0
for f in .env.local supabase/cron.local.sql; do
  if git ls-files --error-unmatch "$f" >/dev/null 2>&1; then
    echo "TRACKED SECRET FILE: $f" >&2; status=2
  fi
  if [ -e "$f" ] && ! git check-ignore -q "$f"; then
    echo "NOT IGNORED: $f" >&2; status=2
  fi
done

# name|regex  (Supabase secret/service keys, JWT-shaped service_role keys,
# Gemini, Resend, Playbook agent tokens, PEM private keys)
patterns=(
  'supabase-secret|sb_secret_[A-Za-z0-9_-]{20,}'
  'jwt|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}'
  'google-api-key|AIza[0-9A-Za-z_-]{35}'
  'gemini-key|AQ\.[A-Za-z0-9_-]{40,}'
  'resend-key|re_[A-Za-z0-9]{20,}'
  'playbook-agent-token|pb_[A-Za-z0-9_-]{43}'
  'private-key|-----BEGIN [A-Z ]*PRIVATE KEY-----'
)

# Tracked + untracked-but-not-ignored files (what a `git add -A` would commit).
files=$(git ls-files -co --exclude-standard | grep -vE '^(node_modules/|package-lock\.json$|LICENSE$)' || true)
for entry in "${patterns[@]}"; do
  name=${entry%%|*}; rx=${entry#*|}
  # shellcheck disable=SC2086
  hits=$(printf '%s\n' $files | xargs -I{} grep -nIEo -- "$rx" "{}" 2>/dev/null | cut -d: -f1-2 || true)
  if [ -n "$hits" ]; then
    # Known public values are allowed: the Supabase anon key is a public JWT by design.
    while IFS= read -r loc; do
      file=${loc%%:*}
      case "$name:$file" in
        playbook-agent-token:tests/*|playbook-agent-token:src/lib/agent/tokens.ts) continue ;;
      esac
      echo "POSSIBLE SECRET ($name): $loc" >&2; status=2
    done <<< "$(printf '%s\n' $files | xargs -I{} grep -nIHEo -- "$rx" "{}" 2>/dev/null | cut -d: -f1-2)"
  fi
done

if [ "$status" -eq 0 ]; then echo "secret scan: clean"; fi
exit "$status"
