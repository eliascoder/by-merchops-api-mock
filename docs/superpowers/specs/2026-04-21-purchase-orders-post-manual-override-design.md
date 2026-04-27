# Purchase Orders POST Manual Override Design

Date: 2026-04-21

## Goal

Add a manual override for `POST /mms/purchase-orders` so the mock explicitly returns success for the two purchase order creation scenarios requested by the user, while keeping the current generated baseline mapping unchanged for all other requests.

## Current State

- `openapi/swagger.yml` declares `POST /purchase-orders`.
- The generated baseline mapping `wiremock/mappings/generated__post__purchase-orders.json` already returns `201` for any request body sent to `/mms/purchase-orders`.
- There is no manual override for purchase orders yet.
- Existing manual overrides use:
  - `manual-*.json` files under `wiremock/mappings/`
  - priority lower than `100`
  - `response-template`
  - optional `bodyPatterns` to model domain-specific request matching

## Requested Scenarios

The user wants a success response for:

1. `header.vendorNumber = VENDOR-001` with `lines[0].productNumber = SKU-502678`
2. `header.vendorNumber = VENDOR-002` with `lines[0].productNumber = SKU-401245`

The selected approach is the flexible option: use one manual mapping that matches a small set of accepted vendor numbers and product numbers rather than exact full-body equality.

## Design Decision

Add one manual mapping:

- File: `wiremock/mappings/manual-purchase-orders-post-201.json`
- Priority: `10`
- Request target:
  - `method = POST`
  - `urlPath = /mms/purchase-orders`
  - `Content-Type` contains `application/json`
- Request body matching:
  - require `$.header.vendorNumber`
  - require `$.lines[0].productNumber`
  - require `$.header.vendorNumber` to be one of `VENDOR-001` or `VENDOR-002`
  - require `$.lines[0].productNumber` to be one of `SKU-502678` or `SKU-401245`

This design intentionally accepts a slightly broader set of requests than the two exact example bodies. That tradeoff is acceptable because the user explicitly chose the flexible option over exact scenario-by-scenario equality matching.

## Response Design

Return `201` with:

- `Content-Type: application/json`
- `X-Mock-Source: manual-priority`
- `response-template` enabled

Use a dedicated response template file:

- `wiremock/__files/purchase-orders-post-201.json.hbs`

The response body should stay consistent with the repository's baseline create responses:

- `mock: true`
- `source: manual-priority`
- `operationId: postPurchaseOrders`
- `summary: Crear orden de compra.`
- `method: POST`
- `path: /mms/purchase-orders`
- `resource: purchase orders`
- `status: CREATED`
- `message: Resource created by manual mapping.`
- generated `id`

## Data Flow

1. A client sends `POST /mms/purchase-orders`.
2. WireMock evaluates manual mappings before generated mappings because the manual mapping has lower priority.
3. If the request body contains an allowed vendor and an allowed first-line product, the manual mapping returns `201`.
4. Any request that does not match this manual rule falls through to the generated baseline mapping and still receives the existing baseline `201`.

## Error Handling

- No new manual `400` mapping will be added.
- This change is additive only; it does not introduce validation failures.
- If future work needs strict scenario validation, that should be implemented as a separate follow-up with explicit success and failure mappings.

## Verification

Verify the change with:

1. Repository verification via `node scripts/verify-project.js`
2. Manual request check for scenario 1
3. Manual request check for scenario 2
4. Optional negative check using a different vendor or product to confirm the request falls back to the baseline mapping rather than failing

## Non-Goals

- Do not change `openapi/swagger.yml`
- Do not alter the generated mapping for purchase orders
- Do not add a strict validation model for all purchase order request bodies
- Do not implement response branching by vendor or product
