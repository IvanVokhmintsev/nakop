#!/usr/bin/env bash
# Один раз от владельца репозитория (не токен Cursor-агента).
# Usage: ./scripts/enable-agent-automation.sh
set -euo pipefail

REPO="${REPO:-IvanVokhmintsev/nakop}"

echo "→ Repo settings: auto-merge, squash-only, delete branch on merge"
gh api -X PATCH "repos/${REPO}" \
  -F allow_auto_merge=true \
  -F delete_branch_on_merge=true \
  -F allow_squash_merge=true \
  -F allow_merge_commit=false \
  -F allow_rebase_merge=false \
  --jq '{allow_auto_merge,delete_branch_on_merge,allow_squash_merge,allow_merge_commit,allow_rebase_merge}'

echo "→ Branch protection on main (required CI job: check)"
gh api -X PUT "repos/${REPO}/branches/main/protection" \
  -H "Accept: application/vnd.github+json" \
  --input - <<'EOF'
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["check"]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": null,
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_conversation_resolution": true
}
EOF

echo "✓ Готово. Агенты: ready PR на cursor/* + зелёный CI → Queue auto-merge."
echo "  См. docs/GITHUB_AUTO_MERGE.md"
