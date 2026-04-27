# WireMock MMS Mock Design

Date: 2026-04-17

## Goal

Stabilize the repository so it can serve as a local and deployable WireMock mock server for every operation declared in `openapi/swagger.yml`.

## Scope

- Keep `openapi/swagger.yml` as the source of truth.
- Cover every OpenAPI operation with generated baseline mappings.
- Preserve manual overrides for the endpoints that already need richer behavior.
- Support local work on Linux and Windows `Git Bash`.
- Keep PowerShell helpers available for Windows users.
- Support both:
  - local Docker Compose with bind mount
  - image-based Docker deployment without bind mount

## Architecture

- `openapi/swagger.yml` defines the contract and `/mms` base path.
- `scripts/generate-baseline-mappings.js` regenerates only `generated__*.json`.
- `wiremock/mappings/generated__*.json` provides full baseline coverage.
- `wiremock/mappings/manual-*.json` overrides the baseline when lower priority is required.
- `wiremock/__files/*.json.hbs` stores larger templated responses.
- `scripts/verify-project.js` validates contract coverage, file structure, Docker assets, and mapping consistency.

## Local Workflow

Primary entrypoints:

- `bash scripts/dev.sh <command>`
- `./scripts/dev.ps1 <command>`

Supported commands:

- `up`
- `down`
- `logs`
- `generate`
- `verify`
- `refresh`
- `sample`
- `smoke`

## Docker Strategy

- `docker-compose.yml` is optimized for local development and mounts `./wiremock`.
- `docker-compose.deploy.yml` is optimized for image-based runtime and does not mount local files.
- `Dockerfile` copies the WireMock assets into the image and enables global response templating by default.

## Validation Rules

- Every OpenAPI operation must have a matching `generated__*.json` file.
- No stale generated mappings should remain after regeneration.
- All generated and manual mappings must keep the `/mms` prefix.
- Manual mappings that reference `bodyFileName` must point to an existing file.
- Response templating must be enabled for both generated and manual mappings.

## Follow-up Path

- Keep baseline generation as the default for new endpoints.
- Add manual mappings only where business validation or richer examples are needed.
- After contract changes, run `refresh`, then `up`, then `smoke`.
