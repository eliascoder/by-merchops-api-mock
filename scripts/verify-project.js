#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { getExpectedGeneratedFileName, getGeneratedPriority, loadOpenApiModel } = require('./lib/openapi-utils');

const projectRoot = path.resolve(__dirname, '..');
const requiredPaths = [
  path.join(projectRoot, 'openapi', 'swagger.yml'),
  path.join(projectRoot, 'wiremock', 'mappings'),
  path.join(projectRoot, 'wiremock', '__files'),
  path.join(projectRoot, 'Dockerfile'),
  path.join(projectRoot, 'docker-compose.yml'),
  path.join(projectRoot, 'docker-compose.deploy.yml'),
  path.join(projectRoot, 'scripts', 'dev.sh'),
  path.join(projectRoot, 'scripts', 'dev.ps1'),
  path.join(projectRoot, 'scripts', 'sample-calls.sh'),
  path.join(projectRoot, 'scripts', 'sample-calls.ps1'),
  path.join(projectRoot, 'scripts', 'smoke-test.js')
];

const requiredPriorityMappings = [
  'manual-accounting-entries-changes-lastsync-missing-400.json',
  'manual-accounting-entries-changes-lastsync-empty-400.json',
  'manual-accounting-entries-changes-200.json',
  'manual-annual-purchase-budgets-post-201.json',
  'manual-annual-purchase-budgets-post-400.json',
  'manual-annual-purchase-budgets-put-200.json',
  'manual-annual-purchase-budgets-put-400.json',
  'manual-annual-purchase-budgets-put-invalid-number-400.json',
  'manual-catalog-countries-get-known-200.json',
  'manual-catalog-countries-get-404.json',
  'manual-products-changes-lastsync-missing-400.json',
  'manual-products-changes-lastsync-empty-400.json',
  'manual-products-changes-200.json'
];

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function fileExists(filePath) {
  return fs.existsSync(filePath);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function assertStartsWithMmsPath(request, fileName, basePath) {
  const urlValue = request.urlPathTemplate || request.urlPath;
  assert(urlValue, `Mapping ${fileName} must define urlPath or urlPathTemplate.`);
  assert(
    urlValue.startsWith(`${basePath}/`) || urlValue === basePath,
    `Mapping ${fileName} must use the ${basePath} prefix.`
  );
}

function main() {
  for (const filePath of requiredPaths) {
    assert(fileExists(filePath), `Missing required resource: ${filePath}`);
  }

  const { basePath, operations } = loadOpenApiModel(projectRoot);
  const mappingsDir = path.join(projectRoot, 'wiremock', 'mappings');
  const filesDir = path.join(projectRoot, 'wiremock', '__files');
  const files = fs.readdirSync(mappingsDir);

  const generated = files.filter((file) => file.startsWith('generated__') && file.endsWith('.json'));
  const expectedGenerated = new Set(operations.map(getExpectedGeneratedFileName));

  assert(generated.length > 0, 'No generated baseline mappings were found.');

  const missingGenerated = [...expectedGenerated].filter((file) => !files.includes(file));
  const unexpectedGenerated = generated.filter((file) => !expectedGenerated.has(file));

  assert(missingGenerated.length === 0, `Missing generated mappings: ${missingGenerated.join(', ')}`);
  assert(unexpectedGenerated.length === 0, `Unexpected generated mappings: ${unexpectedGenerated.join(', ')}`);

  for (const mappingName of requiredPriorityMappings) {
    assert(files.includes(mappingName), `Missing priority mapping: ${mappingName}`);
  }

  const accountingMapping = readJson(path.join(mappingsDir, 'manual-accounting-entries-changes-200.json'));
  assert(
    accountingMapping.request.urlPath === '/mms/accounting/entries/changes',
    'The accounting changes mapping must expose /mms/accounting/entries/changes.'
  );

  const apbPutMapping = readJson(path.join(mappingsDir, 'manual-annual-purchase-budgets-put-200.json'));
  assert(
    apbPutMapping.request.urlPathTemplate === '/mms/annual-purchase-budgets/{purchaseBudgetNumber}',
    'The priority PUT mapping must use urlPathTemplate.'
  );

  const catalog404Mapping = readJson(path.join(mappingsDir, 'manual-catalog-countries-get-404.json'));
  assert(
    catalog404Mapping.response.status === 404,
    'The catalog 404 mapping must return HTTP 404.'
  );

  const productsChangesMapping = readJson(path.join(mappingsDir, 'manual-products-changes-200.json'));
  assert(
    productsChangesMapping.request.urlPath === '/mms/products/changes',
    'The products changes mapping must expose /mms/products/changes.'
  );

  for (const fileName of generated) {
    const mapping = readJson(path.join(mappingsDir, fileName));
    const operation = operations.find((candidate) => getExpectedGeneratedFileName(candidate) === fileName);
    assert(operation, `Generated mapping ${fileName} must correspond to an OpenAPI operation.`);
    assert(
      mapping.priority === getGeneratedPriority(operation),
      `Generated mapping ${fileName} must use priority ${getGeneratedPriority(operation)}.`
    );
    assertStartsWithMmsPath(mapping.request, fileName, basePath);
    assert(
      mapping.response && mapping.response.headers && mapping.response.headers['X-Mock-Source'] === 'baseline-generated',
      `Generated mapping ${fileName} must expose X-Mock-Source=baseline-generated.`
    );
    assert(
      Array.isArray(mapping.response.transformers) && mapping.response.transformers.includes('response-template'),
      `Generated mapping ${fileName} must enable the response-template transformer.`
    );
  }

  const manualMappings = files.filter((file) => file.startsWith('manual-') && file.endsWith('.json'));
  for (const fileName of manualMappings) {
    const mapping = readJson(path.join(mappingsDir, fileName));
    assertStartsWithMmsPath(mapping.request, fileName, basePath);

    if (mapping.response && mapping.response.bodyFileName) {
      const bodyFilePath = path.join(filesDir, mapping.response.bodyFileName);
      assert(fileExists(bodyFilePath), `Mapping ${fileName} references missing body file ${mapping.response.bodyFileName}.`);
    }

    assert(
      Array.isArray(mapping.response.transformers) && mapping.response.transformers.includes('response-template'),
      `Manual mapping ${fileName} must enable the response-template transformer.`
    );
  }

  const dockerfile = fs.readFileSync(path.join(projectRoot, 'Dockerfile'), 'utf8');
  assert(
    dockerfile.includes('--global-response-templating'),
    'Dockerfile must enable global response templating.'
  );
  assert(
    dockerfile.includes('COPY --chown=wiremock:wiremock wiremock/ /home/wiremock/'),
    'Dockerfile must copy the wiremock directory into /home/wiremock/.'
  );

  const composeLocal = fs.readFileSync(path.join(projectRoot, 'docker-compose.yml'), 'utf8');
  assert(
    composeLocal.includes('./wiremock:/home/wiremock'),
    'docker-compose.yml must mount ./wiremock into /home/wiremock for local development.'
  );

  const composeDeploy = fs.readFileSync(path.join(projectRoot, 'docker-compose.deploy.yml'), 'utf8');
  assert(
    !composeDeploy.includes('/home/wiremock'),
    'docker-compose.deploy.yml must run from the built image without a local bind mount.'
  );

  console.log(`OK: verified ${operations.length} OpenAPI operations, generated mappings, manual mappings, and Docker assets.`);
}

main();
