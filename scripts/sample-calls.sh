#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8089}"

echo "== GET /mms/accounting/entries/changes sin lastSync (400) =="
curl -i "$BASE_URL/mms/accounting/entries/changes" \
  -H "X-country: SV" \
  -H "X-B3-TraceId: trace-001" \
  -H "X-B3-SpanId: span-001"

echo
echo "== GET /mms/accounting/entries/changes con lastSync (200) =="
curl -i "$BASE_URL/mms/accounting/entries/changes?lastSync=2026-01-10T00:00:00Z" \
  -H "X-country: SV" \
  -H "X-B3-TraceId: trace-002" \
  -H "X-B3-SpanId: span-002"

echo
echo "== GET /mms/products/changes con lastSync (200) =="
curl -i "$BASE_URL/mms/products/changes?lastSync=7604" \
  -H "X-country: SV" \
  -H "X-B3-TraceId: trace-002b" \
  -H "X-B3-SpanId: span-002b"

echo
echo "== POST /mms/annual-purchase-budgets valido (201) =="
curl -i -X POST "$BASE_URL/mms/annual-purchase-budgets" \
  -H "Content-Type: application/json" \
  -H "X-country: SV" \
  -H "X-B3-TraceId: trace-003" \
  -H "X-B3-SpanId: span-003" \
  -d '{
    "purchaseBudgetNumber": "APB-2026-0001",
    "fiscalYear": 2026,
    "organizationNumbers": ["100"],
    "statusCode": "DRAFT",
    "currencyCode": "USD"
  }'

echo
echo "== POST /mms/annual-purchase-budgets invalido (400) =="
curl -i -X POST "$BASE_URL/mms/annual-purchase-budgets" \
  -H "Content-Type: application/json" \
  -d '{}'

echo
echo "== PUT /mms/annual-purchase-budgets/{purchaseBudgetNumber} valido (200) =="
curl -i -X PUT "$BASE_URL/mms/annual-purchase-budgets/APB-2026-0001" \
  -H "Content-Type: application/json" \
  -H "X-country: GT" \
  -H "X-B3-TraceId: trace-004" \
  -H "X-B3-SpanId: span-004" \
  -d '{
    "fiscalYear": 2026,
    "organizationNumbers": ["100"],
    "statusCode": "APPROVED",
    "currencyCode": "USD"
  }'

echo
echo "== GET /mms/catalogs/countries/SV (200) =="
curl -i "$BASE_URL/mms/catalogs/countries/SV" \
  -H "X-country: SV"

echo
echo "== GET /mms/catalogs/countries/XX (404) =="
curl -i "$BASE_URL/mms/catalogs/countries/XX" \
  -H "X-country: SV"
