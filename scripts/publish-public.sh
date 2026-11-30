#!/usr/bin/env bash
# Copies the committed tree of this (private) repo into the public snapshot
# repo linle64/playbook-app as one new commit. Only tracked files go out, so
# git-ignored private files (samples/, planning notes, docs/launch/, .claude/,
# .env.local, supabase/*.local.sql) never reach it, and no private history does.
#
#   bash scripts/publish-public.sh "What changed"
set -euo pipefail
PUBLIC_REPO="${PUBLIC_REPO:-linle64/playbook-app}"
MESSAGE="${1:-Sync from development repo}"
ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

if [ -n "$(git status --porcelain)" ]; then
  echo "Commit or stash your changes first: only committed files are published." >&2
  exit 1
fi
bash .kiro/hooks/scripts/check-secrets.sh

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
gh repo clone "$PUBLIC_REPO" "$WORK/public" -- -q
# Replace the public tree with this repo's HEAD tree (keeps the public repo's .git).
find "$WORK/public" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
git archive HEAD | tar -x -C "$WORK/public"

cd "$WORK/public"
# README: point the clone instructions at the public repo.
python3 - "$PUBLIC_REPO" <<'PY'
import sys
repo = sys.argv[1]; name = repo.split("/")[1]
p = "README.md"; s = open(p).read()
s = s.replace("git clone https://github.com/linle64/playbook.git\ncd playbook\n", f"git clone https://github.com/{repo}.git\ncd {name}\n")
open(p, "w").write(s)
PY
# Same guard, run against exactly what is about to be published.
bash .kiro/hooks/scripts/check-secrets.sh
for p in samples docs/launch .claude docs/KIROWEEN-HANDOFF.md .env.local supabase/cron.local.sql; do
  if [ -e "$p" ]; then echo "Refusing to publish: $p is present" >&2; exit 1; fi
done
ls Playbook-开发笔记-*.md >/dev/null 2>&1 && { echo "Refusing to publish: planning notes present" >&2; exit 1; }

git add -A
if git diff --cached --quiet; then
  echo "Public repo already up to date."
  exit 0
fi
git -c user.name="ZHOU MI" -c user.email="149594072+linle64@users.noreply.github.com" commit -qm "$MESSAGE"
git push -q origin main
echo "Published to https://github.com/$PUBLIC_REPO: $(git log --oneline -1)"
