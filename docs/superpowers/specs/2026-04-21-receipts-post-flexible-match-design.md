# Receipts POST Flexible Match Design

Date: 2026-04-21

## Goal

Add a manual override for `POST /mms/receipts` so the mock returns a successful and coherent response for receipt registration payloads like the ones discussed with the user, while keeping the generated baseline mapping unchanged for other request bodies.

## Current State

- `openapi/swagger.yml` declares `POST /receipts`.
- The generated baseline mapping `wiremock/mappings/generated__post__receipts.json` already returns `200` for any request body sent to `/mms/receipts`.
- The baseline response is generic and does not reflect the input payload.
- Existing manual overrides in the repository use:
  - `manual-*.json` files under `wiremock/mappings/`
  - priority lower than `100`
  - `response-template`
  - `matchesJsonPath` for flexible body matching
  - `jsonPath request.body` and request headers to build coherent responses

## User Requirement

The user wants the mock to accept receipt creation payloads with a flexible match strategy rather than exact body equality.

The intent is:

1. accept realistic receipt payloads for DC receipt registration
2. respond with success
3. return a response that is coherent with the key values sent in the request
4. keep fallback compatibility with the current baseline mapping for bodies that do not meet the manual rule

## Design Decision

Add one manual mapping:

- File: `wiremock/mappings/manual-receipts-post-200.json`
- Priority: `10`
- Request target:
  - `method = POST`
  - `urlPath = /mms/receipts`
  - `Content-Type` contains `application/json`
- Request body matching:
  - require `$.header.techKey`
  - require `$.header.receivingSessionId`
  - require `$.header.transactionType`
  - require `$.header.organizationNumber`
  - require `$.header.sessionOpenedDate`
  - require `$.lines[0].techKey`
  - require `$.lines[0].transactionType`
  - require `$.lines[0].receivingSessionId`
  - require `$.lines[0].documentNumber`
  - require `$.lines[0].basUserName`
  - require `$.lines[0].purchaseOrderNumber`
  - require `$.lines[0].productNumber`
  - require `$.lines[0].rcvDate`
  - require `$.lines[0].dateCreated`

This design intentionally matches a broad but structured class of receipt requests. It does not restrict the mock to two exact vendors, two exact products, or two exact purchase orders.

## Response Design

Return `200` with:

- `Content-Type: application/json`
- `X-Mock-Source: manual-priority`
- `X-Mock-Operation: postReceipts`
- `response-template` enabled

Use a dedicated response template file:

- `wiremock/__files/receipts-post-200.json.hbs`

The response body should follow the contract shape of `UpsertResponse` and derive key values from the request:

- `businessKey`
  - value derived from `header.receivingSessionId`
  - format: `RCV-<receivingSessionId>`
- `status`
  - fixed value `CREATED`
- `message`
  - human-readable summary confirming the receipt registration
  - should include:
    - `header.organizationNumber`
    - `lines[0].purchaseOrderNumber`
    - `lines[0].vendorNumber` when provided
    - `lines[0].productNumber`
- `processedAt`
  - generated numeric timestamp-like value so the payload looks like a provider upsert response
- `traceId`
  - echo `X-B3-TraceId` when present
  - fallback to `N/A` when the header is absent, following the existing pattern already used by current manual templates

Example response semantics:

- a request with `receivingSessionId = 810000001`
- `purchaseOrderNumber = 1000001`
- `vendorNumber = VENDOR-001`
- `productNumber = SKU-502678`

should produce a response equivalent in meaning to:

- `businessKey = RCV-810000001`
- `status = CREATED`
- `message = Receipt registered for org 1101, PO 1000001, vendor VENDOR-001, product SKU-502678.`

## Data Flow

1. A client sends `POST /mms/receipts`.
2. WireMock evaluates manual mappings before generated mappings because the manual mapping has lower priority.
3. If the request body contains the minimum structured receipt fields listed above, the manual mapping returns `200` with a dynamic `UpsertResponse`.
4. The response echoes the input context through `businessKey`, `message`, and `traceId`.
5. Any request that does not match this minimum manual rule falls through to the generated baseline mapping and still receives the existing generic `200`.

## Error Handling

- No new manual `400` mapping will be added.
- This change is additive only; it does not introduce validation failures.
- Requests that do not satisfy the flexible manual rule should continue to use the baseline mapping instead of failing.
- The mapping should tolerate missing `lines[0].vendorNumber` by still returning success and composing the message without that segment or with a neutral fallback.

## Verification

Verify the change with:

1. Repository verification via `node scripts/verify-project.js`
2. Manual request check using a receipt payload for `VENDOR-001` and `SKU-502678`
3. Manual request check using a receipt payload for `VENDOR-002` and `SKU-401245`
4. Optional request check using a different valid vendor, PO, or product to confirm the mapping is flexible rather than scenario-specific
5. Optional negative check with an incomplete body to confirm the request falls back to the baseline mapping instead of matching the manual response

## Non-Goals

- Do not change `openapi/swagger.yml`
- Do not alter the generated mapping for receipts
- Do not implement strict business validation for all receipt fields
- Do not enforce exact vendor or product whitelists
- Do not model persistence across `POST /mms/receipts` and `GET /mms/receipts/{receiptNumber}`
