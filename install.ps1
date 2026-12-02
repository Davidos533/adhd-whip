$ErrorActionPreference = 'Stop'

$source = Join-Path $PSScriptRoot 'adhd-whip'
$files = 'package.json', 'gui-bundle.cjs'
foreach ($file in $files) {
    if (-not (Test-Path -LiteralPath (Join-Path $source $file) -PathType Leaf)) {
        throw "Missing adhd-whip/$file. Extract the entire repository ZIP before running this script."
    }
}

$configHome = $env:XDG_CONFIG_HOME
if (-not $configHome) { $configHome = Join-Path $HOME '.config' }
$config = Join-Path $configHome 'opencode'
$plugins = Join-Path $config 'plugins'
$destination = Join-Path $plugins 'adhd-whip'
New-Item -ItemType Directory -Path $plugins -Force | Out-Null

if (Test-Path -LiteralPath $destination) {
    foreach ($file in $files) {
        $installed = Join-Path $destination $file
        if (-not (Test-Path -LiteralPath $installed -PathType Leaf) -or
            (Get-FileHash -LiteralPath $installed).Hash -ne (Get-FileHash -LiteralPath (Join-Path $source $file)).Hash) {
            throw "A different copy already exists at $destination. Move it out of the plugins folder and run this script again."
        }
    }
    Write-Host "ADHD Whip is already installed at $destination."
    exit 0
}

$staging = Join-Path $config ('.adhd-whip-install-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $staging | Out-Null
try {
    foreach ($file in $files) {
        Copy-Item -LiteralPath (Join-Path $source $file) -Destination $staging
    }
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'LICENSE') -Destination $staging
    [System.IO.Directory]::Move($staging, $destination)
} finally {
    if (Test-Path -LiteralPath $staging) {
        Remove-Item -LiteralPath $staging -Recurse -Force
    }
}

Write-Host "ADHD Whip installed at $destination. Open OpenCode Desktop and press F8 to try it."
