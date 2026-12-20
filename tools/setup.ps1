# Clip Studio: env setup and development tools (Windows)
# Run in PowerShell from anywhere:
#   powershell -ExecutionPolicy Bypass -File setup.ps1
# It installs what is missing (Git, Node.js LTS, VS Code, Docker Desktop), the Vercel CLI,
# clones the repo if needed, creates clip-studio-web/.env.local and runs npm install.

$Repo = "https://github.com/snackOverflow0/clip-studio.git"

function Have($cmd) { return [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

function Install-App($cmd, $id, $name) {
    if (Have $cmd) { Write-Host "[ok]  $name" -ForegroundColor Green; return }
    Write-Host "[..]  Installing $name" -ForegroundColor Yellow
    winget install --id $id -e --accept-source-agreements --accept-package-agreements
}

Write-Host "`n== Clip Studio setup ==`n" -ForegroundColor Cyan

if (-not (Have "winget")) { Write-Host "winget is missing. Install 'App Installer' from the Microsoft Store, then run this again." -ForegroundColor Red; exit 1 }

# 1. Tools
Install-App "git"    "Git.Git"                  "Git"
Install-App "node"   "OpenJS.NodeJS.LTS"        "Node.js LTS (with npm)"
Install-App "code"   "Microsoft.VisualStudioCode" "VS Code"
Install-App "docker" "Docker.DockerDesktop"     "Docker Desktop"

# Reload PATH so newly installed tools work in this window
$env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")

if (-not (Have "node")) { Write-Host "Node.js was installed. Close this window, open a new PowerShell and run the script again." -ForegroundColor Yellow; exit 0 }

# Node 20 or newer
$major = [int]((node -v).TrimStart("v").Split(".")[0])
if ($major -lt 20) { Write-Host "Node $(node -v) is too old. Clip Studio needs Node 20+." -ForegroundColor Red; exit 1 }

if (-not (Have "vercel")) { Write-Host "[..]  Installing Vercel CLI" -ForegroundColor Yellow; npm install -g vercel }
else { Write-Host "[ok]  Vercel CLI" -ForegroundColor Green }

# VS Code extensions (optional, skipped if VS Code is not on PATH yet)
if (Have "code") {
    foreach ($ext in "dbaeumer.vscode-eslint", "bradlc.vscode-tailwindcss", "ms-azuretools.vscode-docker", "supabase.vscode-supabase-extension") {
        code --install-extension $ext --force | Out-Null
    }
    Write-Host "[ok]  VS Code extensions (ESLint, Tailwind, Docker, Supabase)" -ForegroundColor Green
}

# 2. Repo
if (-not (Test-Path "clip-studio-web") -and -not (Test-Path "clip-studio\clip-studio-web")) {
    Write-Host "[..]  Cloning the repo" -ForegroundColor Yellow
    git clone $Repo
}
if (Test-Path "clip-studio\clip-studio-web") { Set-Location "clip-studio" }

# 3. Environment variables
$envFile = "clip-studio-web\.env.local"
if (-not (Test-Path $envFile)) {
    Write-Host "`nSupabase keys (Supabase dashboard > Project Settings > API). Press Enter to skip for now." -ForegroundColor Cyan
    $url = Read-Host "NEXT_PUBLIC_SUPABASE_URL"
    $key = Read-Host "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
    "NEXT_PUBLIC_SUPABASE_URL=$url`nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$key" | Set-Content -Encoding UTF8 $envFile
    Copy-Item $envFile ".env.local" -Force   # docker compose reads it from the repo root
    Write-Host "[ok]  Wrote $envFile (never commit it)" -ForegroundColor Green
} else { Write-Host "[ok]  $envFile already exists" -ForegroundColor Green }

# 4. Packages
Push-Location "clip-studio-web"
npm install
Pop-Location

Write-Host "`n== Done ==" -ForegroundColor Cyan
Write-Host "Run the app:    cd clip-studio-web; npm run dev      (http://localhost:3000)"
Write-Host "With Docker:    docker compose up --build             (open Docker Desktop first)"
Write-Host "Deploy:         vercel login, then vercel             (live: https://clip-studio-nu.vercel.app)"
