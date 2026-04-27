#!/usr/bin/env node

const DEFAULT_BASE_URL = 'http://localhost:8089';

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function requestJson(testCase, baseUrl) {
  const response = await fetch(`${baseUrl}${testCase.path}`, {
    method: testCase.method || 'GET',
    headers: testCase.headers || {},
    body: testCase.body
  });

  const text = await response.text();
  let parsedBody = null;

  if (text) {
    try {
      parsedBody = JSON.parse(text);
    } catch {
      parsedBody = null;
    }
  }

  return {
    response,
    text,
    parsedBody
  };
}

async function main() {
  const baseUrl = (process.env.BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, '');
  const tests = [
    {
      name: 'manual 400 when accounting changes is missing lastSync',
      path: '/mms/accounting/entries/changes',
      headers: {
        'X-country': 'SV',
        'X-B3-TraceId': 'smoke-trace-001',
        'X-B3-SpanId': 'smoke-span-001'
      },
      expectedStatus: 400,
      validate(body) {
        assert(body && body.code === 'VALIDATION_ERROR', 'Expected VALIDATION_ERROR payload.');
      }
    },
    {
      name: 'manual 200 when accounting changes receives lastSync',
      path: '/mms/accounting/entries/changes?lastSync=2026-01-10T00:00:00Z',
      headers: {
        'X-country': 'SV',
        'X-B3-TraceId': 'smoke-trace-002',
        'X-B3-SpanId': 'smoke-span-002'
      },
      expectedStatus: 200,
      validate(body) {
        assert(body && body.type === 'ChangeFeed', 'Expected ChangeFeed payload.');
      }
    },
    {
      name: 'manual 400 when products changes is missing lastSync',
      path: '/mms/products/changes',
      headers: {
        'X-country': 'SV',
        'X-B3-TraceId': 'smoke-trace-002b',
        'X-B3-SpanId': 'smoke-span-002b'
      },
      expectedStatus: 400,
      validate(body) {
        assert(body && body.code === 'VALIDATION_ERROR', 'Expected products VALIDATION_ERROR payload.');
      }
    },
    {
      name: 'manual 200 when products changes receives lastSync',
      path: '/mms/products/changes?lastSync=7604',
      headers: {
        'X-country': 'SV',
        'X-B3-TraceId': 'smoke-trace-002c',
        'X-B3-SpanId': 'smoke-span-002c'
      },
      expectedStatus: 200,
      validate(body) {
        assert(body && body.entity === 'Product', 'Expected Product change feed payload.');
        assert(body && Array.isArray(body.items) && body.items.length > 0, 'Expected product items in change feed.');
        assert(body && body.items[0] && body.items[0].core && body.items[0].core.productNumber, 'Expected product core data.');
      }
    },
    {
      name: 'manual 200 when product lookup receives SKU-300789',
      path: '/mms/products/SKU-300789',
      headers: {
        'X-country': 'SV'
      },
      expectedStatus: 200,
      validate(body) {
        assert(body && body.core && body.core.productName === 'Refrigerator 18 cu ft', 'Expected refrigerator product mock.');
        assert(
          body && Array.isArray(body.attributes) &&
            body.attributes.some((item) => item.atrCode === 'inventoryOwner' && item.atrCodeDesc === 'UC'),
          'Expected inventoryOwner attribute in refrigerator product.'
        );
      }
    },
    {
      name: 'manual 200 when product lookup receives SKU-401245',
      path: '/mms/products/SKU-401245',
      headers: {
        'X-country': 'SV'
      },
      expectedStatus: 200,
      validate(body) {
        assert(body && body.core && body.core.productName === 'Indufom Queen Size Bed', 'Expected queen bed product mock.');
        assert(
          body && Array.isArray(body.attributes) &&
            body.attributes.some((item) => item.atrCode === 'inventoryOwner' && item.atrCodeDesc === 'VS'),
          'Expected inventoryOwner attribute in queen bed product.'
        );
      }
    },
    {
      name: 'manual 200 when product lookup receives SKU-502678',
      path: '/mms/products/SKU-502678',
      headers: {
        'X-country': 'SV'
      },
      expectedStatus: 200,
      validate(body) {
        assert(body && body.core && body.core.productName === 'Laptop 15.6 inch i7', 'Expected laptop product mock.');
        assert(
          body && Array.isArray(body.attributes) &&
            body.attributes.some((item) => item.atrCode === 'inventoryOwner' && item.atrCodeDesc === 'VS'),
          'Expected inventoryOwner attribute in laptop product.'
        );
      }
    },
    {
      name: 'manual 200 when product lookup receives an unknown SKU',
      path: '/mms/products/SKU-999999',
      headers: {
        'X-country': 'SV'
      },
      expectedStatus: 200,
      validate(body) {
        assert(body && body.core && body.core.productNumber === 'SKU-999999', 'Expected fallback product number echo.');
        assert(body && body.core && body.core.productName === 'Accent Chair Fabric Contemporary', 'Expected furniture fallback product mock.');
        assert(
          body && Array.isArray(body.attributes) &&
            body.attributes.some((item) => item.atrCode === 'inventoryOwner' && item.atrCodeDesc === 'UC'),
          'Expected inventoryOwner attribute in fallback product.'
        );
      }
    },
    {
      name: 'manual 201 when annual purchase budget create is valid',
      method: 'POST',
      path: '/mms/annual-purchase-budgets',
      headers: {
        'Content-Type': 'application/json',
        'X-country': 'SV'
      },
      body: JSON.stringify({
        purchaseBudgetNumber: 'APB-2026-0001',
        fiscalYear: 2026,
        organizationNumbers: ['100'],
        statusCode: 'DRAFT',
        currencyCode: 'USD'
      }),
      expectedStatus: 201,
      validate(body) {
        assert(body && body.status === 'CREATED', 'Expected created payload.');
      }
    },
    {
      name: 'manual 400 when annual purchase budget create is invalid',
      method: 'POST',
      path: '/mms/annual-purchase-budgets',
      headers: {
        'Content-Type': 'application/json'
      },
      body: '{}',
      expectedStatus: 400,
      validate(body) {
        assert(body && body.code === 'INVALID_ANNUAL_PURCHASE_BUDGET', 'Expected invalid APB error.');
      }
    },
    {
      name: 'manual 200 when annual purchase budget update is valid',
      method: 'PUT',
      path: '/mms/annual-purchase-budgets/APB-2026-0001',
      headers: {
        'Content-Type': 'application/json',
        'X-country': 'GT'
      },
      body: JSON.stringify({
        fiscalYear: 2026,
        organizationNumbers: ['100'],
        statusCode: 'APPROVED',
        currencyCode: 'USD'
      }),
      expectedStatus: 200,
      validate(body) {
        assert(body && body.status === 'UPDATED', 'Expected updated payload.');
      }
    },
    {
      name: 'manual 200 when receipts create matches structured vendor 001 payload',
      method: 'POST',
      path: '/mms/receipts',
      headers: {
        'Content-Type': 'application/json',
        'X-B3-TraceId': 'smoke-trace-rcv-001'
      },
      body: JSON.stringify({
        header: {
          techKey: 910000001,
          receivingSessionId: 810000001,
          transactionType: 'A',
          organizationNumber: 1101,
          sessionOpenedDate: '2026-05-02'
        },
        lines: [
          {
            techKey: 910000101,
            transactionType: 'A',
            receivingSessionId: 810000001,
            documentNumber: 'DOC-1000001-01',
            basUserName: 'merch.user',
            purchaseOrderNumber: 1000001,
            poSequenceNumber: 0,
            productNumber: 'SKU-502678',
            vendorNumber: 'VENDOR-001',
            currencyCode: 'USD',
            rcvSellQty: 1,
            rcvDate: '2026-05-02',
            dateCreated: '2026-05-02'
          }
        ]
      }),
      expectedStatus: 200,
      validate(body) {
        assert(body && body.businessKey === 'RCV-810000001', 'Expected receipt business key for session 810000001.');
        assert(body && body.status === 'CREATED', 'Expected receipt created payload.');
        assert(
          body && body.message === 'Receipt registered for org 1101, PO 1000001, vendor VENDOR-001, product SKU-502678.',
          'Expected receipt message to reflect vendor 001 payload.'
        );
        assert(body && body.traceId === 'smoke-trace-rcv-001', 'Expected receipt trace id echo.');
      }
    },
    {
      name: 'manual 200 when receipts create matches structured vendor 002 payload',
      method: 'POST',
      path: '/mms/receipts',
      headers: {
        'Content-Type': 'application/json',
        'X-B3-TraceId': 'smoke-trace-rcv-002'
      },
      body: JSON.stringify({
        header: {
          techKey: 910000002,
          receivingSessionId: 810000002,
          transactionType: 'A',
          organizationNumber: 1101,
          sessionOpenedDate: '2026-05-02'
        },
        lines: [
          {
            techKey: 910000201,
            transactionType: 'A',
            receivingSessionId: 810000002,
            documentNumber: 'DOC-1000002-01',
            basUserName: 'merch.user',
            purchaseOrderNumber: 1000002,
            poSequenceNumber: 0,
            productNumber: 'SKU-401245',
            vendorNumber: 'VENDOR-002',
            currencyCode: 'USD',
            rcvSellQty: 1,
            rcvDate: '2026-05-02',
            dateCreated: '2026-05-02'
          }
        ]
      }),
      expectedStatus: 200,
      validate(body) {
        assert(body && body.businessKey === 'RCV-810000002', 'Expected receipt business key for session 810000002.');
        assert(body && body.status === 'CREATED', 'Expected receipt created payload.');
        assert(
          body && body.message === 'Receipt registered for org 1101, PO 1000002, vendor VENDOR-002, product SKU-401245.',
          'Expected receipt message to reflect vendor 002 payload.'
        );
        assert(body && body.traceId === 'smoke-trace-rcv-002', 'Expected receipt trace id echo.');
      }
    },
    {
      name: 'baseline 200 when receipts create body is incomplete',
      method: 'POST',
      path: '/mms/receipts',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        header: {
          receivingSessionId: 999
        }
      }),
      expectedStatus: 200,
      validate(body) {
        assert(body && body.source === 'baseline-generated', 'Expected incomplete receipt body to fall back to baseline mapping.');
        assert(body && body.operationId === 'postReceipts', 'Expected baseline postReceipts operation payload.');
      }
    },
    {
      name: 'manual 201 when sales transaction create matches structured payload',
      method: 'POST',
      path: '/mms/sales/transactions',
      headers: {
        'Content-Type': 'application/json',
        'X-B3-TraceId': 'smoke-trace-sales-201'
      },
      body: JSON.stringify({
        header: {
          transSession: 202604200456,
          transUser: 'EMP-2098',
          transBatchDate: '2026-04-20',
          transSource: 'POS.REG03',
          transStatus: 'S',
          transAudited: 'F'
        },
        lines: [
          {
            transSession: 202604200456,
            transSequence: 1,
            transDate: '2026-04-20',
            transCurrCode: 'USD',
            transOrgLvlNumber: 12,
            transPrdLvlNumber: 'SKU-300789',
            transQty: 1,
            transRetl: 615.99,
            transVat: 66.0,
            transExtRetl: 615.99,
            transExtVat: 66.0,
            transRef: 'TXN-20260420-000456'
          }
        ]
      }),
      expectedStatus: 201,
      validate(body) {
        assert(body && body.businessKey === 'TXN-20260420-000456', 'Expected sales transaction business key from transRef.');
        assert(body && body.status === 'CREATED', 'Expected sales transaction created payload.');
        assert(
          body && body.message === 'Sales transaction TXN-20260420-000456 registered for org 12, product SKU-300789, qty 1, amount 615.99 USD.',
          'Expected sales transaction message to reflect the request payload.'
        );
        assert(body && body.traceId === 'smoke-trace-sales-201', 'Expected sales transaction trace id echo.');
      }
    },
    {
      name: 'baseline 201 when sales transaction create body is incomplete',
      method: 'POST',
      path: '/mms/sales/transactions',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        header: {
          transSession: 202604200999
        }
      }),
      expectedStatus: 201,
      validate(body) {
        assert(
          body && body.source === 'baseline-generated',
          'Expected incomplete sales transaction body to fall back to baseline mapping.'
        );
        assert(
          body && body.operationId === 'postSalesTransactions',
          'Expected baseline postSalesTransactions operation payload.'
        );
      }
    },
    {
      name: 'baseline 200 for case pack search',
      method: 'POST',
      path: '/mms/case-packs/search',
      headers: {
        'Content-Type': 'application/json',
        'X-country': 'SV'
      },
      body: JSON.stringify({
        organizationNumbers: ['100']
      }),
      expectedStatus: 200,
      validate(body) {
        assert(body && Array.isArray(body.items), 'Expected items array in search response.');
      }
    },
    {
      name: 'manual 200 for vendor search with Indufom inside a longer vendor list',
      method: 'POST',
      path: '/mms/vendors/search',
      headers: {
        'Content-Type': 'application/json',
        'X-country': 'SV'
      },
      body: JSON.stringify({
        vendorNumbers: ['VEND-OTHER-9999', 'VEND-FURN-2201', 'VEND-UNUSED-1000'],
        page: 1,
        pageSize: 20
      }),
      expectedStatus: 200,
      validate(body) {
        assert(body && body.totalCount === 1, 'Expected a single vendor match for Indufom.');
        assert(body && body.page === 1, 'Expected vendor search to echo the requested page.');
        assert(body && body.pageSize === 20, 'Expected vendor search to echo the requested page size.');
        assert(
          body && Array.isArray(body.items) && body.items.length === 1,
          'Expected vendor search to return a single vendor item.'
        );
        assert(
          body && body.items[0] && body.items[0].core && body.items[0].core.vendorNumber === 'VEND-FURN-2201',
          'Expected vendor search to return the Indufom vendor number.'
        );
        assert(
          body && body.items[0] && body.items[0].core && body.items[0].core.vendorName === 'Indufom',
          'Expected vendor search to return the Indufom vendor name.'
        );
        assert(
          body && body.items[0] && body.items[0].core && body.items[0].core.vpcPrdvpcFlag === 'T',
          'Expected Indufom to be flagged as a merchandise manufacturer.'
        );
        assert(
          body && Array.isArray(body.items[0].addresses) && body.items[0].addresses.length >= 2,
          'Expected Indufom to include headquarters and ship point addresses.'
        );
      }
    },
    {
      name: 'manual 200 for known country',
      path: '/mms/catalogs/countries/SV',
      headers: {
        'X-country': 'SV'
      },
      expectedStatus: 200,
      validate(body) {
        assert(body && body.code === 'SV', 'Expected country code SV.');
      }
    },
    {
      name: 'manual 404 for unknown country',
      path: '/mms/catalogs/countries/XX',
      headers: {
        'X-country': 'SV'
      },
      expectedStatus: 404,
      validate(body) {
        assert(body && body.code === 'NOT_FOUND', 'Expected NOT_FOUND payload.');
      }
    },
    {
      name: 'manual 404 for sales transaction TXN-20260420-000456',
      path: '/mms/sales/transactions/TXN-20260420-000456',
      headers: {
        'X-country': 'SV',
        'X-B3-TraceId': 'smoke-trace-sales-404'
      },
      expectedStatus: 404,
      validate(body) {
        assert(body && body.code === 'NOT_FOUND', 'Expected sales transaction NOT_FOUND payload.');
        assert(
          body && body.path === '/mms/sales/transactions/TXN-20260420-000456',
          'Expected error payload path to echo the requested sales transaction.'
        );
      }
    }
  ];

  let executed = 0;

  for (const testCase of tests) {
    const { response, text, parsedBody } = await requestJson(testCase, baseUrl);
    assert(
      response.status === testCase.expectedStatus,
      `${testCase.name}: expected HTTP ${testCase.expectedStatus}, received HTTP ${response.status}. Body: ${text}`
    );

    if (typeof testCase.validate === 'function') {
      testCase.validate(parsedBody, response, text);
    }

    executed += 1;
    console.log(`OK ${response.status} - ${testCase.name}`);
  }

  console.log(`Smoke test completed successfully against ${baseUrl}. Executed ${executed} checks.`);
}

main().catch((error) => {
  if (error.cause) {
    console.error(`Smoke test failed: ${error.message}`);
    console.error(`Cause: ${error.cause.message}`);
  } else {
    console.error(`Smoke test failed: ${error.message}`);
  }

  process.exit(1);
});
