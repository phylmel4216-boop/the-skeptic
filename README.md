# ◈ The Skeptic — Mobile IDE for Android

A VS Code–style code editor that runs on your phone. Native Android shell (Kotlin) + a dependency-free
HTML/CSS/JS IDE in a WebView, so it works fully offline and builds into a real APK.

**Repo:** https://github.com/phylmel4216-boop/the-skeptic

## Features
- **VS Code look:** Dark+ and One Monokai themes, expandable file explorer drawer, multi-tab editing, bottom Terminal / Output / Problems panel, blue status bar (errors, Ln/Col, indent, language, Termux link).
- **19 languages:** Python, C++, C, Kotlin, Java, JavaScript, TypeScript, Rust, Go, HTML, CSS, PHP, Ruby, Swift, SQL, Bash, JSON, Markdown, YAML — syntax highlighting, snippets (type a trigger such as `main`, `for`, `class`), word autocomplete, auto-indent, auto-closing brackets/quotes/HTML tags.
- **Real-time linter + debugger banner:** bracket/string/comment scanner for every language, plus per-language checks (JS syntax errors, Python missing `:`, C/Java/PHP missing `;`, JSON position errors, unclosed HTML tags, unbalanced `if/fi`, `end`, CSS `;`, SQL typos, YAML tabs/duplicate keys…). The banner offers **Go** (jump to line) and **Fix ✦** (sends the error to the AI).
- **AI Code Assistant:** chat panel that sees your active file and linter problems; Explain / Fix / Refactor / Comment / Tests chips; **Insert**, **Replace file** and **Copy** on every code block. Bring your own key for Claude, Gemini or any OpenAI-compatible API (Settings ⚙️ → AI). Without a key it falls back to an offline linter explanation.
- **Local file management:** projects, folders and files stored in the app's private storage; create, rename, delete, search in all files, import from phone storage, share. Autosave (also on app pause).
- **Terminal simulator:** `help ls tree cd pwd cat touch mkdir rm mv cp echo open run lint history clear theme setup ai`, with ▲/▼ command history. Prefix any command with `!` to run it in real Termux.
- **Run engine:** JavaScript runs in a sandboxed Worker (10 s timeout), HTML gets a live preview (linked local CSS/JS inlined), Markdown a rendered preview, JSON is validated/pretty-printed. Everything else runs through **Termux** (see below).

## Project layout
```
the-skeptic/
├── app/src/main/
│   ├── AndroidManifest.xml
│   ├── java/com/skeptic/ide/      MainActivity.kt, NativeBridge.kt (files, Termux, HTTPS, clipboard)
│   ├── res/                       icon, theme
│   └── assets/www/                index.html, css/style.css, js/{languages,highlight,lint,fs,runner,ai,app}.js
├── scripts/                       setup_termux.sh, push_to_github.sh, enable_termux_runtime.sh
├── .github/workflows/build-apk.yml   builds the APK in the cloud
├── build.gradle.kts, settings.gradle.kts, gradle.properties
```

## Get the APK

### Option A — phone only (recommended): GitHub Actions builds it for you
1. Push this project to GitHub (next section).
2. On GitHub open the repo → **Actions** → **Build APK** (it runs automatically on every push to `main`).
3. When it turns green, open the run → **Artifacts** → download `the-skeptic-debug-apk`, unzip, install `app-debug.apk` (allow "install unknown apps").

### Option B — Android Studio (PC)
Open the folder, let Gradle sync, press **Run**. Or in a terminal with Gradle 8.7+ and JDK 17: `gradle :app:assembleDebug`.
Output: `app/build/outputs/apk/debug/app-debug.apk`.

## Push to GitHub from Termux
Create the empty repo first: https://github.com/new → name `the-skeptic`, **no** README/license.
Create a token at https://github.com/settings/tokens (classic, scopes `repo` and `workflow`).

```bash
# 1. Tools (once)
pkg update -y && pkg upgrade -y
pkg install -y git openssh unzip
termux-setup-storage                       # allow storage access

# 2. Unzip the project
cd ~
unzip /sdcard/Download/the-skeptic.zip     # adjust the path to where the ZIP is
cd the-skeptic

# 3. Identify yourself (once)
git config --global user.name  "Your Name"
git config --global user.email "you@example.com"

# 4. Initialise, commit, push
git init -b main
git add .
git commit -m "Initial commit: The Skeptic mobile IDE"
git remote add origin https://github.com/phylmel4216-boop/the-skeptic.git
git push -u origin main                    # Username: phylmel4216-boop  Password: <your token>
```

Or let the script do steps 3–4 (it never stores your token in `.git/config`):
```bash
bash scripts/setup_termux.sh      # once
bash scripts/push_to_github.sh    # init + commit + push; run again later with: bash scripts/push_to_github.sh "message"
```

## Enable the real run engine (Python, C/C++, Kotlin, Java, TS, Rust, Go, PHP, Ruby, SQL, Bash)
Android apps cannot ship compilers, so The Skeptic hands code to Termux:
1. Install Termux from F-Droid (the Play Store build is outdated).
2. In Termux run: `bash scripts/enable_termux_runtime.sh`
   (sets `allow-external-apps=true` in `~/.termux/termux.properties`, reloads settings, installs python, clang, kotlin, openjdk-17, nodejs, rust, golang, php, ruby, sqlite).
3. In The Skeptic tap **▶**; allow *"Run commands in Termux environment"* the first time. The status bar shows **Termux ●** when it is detected.

Code is sent as base64 to `~/.skeptic/run/` inside Termux and executed there; stdout/stderr come back into the OUTPUT panel. Swift has no Termux toolchain, so it is highlighted and linted only.

## AI assistant setup
Settings ⚙️ (sidebar) → choose provider, paste your API key, optionally set a model. Defaults: Claude `claude-sonnet-5-5`, Gemini `gemini-3.5-flash-lite`, OpenAI-compatible `gpt-4o-mini` (+ base URL). Requests go from the app straight to the provider over HTTPS; the key is kept in the app's local storage on your device.

## Security notes
- All file operations are confined to the app's private `workspace/` folder (path-escape protected).
- The WebView loads only bundled assets; external links open in the browser; only `https://` is allowed for AI calls.
- The release build is signed with the debug key so it installs; use your own keystore before publishing.

## Known limits
- The editor is a lightweight custom one (textarea + highlight layer), not Monaco: no multi-cursor or code folding. Very large files (>250 KB) are shown without highlighting.
- Linting is heuristic (no full compilers/parsers) — expect occasional false positives on exotic syntax; Termux gives the authoritative compiler errors when you press ▶.
