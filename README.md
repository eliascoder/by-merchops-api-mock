# by-merchops-api-mock

Local mock server for MMS / MerchOps built with WireMock OSS and Docker.

The repository uses `openapi/swagger.yml` as the source of truth. Every operation in that contract is covered by a generated baseline mapping, and selected endpoints can be overridden later with manual mappings that implement validation or domain-specific behavior.

## What this project provides

- Full baseline coverage for every endpoint defined in `openapi/swagger.yml`
- Manual override support through `manual-*.json` mappings
- Local development flow for Linux and Windows `Git Bash`
- PowerShell helper scripts for Windows users who prefer them
- Docker assets for:
  - local development with bind mount
  - image-based deployment without bind mount
- Automated verification to keep the project aligned with the OpenAPI contract

## Route convention

The OpenAPI contract declares servers with the `/mms` base path.

This mock keeps that same convention. All exposed endpoints use the `/mms` prefix.

Examples:

- `GET http://localhost:8089/mms/accounting/entries/changes`
- `POST http://localhost:8089/mms/annual-purchase-budgets`
- `GET http://localhost:8089/mms/catalogs/countries/SV`

## Project structure

```text
by-merchops-api-mock/
  Dockerfile
  docker-compose.yml
  docker-compose.deploy.yml
  package.json
  README.md
  openapi/
    swagger.yml
  scripts/
    dev.sh
    dev.ps1
    generate-baseline-mappings.js
    sample-calls.sh
    sample-calls.ps1
    smoke-test.js
    verify-project.js
    lib/
      openapi-utils.js
  wiremock/
    mappings/
      generated__*.json
      manual-*.json
    __files/
      *.json.hbs
```

## Requirements

For local runtime:

- Docker
- Docker Compose plugin (`docker compose`)

For generation and verification:

- Node.js 18+

You do not need `npm install` to run the mock container. Node is only required for the utility scripts.

## Local workflow

### Linux and Windows Git Bash

Start the local mock:

```bash
bash scripts/dev.sh up
```

Stop it:

```bash
bash scripts/dev.sh down
```

Follow logs:

```bash
bash scripts/dev.sh logs
```

Regenerate the baseline mappings:

```bash
bash scripts/dev.sh generate
```

Verify project structure and mapping coverage:

```bash
bash scripts/dev.sh verify
```

Run both generate and verify:

```bash
bash scripts/dev.sh refresh
```

Run example HTTP calls against the mock:

```bash
bash scripts/dev.sh sample
```

Run the automated smoke test:

```bash
bash scripts/dev.sh smoke
```

### PowerShell

Start the local mock:

```powershell
./scripts/dev.ps1 up
```

Other commands:

```powershell
./scripts/dev.ps1 down
./scripts/dev.ps1 logs
./scripts/dev.ps1 generate
./scripts/dev.ps1 verify
./scripts/dev.ps1 refresh
./scripts/dev.ps1 sample
./scripts/dev.ps1 smoke
```

## npm shortcuts

If you prefer `npm`, these shortcuts are available:

```bash
npm run generate
npm run verify
npm run refresh
npm run smoke
npm run docker:up
npm run docker:down
npm run docker:logs
```

## Docker usage

### Local development with bind mount

This mode is defined in `docker-compose.yml`. It mounts `./wiremock` into the container so local mapping changes are reflected immediately.

```bash
docker compose up -d --build
```

The mock is exposed at:

```text
http://localhost:8089
```

### Image-based deployment

The Docker image copies the `wiremock/` directory into `/home/wiremock` and enables global response templating by default.

Build and run directly:

```bash
docker build -t by-merchops-api-mock:latest .
docker run --rm -p 8089:8080 by-merchops-api-mock:latest
```

Or use the deployment compose file, which does not use a bind mount:

```bash
docker compose -f docker-compose.deploy.yml up -d --build
```

Stop that deployment container:

```bash
docker compose -f docker-compose.deploy.yml down --remove-orphans
```

## Example requests

Example curl calls are available in:

- `scripts/sample-calls.sh`
- `scripts/sample-calls.ps1`

The smoke test covers both manual and baseline behavior and is implemented in:

- `scripts/smoke-test.js`

## Baseline generation strategy

Generated mappings live in `wiremock/mappings/generated__*.json`.

Rules:

- the generator reads `openapi/swagger.yml`
- it removes only `generated__*.json`
- it keeps all `manual-*.json` files untouched
- generated mappings assign lower priority numbers to more specific routes
- static routes such as `/changes` or `/search` win over parameterized routes such as `/{id}`
- generated mappings always keep the `/mms` base path
- generated mappings enable the `response-template` transformer

The baseline is intentionally simple. It aims to make every endpoint usable immediately, not to fully simulate every business rule.

## Manual overrides

Manual mappings live in `wiremock/mappings/manual-*.json`.

Rules:

- use priority lower than `100` when a manual mapping must win over the baseline
- keep large responses in `wiremock/__files`
- use Handlebars templates when you need to echo:
  - path parameters
  - query parameters
  - request headers
  - request body values

Current manual coverage focuses on:

- `GET /mms/accounting/entries/changes`
- `GET /mms/products/changes`
- `POST /mms/annual-purchase-budgets`
- `PUT /mms/annual-purchase-budgets/{purchaseBudgetNumber}`
- `GET /mms/catalogs/countries/{countryCode}`

## Verification

Run:

```bash
npm run verify
```

The verifier checks:

- required project files and directories
- that generated mappings match all OpenAPI operations
- that there are no stale generated mapping files
- manual mapping presence for the priority endpoints
- body file references in manual mappings
- `/mms` path consistency
- Docker assets for local and deployment use

## Recommended update flow after changing the OpenAPI contract

1. Edit `openapi/swagger.yml`.
2. Run `bash scripts/dev.sh refresh` or `npm run refresh`.
3. Start the mock with `bash scripts/dev.sh up`.
4. Run `bash scripts/dev.sh smoke`.
5. Add or adjust manual mappings only where you need richer business behavior.

## Notes

- `generated__*.json` files are safe to regenerate.
- `manual-*.json` files are the right place for future validation rules.
- `BASE_URL` can be used with `sample` and `smoke` commands to target another WireMock instance.
