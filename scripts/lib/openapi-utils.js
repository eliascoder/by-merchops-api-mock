const fs = require('fs');
const path = require('path');

const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options']);

function readFileSafe(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required file: ${filePath}`);
  }

  return fs.readFileSync(filePath, 'utf8');
}

function cleanupYamlScalar(value) {
  return value.trim().replace(/^['"]|['"]$/g, '');
}

function getServerBasePath(yaml) {
  const match = yaml.match(/^\s*-\s*url:\s*(.+)$/m);
  if (!match) return '';

  const rawValue = cleanupYamlScalar(match[1]);

  try {
    const url = new URL(rawValue);
    return url.pathname === '/' ? '' : url.pathname.replace(/\/$/, '');
  } catch {
    return '';
  }
}

function inferResponsesByMethod(method) {
  const upperMethod = method.toUpperCase();

  if (upperMethod === 'POST') return [201, 400];
  if (upperMethod === 'DELETE') return [204, 404];

  return [200, 400];
}

function pickPreferredStatus(method, statuses) {
  const orderedCandidates = method === 'post'
    ? [201, 202, 200, 204]
    : method === 'delete'
      ? [204, 200, 202]
      : [200, 204, 202, 201];

  for (const candidate of orderedCandidates) {
    if (statuses.includes(candidate)) {
      return candidate;
    }
  }

  return statuses[0] || 200;
}

function parseOperation(apiPath, method, block) {
  const summaryMatch = block.match(/^\s{6}summary:\s*(.+)$/m);
  const operationIdMatch = block.match(/^\s{6}operationId:\s*(.+)$/m);
  const statusMatches = [...block.matchAll(/^\s{8}'?(\d{3})'?:\s*$/gm)].map((match) => Number(match[1]));
  const responseStatuses = statusMatches.length > 0 ? statusMatches : inferResponsesByMethod(method);

  return {
    path: apiPath,
    method,
    summary: summaryMatch ? cleanupYamlScalar(summaryMatch[1]) : `${method.toUpperCase()} ${apiPath}`,
    operationId: operationIdMatch ? cleanupYamlScalar(operationIdMatch[1]) : null,
    responseStatuses,
    preferredStatus: pickPreferredStatus(method, responseStatuses)
  };
}

function extractOperations(yaml) {
  const lines = yaml.split(/\r?\n/);
  const operations = [];
  let inPaths = false;
  let currentPath = null;
  let currentMethod = null;
  let currentMethodStart = -1;

  const flushMethod = (endIndex) => {
    if (!currentPath || !currentMethod || currentMethodStart === -1) return;

    const blockLines = lines.slice(currentMethodStart, endIndex);
    operations.push(parseOperation(currentPath, currentMethod, blockLines.join('\n')));
    currentMethod = null;
    currentMethodStart = -1;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (!inPaths) {
      if (/^paths:\s*$/.test(line)) {
        inPaths = true;
      }
      continue;
    }

    if (/^[A-Za-z]/.test(line) && !/^paths:\s*$/.test(line)) {
      flushMethod(index);
      break;
    }

    const pathMatch = line.match(/^  (\/[^:]+):\s*$/);
    if (pathMatch) {
      flushMethod(index);
      currentPath = pathMatch[1];
      continue;
    }

    const methodMatch = line.match(/^    (get|post|put|patch|delete|head|options):\s*$/);
    if (methodMatch && currentPath) {
      flushMethod(index);
      currentMethod = methodMatch[1];
      currentMethodStart = index;
    }
  }

  flushMethod(lines.length);
  return operations;
}

function sanitizeFileName(input) {
  return input
    .replace(/^\//, '')
    .replace(/[{}]/g, '')
    .replace(/[\/]+/g, '__')
    .replace(/[^A-Za-z0-9_\-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '') || 'root';
}

function pathParamsFromPath(apiPath) {
  return [...apiPath.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]);
}

function getExpectedGeneratedFileName(operation) {
  return `generated__${operation.method}__${sanitizeFileName(operation.path)}.json`;
}

function getGeneratedPriority(operation) {
  return 100 + (pathParamsFromPath(operation.path).length * 10);
}

function loadOpenApiModel(projectRoot) {
  const openApiPath = path.join(projectRoot, 'openapi', 'swagger.yml');
  const yaml = readFileSafe(openApiPath);
  const basePath = getServerBasePath(yaml);
  const operations = extractOperations(yaml);

  if (operations.length === 0) {
    throw new Error(`No operations found in ${openApiPath}`);
  }

  return {
    openApiPath,
    yaml,
    basePath,
    operations
  };
}

module.exports = {
  HTTP_METHODS,
  cleanupYamlScalar,
  extractOperations,
  getExpectedGeneratedFileName,
  getGeneratedPriority,
  getServerBasePath,
  inferResponsesByMethod,
  loadOpenApiModel,
  parseOperation,
  pathParamsFromPath,
  pickPreferredStatus,
  readFileSafe,
  sanitizeFileName
};
