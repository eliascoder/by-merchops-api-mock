#!/usr/bin/env node
/**
 * Baseline WireMock mapping generator.
 *
 * What it does:
 * - Reads openapi/swagger.yml.
 * - Extracts paths and HTTP methods without external dependencies.
 * - Generates one JSON mapping per operation inside wiremock/mappings.
 *
 * What it does not do:
 * - It does not fully model every domain schema.
 * - It does not overwrite manual mappings.
 */

const fs = require('fs');
const path = require('path');
const {
  getExpectedGeneratedFileName,
  getGeneratedPriority,
  loadOpenApiModel,
  pathParamsFromPath,
  sanitizeFileName
} = require('./lib/openapi-utils');

const projectRoot = path.resolve(__dirname, '..');
const mappingsDir = path.join(projectRoot, 'wiremock', 'mappings');

function titleFromPath(apiPath) {
  const clean = apiPath.replace(/[{}]/g, '');
  const parts = clean.split('/').filter(Boolean);
  return parts.map((part) => part.replace(/-/g, ' ')).join(' ');
}

function buildChangeFeedBody(base, operation) {
  return JSON.stringify({
    ...base,
    type: 'ChangeFeed',
    lastSyncApplied: '{{request.query.lastSync}}',
    nextSync: '2026-01-15T10:45:00Z',
    hasMore: false,
    count: 1,
    items: [
      {
        id: `${sanitizeFileName(operation.path).toUpperCase()}-001`,
        description: `Baseline change item for ${titleFromPath(operation.path)}`,
        changeType: 'UPDATED'
      }
    ]
  }, null, 2);
}

function buildSearchBody(base, operation) {
  return JSON.stringify({
    ...base,
    type: 'SearchResponse',
    page: 0,
    pageSize: 50,
    total: 1,
    hasMore: false,
    items: [
      {
        id: `${sanitizeFileName(operation.path).toUpperCase()}-001`,
        description: `Baseline search item for ${titleFromPath(operation.path)}`
      }
    ]
  }, null, 2);
}

function buildBody(operation, fullPath) {
  const upperMethod = operation.method.toUpperCase();
  const params = pathParamsFromPath(operation.path);
  const namedParams = Object.fromEntries(
    params.map((param) => [param, `{{request.path.${param}}}`])
  );

  const base = {
    mock: true,
    source: 'baseline-generated',
    operationId: operation.operationId || null,
    summary: operation.summary,
    method: upperMethod,
    path: fullPath
  };

  const looksLikeSearch = operation.path.endsWith('/search');
  const looksLikeChanges = operation.path.endsWith('/changes');
  const looksLikeSingleGet = upperMethod === 'GET' && params.length > 0;

  if (operation.preferredStatus === 204) {
    return '';
  }

  if (looksLikeChanges) {
    return buildChangeFeedBody(base, operation);
  }

  if (looksLikeSearch) {
    return buildSearchBody(base, operation);
  }

  if (upperMethod === 'POST') {
    return JSON.stringify({
      ...base,
      resource: titleFromPath(operation.path),
      status: 'CREATED',
      message: 'Resource created by baseline mapping.',
      id: "{{randomValue type='UUID'}}"
    }, null, 2);
  }

  if (upperMethod === 'PUT' || upperMethod === 'PATCH') {
    return JSON.stringify({
      ...base,
      resource: titleFromPath(operation.path),
      status: 'UPDATED',
      message: 'Resource updated by baseline mapping.',
      keys: namedParams
    }, null, 2);
  }

  if (looksLikeSingleGet) {
    return JSON.stringify({
      ...base,
      resource: titleFromPath(operation.path),
      keys: namedParams,
      status: 'FOUND'
    }, null, 2);
  }

  return JSON.stringify({
    ...base,
    message: 'Automatically generated baseline response.'
  }, null, 2);
}

function buildMapping(operation, basePath) {
  const fullPath = `${basePath}${operation.path}`.replace(/\/+/g, '/');
  const params = pathParamsFromPath(operation.path);
  const request = {
    method: operation.method.toUpperCase()
  };

  if (params.length > 0) {
    request.urlPathTemplate = fullPath;
  } else {
    request.urlPath = fullPath;
  }

  const body = buildBody(operation, fullPath);
  const response = {
    status: operation.preferredStatus,
    headers: {
      'Content-Type': 'application/json',
      'X-Mock-Source': 'baseline-generated',
      'X-Mock-Operation': operation.operationId || `${operation.method.toUpperCase()} ${operation.path}`
    },
    transformers: ['response-template']
  };

  if (operation.preferredStatus !== 204) {
    response.body = body;
  }

  return {
    name: `[baseline] ${operation.method.toUpperCase()} ${fullPath}`,
    priority: getGeneratedPriority(operation),
    request,
    response
  };
}

function removeOldGeneratedMappings() {
  if (!fs.existsSync(mappingsDir)) {
    fs.mkdirSync(mappingsDir, { recursive: true });
    return;
  }

  for (const file of fs.readdirSync(mappingsDir)) {
    if (file.startsWith('generated__') && file.endsWith('.json')) {
      fs.unlinkSync(path.join(mappingsDir, file));
    }
  }
}

function main() {
  const { basePath, operations } = loadOpenApiModel(projectRoot);

  removeOldGeneratedMappings();

  for (const operation of operations) {
    const fileName = getExpectedGeneratedFileName(operation);
    const mappingPath = path.join(mappingsDir, fileName);
    const mapping = buildMapping(operation, basePath);

    fs.writeFileSync(mappingPath, `${JSON.stringify(mapping, null, 2)}\n`, 'utf8');
  }

  console.log(`OK: generated ${operations.length} baseline mappings in ${mappingsDir}`);
}

main();
