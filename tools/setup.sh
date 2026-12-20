#!/usr/bin/env bash
# Clip Studio: env setup and development tools (macOS / Linux)
# Run:  bash setup.sh
# Checks Git, Node.js 20+, Docker, VS Code; installs the Vercel CLI; clones the repo if needed;
# creates clip-studio-web/.env.local and runs npm install.
set -e
REPO="https://github.com/snackOverflow0/clip-studio.git"
have() { command -v "$1" >/dev/null 2>&1; }
ok()   { printf "\033[32m[ok]\033[0m  %s\n" "$1"; }
miss() { printf "\033[33m[!!]\033[0m  %s is missing: %s\n" "$1" "$2"; MISSING=1; }

echo; echo "== Clip Studio setup =="; echo
MISSING=0
have git    && ok "Git"            || miss "Git" "https://git-scm.com/downloads"
have node   && ok "Node.js $(node -v)" || miss "Node.js 20+" "https://nodejs.org (LTS)"
have docker && ok "Docker"         || miss "Docker" "https://www.docker.com/products/docker-desktop"
have code   && ok "VS Code"        || miss "VS Code" "https://code.visualstudio.com"
if ! have node || ! have git; then echo "Install the missing tools above, then run this again."; exit 1; fi

[ "$(node -v | sed 's/v//; s/\..*//')" -ge 20 ] || { echo "Node $(node -v) is too old. Clip Studio needs Node 20+."; exit 1; }

have vercel && ok "Vercel CLI" || { echo "[..]  Installing Vercel CLI"; npm install -g vercel; }

if have code; then
  for ext in dbaeumer.vscode-eslint bradlc.vscode-tailwindcss ms-azuretools.vscode-docker supabase.vscode-supabase-extension; do
    code --install-extension "$ext" --force >/dev/null 2>&1 || true
  done
  ok "VS Code extensions (ESLint, Tailwind, Docker, Supabase)"
fi

# Repo
if [ ! -d clip-studio-web ] && [ ! -d clip-studio/clip-studio-web ]; then git clone "$REPO"; fi
[ -d clip-studio/clip-studio-web ] && cd clip-studio

# Environment variables
ENV=clip-studio-web/.env.local
if [ ! -f "$ENV" ]; then
  echo; echo "Supabase keys (Supabase dashboard > Project Settings > API). Press Enter to skip for now."
  read -rp "NEXT_PUBLIC_SUPABASE_URL: " URL
  read -rp "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: " KEY
  printf "NEXT_PUBLIC_SUPABASE_URL=%s\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=%s\n" "$URL" "$KEY" > "$ENV"
  cp "$ENV" .env.local   # docker compose reads it from the repo root
  ok "Wrote $ENV (never commit it)"
else ok "$ENV already exists"; fi

(cd clip-studio-web && npm install)

echo; echo "== Done =="
echo "Run the app:  cd clip-studio-web && npm run dev     (http://localhost:3000)"
echo "With Docker:  docker compose up --build"
echo "Deploy:       vercel login && vercel                (live: https://clip-studio-nu.vercel.app)"
[ "$MISSING" = 0 ] || echo "Some optional tools are missing; see the [!!] lines above."
