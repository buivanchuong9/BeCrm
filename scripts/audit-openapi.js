'use strict';

const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const document = JSON.parse(readFileSync(join(root, 'docs/openapi.json'), 'utf8'));
const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const methods = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head'];
const failures = [];
const operationIds = new Map();
let operationCount = 0;
let genericSuccessCount = 0;

function visit(value, location) {
  if (!value || typeof value !== 'object') return;
  if (typeof value.$ref === 'string' && value.$ref.startsWith('#/')) {
    const resolved = value.$ref
      .slice(2)
      .split('/')
      .reduce((current, segment) => current?.[segment], document);
    if (resolved === undefined) failures.push(`${location}: unresolved ref ${value.$ref}`);
  }
  for (const [key, child] of Object.entries(value)) visit(child, `${location}.${key}`);
}

if (document.info.version !== packageJson.version) {
  failures.push(
    `OpenAPI version ${document.info.version} != package version ${packageJson.version}`,
  );
}

for (const [path, pathItem] of Object.entries(document.paths)) {
  for (const method of methods) {
    const operation = pathItem[method];
    if (!operation) continue;
    operationCount += 1;
    if (!operation.operationId)
      failures.push(`${method.toUpperCase()} ${path}: missing operationId`);
    const previous = operationIds.get(operation.operationId);
    if (previous)
      failures.push(
        `duplicate operationId ${operation.operationId}: ${previous}, ${method.toUpperCase()} ${path}`,
      );
    operationIds.set(operation.operationId, `${method.toUpperCase()} ${path}`);

    const declaredPathParams = new Set(
      [...(pathItem.parameters ?? []), ...(operation.parameters ?? [])]
        .filter((parameter) => parameter.in === 'path')
        .map((parameter) => parameter.name),
    );
    const actualPathParams = [...path.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]);
    for (const parameter of actualPathParams) {
      if (!declaredPathParams.has(parameter)) {
        failures.push(`${method.toUpperCase()} ${path}: undocumented path parameter ${parameter}`);
      }
    }

    // Mỗi endpoint chỉ liệt kê lỗi nó THỰC SỰ có thể trả (sinh từ scripts/generate-error-docs.ts),
    // không còn ép mọi endpoint mang cùng một danh sách lỗi chung.
    const label = `${method.toUpperCase()} ${path}`;
    const errorStatuses = Object.keys(operation.responses ?? {}).filter(
      (status) => Number(status) >= 400 && operation.responses[status]?.content,
    );
    if (!errorStatuses.includes('500')) failures.push(`${label}: missing 500 response`);
    for (const status of errorStatuses) {
      const media = operation.responses[status].content['application/json'];
      const examples = Object.entries(media?.examples ?? {});
      if (examples.length === 0) failures.push(`${label}: ${status} has no error examples`);
      for (const [code, example] of examples) {
        const value = example.value ?? {};
        if (value.code !== code) failures.push(`${label}: ${status} example key ${code} != code ${value.code}`);
        if (value.statusCode !== Number(status))
          failures.push(`${label}: ${status} example has statusCode ${value.statusCode}`);
        if (!/[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(value.message ?? ''))
          failures.push(`${label}: ${status} ${code} message is not Vietnamese`);
        if (!/^[A-Z][A-Z0-9_]+$/.test(code)) failures.push(`${label}: invalid error code ${code}`);
      }
    }
    if (operation['x-success-schema'] === 'generic-fallback') genericSuccessCount += 1;
  }
}

const registration = document.components?.schemas?.CreateAccountRequest;
if (!registration?.properties?.displayName || !registration?.properties?.name?.deprecated) {
  failures.push('CreateAccountRequest must expose displayName and deprecated name alias');
}
const registrationOperation = document.paths?.['/api/v1/auth/registrations']?.post;
if (!registrationOperation?.responses?.['201']?.content?.['application/json']?.schema) {
  failures.push('registration 201 response schema is missing');
}

const login = document.components?.schemas?.CreateSessionRequest;
if (
  login?.properties?.rememberMe?.type !== 'boolean' ||
  login.properties.rememberMe.default !== false ||
  login.required?.includes('rememberMe')
) {
  failures.push('CreateSessionRequest.rememberMe must be documented as optional with a default');
}

for (const legacyPath of [
  '/api/v1/auth/login',
  '/api/v1/auth/refresh',
  '/api/v1/auth/logout',
  '/api/v1/auth/me',
]) {
  if (document.paths?.[legacyPath])
    failures.push(`legacy duplicate route still exposed: ${legacyPath}`);
}

for (const canonicalPath of [
  '/api/v1/auth/sessions',
  '/api/v1/auth/session-refreshes',
  '/api/v1/auth/sessions/current',
  '/api/v1/me',
]) {
  if (!document.paths?.[canonicalPath])
    failures.push(`canonical auth route is missing: ${canonicalPath}`);
}

for (const [schemaName, expectedProperties] of Object.entries({
  ForgotPasswordRequest: ['email'],
  ResetPasswordRequest: ['token', 'newPassword'],
  MfaCodeRequest: ['code'],
})) {
  const schema = document.components?.schemas?.[schemaName];
  for (const property of expectedProperties) {
    if (!schema?.properties?.[property]) {
      failures.push(`${schemaName} must document request property ${property}`);
    }
  }
}

visit(document, 'openapi');

console.log(
  JSON.stringify(
    {
      version: document.info.version,
      paths: Object.keys(document.paths).length,
      operations: operationCount,
      duplicateOperationIds: failures.filter((item) => item.startsWith('duplicate operationId'))
        .length,
      unresolvedReferences: failures.filter((item) => item.includes('unresolved ref')).length,
      genericSuccessSchemas: genericSuccessCount,
      failures,
    },
    null,
    2,
  ),
);

if (failures.length > 0) process.exitCode = 1;
