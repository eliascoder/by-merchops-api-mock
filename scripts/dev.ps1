param(
  [Parameter(Position = 0)]
  [string]$Command = "help"
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$BaseUrl = if ($env:BASE_URL) { $env:BASE_URL.TrimEnd('/') } else { "http://localhost:8089" }

Set-Location $RootDir

function Show-Help {
  @'
Usage: ./scripts/dev.ps1 <command>

Commands:
  up        Build and start the local WireMock container.
  down      Stop the local WireMock container.
  logs      Follow container logs.
  generate  Regenerate generated__*.json from openapi/swagger.yml.
  verify    Verify project structure, Docker files, and mappings.
  refresh   Run generate and verify.
  sample    Execute sample HTTP calls against the running mock.
  smoke     Run the automated smoke test against the running mock.
  help      Show this help message.
'@ | Write-Host
}

function Assert-Command {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Name
  )

  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "Required command not found: $Name"
  }
}

function Assert-Docker {
  Assert-Command -Name "docker"

  try {
    docker info *> $null
  } catch {
    throw "Docker daemon is not running or is not reachable."
  }

  try {
    docker compose version *> $null
  } catch {
    throw "docker compose plugin is required."
  }
}

function Assert-Node {
  Assert-Command -Name "node"
}

function Wait-ForMock {
  $ReadinessUrl = "$BaseUrl/__admin/mappings"

  Write-Host "Waiting for WireMock at $ReadinessUrl ..."

  for ($Attempt = 1; $Attempt -le 30; $Attempt += 1) {
    try {
      Invoke-WebRequest -Uri $ReadinessUrl -Method Get -TimeoutSec 2 -UseBasicParsing | Out-Null
      Write-Host "WireMock is ready at $BaseUrl"
      return
    } catch {
      Start-Sleep -Seconds 1
    }
  }

  throw "WireMock did not become ready after 30 seconds."
}

switch ($Command.ToLowerInvariant()) {
  "up" {
    Assert-Docker
    docker compose up -d --build
    Wait-ForMock
  }
  "down" {
    Assert-Docker
    docker compose down --remove-orphans
  }
  "logs" {
    Assert-Docker
    docker compose logs -f wiremock
  }
  "generate" {
    Assert-Node
    node scripts/generate-baseline-mappings.js
  }
  "verify" {
    Assert-Node
    node scripts/verify-project.js
  }
  "refresh" {
    Assert-Node
    node scripts/generate-baseline-mappings.js
    node scripts/verify-project.js
  }
  "sample" {
    Wait-ForMock
    & "$PSScriptRoot/sample-calls.ps1"
  }
  "smoke" {
    Assert-Node
    Wait-ForMock
    node scripts/smoke-test.js
  }
  "help" {
    Show-Help
  }
  default {
    throw "Unknown command: $Command"
  }
}
