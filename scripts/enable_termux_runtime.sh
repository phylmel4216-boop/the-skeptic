#!/data/data/com.termux/files/usr/bin/bash
# Lets The Skeptic run Python, C/C++, Kotlin, Java, TypeScript, Rust, Go, PHP, Ruby, SQL and Bash
# by sending code to Termux. Run this inside Termux.
set -e
mkdir -p ~/.termux
grep -q '^allow-external-apps' ~/.termux/termux.properties 2>/dev/null || echo "allow-external-apps=true" >> ~/.termux/termux.properties
termux-reload-settings || true
pkg update -y
pkg install -y python clang kotlin openjdk-17 nodejs rust golang php ruby sqlite
echo "==> Ready. In The Skeptic tap ▶ on any file and allow the Termux permission when asked."
echo "    Swift has no Termux toolchain; it is highlighted and linted only."
