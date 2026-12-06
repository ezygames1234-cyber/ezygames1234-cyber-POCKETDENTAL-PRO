[CmdletBinding()]
param(
    [string]$Workspace = "E:\POCKETDENTAL_PRO",
    [string]$Branch = "feature/patient-tooth-explanation"
)

$ErrorActionPreference = "Stop"
$Repo = Join-Path $Workspace "source"
$Web = Join-Path $Repo "web"
$MemorySource = Join-Path $Repo "docs\PROJECT_MEMORY.md"
$MemoryTarget = Join-Path $Workspace "PROJECT_MEMORY.md"

if (-not (Test-Path (Join-Path $Repo ".git"))) {
    throw "Git repository not found at $Repo. No files were changed."
}
if (-not (Test-Path $Web)) {
    throw "Web project not found at $Web. No files were changed."
}

Set-Location $Repo

# Preserve only known generated/untracked artifacts, and only when present.
$preserveCandidates = @(
    @{ Source = (Join-Path $Repo "hs_err_pid7800.log"); Name = "hs_err_pid7800.log" },
    @{ Source = (Join-Path $Web ".next"); Name = "next-cache" },
    @{ Source = (Join-Path $Web "node_modules"); Name = "node_modules" },
    @{ Source = (Join-Path $Web "tsconfig.tsbuildinfo"); Name = "tsconfig.tsbuildinfo" }
)
$existing = @($preserveCandidates | Where-Object { Test-Path $_.Source })
if ($existing.Count -gt 0) {
    $stamp = Get-Date -Format "yyyyMMdd_HHmmss"
    $preserveRoot = Join-Path $Workspace "LOCAL_PRESERVE_$stamp"
    New-Item -ItemType Directory -Force $preserveRoot | Out-Null
    foreach ($item in $existing) {
        Move-Item -LiteralPath $item.Source -Destination (Join-Path $preserveRoot $item.Name)
        Write-Host "Preserved $($item.Name) in $preserveRoot" -ForegroundColor Yellow
    }
}

# Do not overwrite or discard any unexpected local work.
$status = @(git status --porcelain)
if ($LASTEXITCODE -ne 0) { throw "Could not inspect Git status." }
if ($status.Count -gt 0) {
    $status | ForEach-Object { Write-Host $_ }
    throw "Unexpected local changes remain. Stop and review them before syncing."
}

git fetch origin --prune
if ($LASTEXITCODE -ne 0) { throw "git fetch failed." }

$branchExists = git show-ref --verify --quiet "refs/heads/$Branch"
if ($LASTEXITCODE -eq 0) {
    git switch $Branch
} else {
    git switch --track -c $Branch "origin/$Branch"
}
if ($LASTEXITCODE -ne 0) { throw "Could not switch to $Branch." }

git pull --ff-only origin $Branch
if ($LASTEXITCODE -ne 0) { throw "Fast-forward pull failed. No reset or force operation was attempted." }

if (-not (Test-Path $MemorySource)) { throw "Project memory file is missing from the synced branch." }
Copy-Item -LiteralPath $MemorySource -Destination $MemoryTarget -Force
Write-Host "Project memory copied to $MemoryTarget" -ForegroundColor Green

Push-Location $Web
try {
    npm install --no-package-lock
    if ($LASTEXITCODE -ne 0) { throw "npm dependency installation failed." }

    npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "TypeScript validation failed. Build was not started." }

    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Next.js production build failed." }
}
finally {
    Pop-Location
}

Write-Host ""
Write-Host "SYNC + TYPECHECK + NEXT.JS BUILD COMPLETED." -ForegroundColor Green
Write-Host "Branch: $Branch"
Write-Host "Workspace: $Workspace"
Write-Host "No database migrations or production deployment were run."
git status --short
