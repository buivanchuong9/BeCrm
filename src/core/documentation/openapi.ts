import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { NextFunction, Request, Response, static as expressStatic } from 'express';
import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { existsSync } from 'fs';
import { dirname, join } from 'path';
import { AppConfiguration } from '../configuration/configuration';
import { DOCS_LOGIN_SCRIPT, renderDocsLoginPage } from './docs-login-page';
import { buildErrorResponses } from './error-documentation';

export const DOCUMENTATION_CACHE_CONTROL =
  'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0';

export interface OpenApiEndpoints {
  version: string;
  stableUiPath: string;
  stableJsonPath: string;
  versionedUiPath: string;
  versionedJsonPath: string;
}

interface HeaderWriter {
  setHeader(name: string, value: string): unknown;
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const LOGIN_ASSET_PATTERN = /^\/login-assets\/(bg-[1-4]\.jpg)$/;

function loginAssetDirectory(): string | undefined {
  return [join(process.cwd(), 'assets', 'docs-login'), join(__dirname, '../../../assets/docs-login')].find(
    (dir) => existsSync(dir),
  );
}

const DOCS_SESSION_COOKIE = 'docs_session';
const DOCS_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const DOCS_LOGIN_MAX_FAILURES = 8;
const DOCS_LOGIN_WINDOW_MS = 10 * 60 * 1000;

function signSession(password: string, expiresAt: number): string {
  const key = createHash('sha256').update(`docs-session:${password}`).digest();
  return createHmac('sha256', key).update(String(expiresAt)).digest('hex');
}

function createSessionToken(password: string): string {
  const expiresAt = Date.now() + DOCS_SESSION_TTL_MS;
  return `${expiresAt}.${signSession(password, expiresAt)}`;
}

function isValidSessionToken(password: string, token: unknown): boolean {
  if (typeof token !== 'string') return false;
  const [expRaw, sig] = token.split('.');
  const expiresAt = Number(expRaw);
  if (!sig || !Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  return safeEqual(sig, signSession(password, expiresAt));
}

// Gate for Swagger UI and the OpenAPI documents. Enabled only when
// DOCS_PASSWORD is set. Browsers get a branded login page and a signed
// 12-hour cookie; scripts (curl) can still send HTTP Basic credentials. If
// DOCS_USER is set the Basic username must match; otherwise any username works.
function registerDocumentationAuth(app: INestApplication): void {
  const config = app.get(ConfigService<AppConfiguration, true>);
  const { user, password, version } = config.get('documentation', { infer: true });
  if (!password) return;

  const failures = new Map<string, { count: number; resetAt: number }>();

  const isLocked = (ip: string): boolean => {
    const entry = failures.get(ip);
    if (!entry) return false;
    if (entry.resetAt < Date.now()) {
      failures.delete(ip);
      return false;
    }
    return entry.count >= DOCS_LOGIN_MAX_FAILURES;
  };
  const recordFailure = (ip: string): void => {
    const entry = failures.get(ip);
    if (!entry || entry.resetAt < Date.now()) {
      failures.set(ip, { count: 1, resetAt: Date.now() + DOCS_LOGIN_WINDOW_MS });
    } else {
      entry.count += 1;
    }
  };

  const hasBasicAuth = (req: Request): boolean => {
    const header = req.headers.authorization ?? '';
    if (!header.startsWith('Basic ')) return false;
    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    const idx = decoded.indexOf(':');
    return (
      idx >= 0 &&
      (!user || safeEqual(decoded.slice(0, idx), user)) &&
      safeEqual(decoded.slice(idx + 1), password)
    );
  };

  const login = (req: Request, res: Response): void => {
    setDocumentationNoCacheHeaders(res);
    const ip = req.ip ?? 'unknown';
    if (isLocked(ip)) {
      res.status(429).json({ message: 'Too many attempts' });
      return;
    }
    const submitted = (req.body as { password?: unknown } | undefined)?.password;
    if (typeof submitted !== 'string' || !safeEqual(submitted, password)) {
      recordFailure(ip);
      res.status(401).json({ message: 'Invalid password' });
      return;
    }
    failures.delete(ip);
    const https = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie(DOCS_SESSION_COOKIE, createSessionToken(password), {
      httpOnly: true,
      secure: https,
      sameSite: 'lax',
      path: '/api',
      maxAge: DOCS_SESSION_TTL_MS,
    });
    res.status(204).end();
  };

  const guard = (req: Request, res: Response, next: NextFunction): void => {
    if (req.method === 'POST' && req.baseUrl === '/api/docs' && req.path === '/login') {
      login(req, res);
      return;
    }
    // Login-page photos must load before sign-in. Whitelisted file names only.
    if (req.method === 'GET' && req.baseUrl === '/api/docs' && req.path === '/login-assets/login.js') {
      res.setHeader('Cache-Control', 'no-cache');
      res.type('application/javascript').send(DOCS_LOGIN_SCRIPT);
      return;
    }
    const asset = req.method === 'GET' ? LOGIN_ASSET_PATTERN.exec(req.path) : null;
    if (asset && req.baseUrl === '/api/docs') {
      const dir = loginAssetDirectory();
      if (!dir) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(asset[1], { root: dir }, (err) => {
        if (err && !res.headersSent) res.status(404).end();
      });
      return;
    }
    const cookies = req.cookies as Record<string, unknown> | undefined;
    if (isValidSessionToken(password, cookies?.[DOCS_SESSION_COOKIE]) || hasBasicAuth(req)) {
      next();
      return;
    }
    setDocumentationNoCacheHeaders(res);
    const wantsHtml = req.method === 'GET' && (req.headers.accept ?? '').includes('text/html');
    if (!wantsHtml) {
      res.status(401).json({ message: 'Authentication required' });
      return;
    }
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    );
    res.status(401).type('html').send(renderDocsLoginPage(version));
  };
  app.use('/api/docs', guard);
  app.use('/api/docs-json', guard);
  app.use('/api/docs-yaml', guard);
}

function documentationVersion(app: INestApplication): string {
  const config = app.get(ConfigService<AppConfiguration, true>);
  return config.get('documentation', { infer: true }).version;
}

function setDocumentationNoCacheHeaders(res: HeaderWriter): void {
  res.setHeader('Cache-Control', DOCUMENTATION_CACHE_CONTROL);
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

function noCacheDocumentation(_req: Request, res: Response, next: NextFunction): void {
  setDocumentationNoCacheHeaders(res);
  next();
}

function registerDocumentationNoCacheHeaders(app: INestApplication): void {
  // /api/docs covers the stable UI, its document, and every versioned URL.
  // Keep the two conventional sibling endpoints no-store as well.
  app.use('/api/docs', noCacheDocumentation);
  app.use('/api/docs-json', noCacheDocumentation);
  app.use('/api/docs-yaml', noCacheDocumentation);
}

function registerDocumentationStaticAssets(app: INestApplication, uiPath: string): void {
  const assetsPath = dirname(require.resolve('swagger-ui-dist/package.json'));
  const assets = expressStatic(assetsPath, {
    index: false,
    redirect: false,
    setHeaders: setDocumentationNoCacheHeaders,
  });

  // @nestjs/swagger's built-in express.static layer overwrites Cache-Control.
  // Serving the same pinned assets first lets us enforce no-cache headers while
  // its generated HTML and swagger-ui-init.js handlers continue to work.
  app.use(uiPath, assets);
}

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const version = documentationVersion(app);
  const swaggerConfig = new DocumentBuilder()
    .setTitle('DermaHealth Backend API')
    .setDescription(
      [
        'Clinic workflow backend: identity, scheduling, clinical, AI skin analysis, workflow, EMR, CRM.',
        '',
        '## Release 2.9.11',
        '',
        '**Cửa hàng cho bệnh nhân (đặt mua không cần lượt khám)**',
        '- **NEW** `GET /api/v1/store/products`: sản phẩm đang bán, có `available` chứ không kèm số tồn kho.',
        '- **NEW** `POST /api/v1/store/orders`: đặt mua, tối đa 30 dòng, mỗi dòng 1–99; giá do máy chủ tính, kho chỉ trừ khi nhà thuốc xác nhận.',
        '- **NEW** `GET /api/v1/store/orders`: 100 đơn đặt online gần nhất của chính mình, kể cả đơn theo phiếu khám.',
        '- **CHANGED** `ProductOrder.appointmentId` có thể là `null` (đơn từ cửa hàng).',
        '',
        '## Release 2.9.10',
        '',
        '**Tiến trình khám bệnh**',
        '- **NEW** `GET /api/v1/visits`, `GET /api/v1/visits/{appointmentId}`, `POST .../actions`, `POST .../attachments`, `GET .../attachments/{attachmentId}`.',
        '- **NEW** `POST /api/v1/visit-scans`: quét mã QR để mở phiếu khám.',
        '- **NEW** `GET /api/v1/visits/{appointmentId}/events`: luồng SSE báo phiếu khám thay đổi.',
        '- **NEW** `GET|POST /api/v1/clinic-rooms`, `PATCH .../{id}`; `GET|POST /api/v1/room-shifts`, `DELETE .../{id}`.',
        '- **CHANGED** `POST /api/v1/appointments` nhận thêm `reason`; đặt lịch xong có ngay phiếu khám và mã QR.',
        '- **CHANGED** Tiếp nhận được ở bất kỳ giờ nào trong ngày hẹn; mã check-in có hiệu lực cả ngày đó.',
        '- **CHANGED** Cơ sở đã xếp ca trực thì chỉ mở khung giờ đặt lịch trong ca của bác sĩ.',
        '',
        '**Nhà thuốc của phòng khám**',
        '- **NEW** `GET|POST /api/v1/products`, `PATCH .../{id}`, `POST .../{id}/image`; ảnh công khai ở `GET /api/v1/public/product-images/{file}`.',
        '- **NEW** `GET|PUT /api/v1/pharmacy/counter`, `GET /api/v1/pharmacy/visits`, `POST /api/v1/pharmacy/visit-scans`, `PUT .../suggestions`, `POST .../sales`.',
        '- **NEW** `POST /api/v1/visits/{appointmentId}/product-orders`, `GET /api/v1/product-orders`, `POST .../{id}/actions`.',
        '- **BREAKING** Ký phiếu là kết thúc lượt khám: bỏ trạng thái `awaiting_pharmacy`, thao tác `dispense`, `close_without_purchase`.',
        '- **BREAKING** Vai trò chỉ là `pharmacist` nhận `403` ở lượt khám, hồ sơ bệnh án và hàng đợi.',
        '',
        '**Chat nhóm nội bộ**',
        '- **NEW** `PATCH /api/v1/staff-groups/{groupId}`: trưởng hoặc phó nhóm đổi tên nhóm.',
        '- **NEW** `DELETE /api/v1/staff-groups/{groupId}` và `DELETE .../messages/{messageId}`.',
        '- **CHANGED** Tin nhóm có thêm `system` (thông báo của hệ thống, ví dụ đổi tên nhóm).',
        '',
        '**Chat bệnh nhân**',
        '- **CHANGED** `POST /api/v1/chat/my/conversations` nhận thêm `appointmentId`: mỗi lần khám một cuộc trò chuyện.',
        '- **NEW** `DELETE /api/v1/chat/conversations/{id}` và `DELETE .../messages/{messageId}`; `GET /api/v1/chat/my/hidden-appointments`.',
        '- **CHANGED** Lịch hẹn đã hủy thì không nhắn tin tiếp được.',
        '',
        '**Khác**',
        '- **CHANGED** Không được tự duyệt yêu cầu đổi gói hoặc mua lượt AI của chính mình (`403`).',
        '- **NEW** `GET /api/v1/owner/system-load`, `POST .../test`, `POST .../test/stop` (không chạy đo tải trên production).',
      ].join('\n'),
    )
    .setVersion(version)
    .addBearerAuth()
    .addCookieAuth('refresh_token')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  document.components ??= {};
  document.components.schemas ??= {};
  document.components.schemas.ApiErrorResponse = {
    type: 'object',
    required: [
      'success',
      'statusCode',
      'code',
      'message',
      'errors',
      'requestId',
      'timestamp',
      'path',
    ],
    properties: {
      success: { type: 'boolean', enum: [false] },
      statusCode: { type: 'integer', description: 'HTTP status thực tế của phản hồi.' },
      code: {
        type: 'string',
        description:
          'Mã lỗi ổn định (UPPER_SNAKE_CASE) để frontend rẽ nhánh xử lý. Không phân tích `message` để suy ra loại lỗi.',
      },
      message: {
        type: 'string',
        description: 'Giải thích tiếng Việt, có thể hiển thị trực tiếp cho người dùng.',
      },
      errors: {
        type: 'object',
        additionalProperties: { type: 'string' },
        description:
          'Lỗi theo từng field: { tênField: lýDo } (field lồng nhau dùng dấu chấm, vd. "items.0.qty"). Là {} khi lỗi không gắn với field.',
      },
      requestId: { type: 'string', format: 'uuid', description: 'Mã yêu cầu để tra log phía BE.' },
      timestamp: { type: 'string', format: 'date-time', description: 'Thời điểm lỗi (UTC).' },
      path: { type: 'string', description: 'Đường dẫn yêu cầu, không gồm query string.' },
    },
  };
  document.components.schemas.GenericSuccessEnvelope = {
    type: 'object',
    required: ['success', 'data', 'meta', 'requestId'],
    properties: {
      success: { type: 'boolean', enum: [true] },
      data: {},
      meta: { type: 'object', additionalProperties: true },
      requestId: { type: 'string', format: 'uuid' },
    },
    description:
      'Fallback envelope for legacy endpoints that do not yet expose a concrete response DTO.',
  };
  for (const [docPath, path] of Object.entries(document.paths)) {
    for (const operation of Object.values(path ?? {})) {
      if (!operation || typeof operation !== 'object' || !('responses' in operation)) continue;
      const responses = operation.responses as Record<string, unknown>;
      // A handler that also reads the header with @Headers() would list it twice
      // (header names are case-insensitive); keep the declared `Idempotency-Key`.
      const parameters = (operation as { parameters?: Array<{ name?: string; in?: string }> })
        .parameters;
      if (parameters?.some((p) => p.in === 'header' && p.name === 'Idempotency-Key')) {
        (operation as { parameters: typeof parameters }).parameters = parameters.filter(
          (p) => !(p.in === 'header' && p.name === 'idempotency-key'),
        );
      }
      const isPublic = (operation as { security?: unknown[] }).security?.length === 0;
      const errorResponses = buildErrorResponses(
        (operation as { operationId?: string }).operationId,
        docPath,
        isPublic,
      );
      for (const [status, response] of Object.entries(errorResponses)) {
        responses[status] ??= response;
      }
      for (const [status, rawResponse] of Object.entries(responses)) {
        if (!/^2\d\d$/.test(status) || status === '204' || !rawResponse) continue;
        const successResponse = rawResponse as {
          content?: Record<string, unknown>;
        };
        if (successResponse.content && Object.keys(successResponse.content).length > 0) continue;
        successResponse.content = {
          'application/json': {
            schema: { $ref: '#/components/schemas/GenericSuccessEnvelope' },
          },
        };
        (operation as Record<string, unknown>)['x-success-schema'] = 'generic-fallback';
      }
    }
  }
  return document;
}

export function configureOpenApi(app: INestApplication): OpenApiEndpoints {
  const version = documentationVersion(app);
  const stableUiPath = '/api/docs';
  const stableJsonPath = `${stableUiPath}/openapi.json`;
  const stableYamlPath = `${stableUiPath}/openapi.yaml`;
  const versionedUiPath = `${stableUiPath}/${version}`;
  const versionedJsonPath = `${versionedUiPath}/openapi.json`;
  const versionedYamlPath = `${versionedUiPath}/openapi.yaml`;
  const document = createOpenApiDocument(app);

  registerDocumentationAuth(app);
  registerDocumentationNoCacheHeaders(app);
  registerDocumentationStaticAssets(app, versionedUiPath);

  // Register the release-specific route first so its handlers take precedence
  // over the stable UI's broader /api/docs static-assets middleware.
  SwaggerModule.setup(versionedUiPath, app, document, {
    jsonDocumentUrl: versionedJsonPath,
    yamlDocumentUrl: versionedYamlPath,
    swaggerUrl: versionedJsonPath,
    customSiteTitle: `DermaHealth API ${version}`,
  });

  // This is the URL humans should bookmark. It serves the current release
  // directly instead of redirecting the browser to a version-specific path,
  // so every deployment updates the same link. All assets and the document
  // itself are no-store, preventing an older swagger-ui-init.js from sticking.
  registerDocumentationStaticAssets(app, stableUiPath);
  SwaggerModule.setup(stableUiPath, app, document, {
    jsonDocumentUrl: stableJsonPath,
    yamlDocumentUrl: stableYamlPath,
    swaggerUrl: stableJsonPath,
    customSiteTitle: `DermaHealth API ${version}`,
  });

  return { version, stableUiPath, stableJsonPath, versionedUiPath, versionedJsonPath };
}
