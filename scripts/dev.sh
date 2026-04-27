#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname "${BASH_SOURCE[0]}")/.." >/dev/null 2>&1 && pwd)"
BASE_URL="${BASE_URL:-http://localhost:8089}"
COMMAND="${1:-help}"

cd "$ROOT_DIR"

print_help() {
  cat <<'EOF'
Usage: bash scripts/dev.sh <command>

Commands:
  up        Build and start the local WireMock container.
  down      Stop the local WireMock container.
  logs      Follow container logs.
  generate  Regenerate generated__*.json from openapi/swagger.yml.
  verify    Verify project structure, Docker files, and mappings.
  refresh   Run generate and verify.
  sample    Execute sample curl calls against the running mock.
  smoke     Run the automated smoke test against the running mock.
  help      Show this help message.
EOF
}

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "ERROR: required command not found: $1" >&2
    exit 1
  fi
}

ensure_docker() {
  require_command docker

  if ! docker info >/dev/null 2>&1; then
    echo "ERROR: Docker daemon is not running or is not reachable." >&2
    exit 1
  fi

  if ! docker compose version >/dev/null 2>&1; then
    echo "ERROR: docker compose plugin is required." >&2
    exit 1
  fi
}

ensure_node() {
  require_command node
}

ensure_curl() {
  require_command curl
}

wait_for_mock() {
  local max_attempts=30
  local attempt=1
  local readiness_url="${BASE_URL%/}/__admin/mappings"

  echo "Waiting for WireMock at ${readiness_url} ..."

  while (( attempt <= max_attempts )); do
    if curl --silent --show-error --fail "${readiness_url}" >/dev/null 2>&1; then
      echo "WireMock is ready at ${BASE_URL%/}"
      return 0
    fi

    sleep 1
    (( attempt += 1 ))
  done

  echo "ERROR: WireMock did not become ready after ${max_attempts} seconds." >&2
  return 1
}

case "$COMMAND" in
  up)
    ensure_docker
    docker compose up -d --build
    wait_for_mock
    ;;
  down)
    ensure_docker
    docker compose down --remove-orphans
    ;;
  logs)
    ensure_docker
    docker compose logs -f wiremock
    ;;
  generate)
    ensure_node
    node scripts/generate-baseline-mappings.js
    ;;
  verify)
    ensure_node
    node scripts/verify-project.js
    ;;
  refresh)
    ensure_node
    node scripts/generate-baseline-mappings.js
    node scripts/verify-project.js
    ;;
  sample)
    ensure_curl
    wait_for_mock
    bash scripts/sample-calls.sh
    ;;
  smoke)
    ensure_node
    wait_for_mock
    node scripts/smoke-test.js
    ;;
  help|-h|--help)
    print_help
    ;;
  *)
    echo "ERROR: unknown command: ${COMMAND}" >&2
    print_help
    exit 1
    ;;
esac
