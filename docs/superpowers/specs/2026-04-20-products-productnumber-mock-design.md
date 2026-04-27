# Product Lookup Mock Design

Date: 2026-04-20

## Goal

Enrich `GET /mms/products/{productNumber}` so the mock returns SKU-specific product data for three known values and a furniture-aligned fallback for any other value.

## Scope

- Return a simulated refrigerator product for `SKU-300789`.
- Return a simulated queen size bed product for `SKU-401245`.
- Return a simulated laptop product for `SKU-502678`.
- Return a generic retail furniture product for any other `productNumber`.
- Include an `attributes` item with `atrCode=inventoryOwner` and `atrCodeDesc=UC` in every response.

## Approach

- Keep `wiremock/mappings/generated__get__products_productNumber.json` unchanged as the baseline mapping.
- Override that baseline with manual mappings that use `urlPathTemplate` plus `pathParameters`.
- Use dedicated `.json.hbs` response files for each known SKU and one fallback template.
- Keep the response aligned with the existing `Product` contract by returning:
  - a `core` object with the minimum required fields for `ProductCore`
  - an `attributes` array with a valid `ProductAttribute` item

## Validation

- Extend `scripts/smoke-test.js` with checks for:
  - `SKU-300789`
  - `SKU-401245`
  - `SKU-502678`
  - an unknown SKU fallback
- Validate both product identity and the presence of the `inventoryOwner` attribute.
