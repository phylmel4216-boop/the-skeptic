#!/data/data/com.termux/files/usr/bin/bash
# Initialise git, commit everything and push to GitHub.
# Create the EMPTY repository first at https://github.com/new  (name: the-skeptic, no README).
# GitHub needs a Personal Access Token (classic, scope "repo"; add "workflow" to push .github/workflows):
#   https://github.com/settings/tokens
set -e
cd "$(dirname "$0")/.."

REPO_URL="https://github.com/phylmel4216-boop/the-skeptic.git"
GH_USER="phylmel4216-boop"

[ -d .git ] || git init -b main
git add -A
if git diff --cached --quiet; then
  echo "Nothing new to commit."
else
  git commit -m "${1:-Update The Skeptic}"
fi
git branch -M main
git remote get-url origin >/dev/null 2>&1 && git remote set-url origin "$REPO_URL" || git remote add origin "$REPO_URL"

if [ -z "$GITHUB_TOKEN" ]; then
  read -rsp "Paste your GitHub token (input hidden): " GITHUB_TOKEN; echo
fi
# The token is used for this push only and is NOT written to .git/config
git push -u "https://${GH_USER}:${GITHUB_TOKEN}@github.com/phylmel4216-boop/the-skeptic.git" main
unset GITHUB_TOKEN
echo "Pushed -> $REPO_URL"
echo "Open the Actions tab: the 'Build APK' workflow produces your installable APK."
