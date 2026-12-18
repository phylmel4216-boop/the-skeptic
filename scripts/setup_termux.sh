#!/data/data/com.termux/files/usr/bin/bash
# One-time Termux setup for working with The Skeptic repository.
set -e
echo "==> Updating packages"
pkg update -y && pkg upgrade -y
echo "==> Installing git, openssh, unzip"
pkg install -y git openssh unzip
termux-setup-storage || true
echo
read -rp "Git user.name  : " NAME
read -rp "Git user.email : " MAIL
git config --global user.name "$NAME"
git config --global user.email "$MAIL"
git config --global init.defaultBranch main
echo "==> Done. Next: bash scripts/push_to_github.sh"
