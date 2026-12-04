import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { NextFunction, Request, Response, static as expressStatic } from 'express';
import { dirname } from 'path';
import { AppConfiguration } from '../configuration/configuration';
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
        '## Release 2.9.9',
        '- **NEW** `GET|POST /api/v1/owner/staff-roles` và `POST .../revocations`: cấp hoặc thu hồi vai trò nhân sự bằng mã xác thực của quản trị cấp cao.',
        '- **NEW** `POST /api/v1/staff-groups/{groupId}/avatar` (ảnh nhóm); danh sách và chi tiết nhóm trả `avatarUrl`; tin nhóm trả `senderId`.',
        '- **CHANGED** `GET /api/v1/practitioners` trả thêm `avatarUrl`; hội thoại chat trả `assignedStaff.avatarUrl` (`null` nếu chưa có ảnh).',
        '- **NEW** `POST /api/v1/staff-groups/{groupId}/members/{userId}/remove|unban|role|direct`.',
        '- **CHANGED** Chi tiết nhóm trả thêm `myRole`, `role`, `maxMembers`, `maxDeputies`, `banned`, `direct`; chỉ trưởng hoặc phó nhóm được mời.',
        '',
        '## Release 2.9.8',
        '- **CHANGED** `POST /api/v1/chat/conversations/{id}/attachments` nhận thêm PDF, DOCX, XLSX, PPTX; mỗi đính kèm có `kind`, `name`, `size`.',
        '- **NEW** `POST /api/v1/staff-groups/{groupId}/files?clientMessageId=` và `GET .../messages/{messageId}/file`.',
        '',
        '## Release 2.9.7',
        '- **NEW** `GET /api/v1/chat/unread`; `POST .../messages/{messageId}/pin` ở chat bệnh nhân và `staff-groups`.',
        '- **CHANGED** `GET .../messages` trả thêm `pinned`; gửi tin nhóm nhận `replyToId`, mỗi tin nhóm có `replyTo`.',
        '',
        '## Release 2.9.6',
        '- **NEW** `GET /api/v1/staff-groups/{groupId}/candidates`: danh sách đồng nghiệp để mời, kèm `avatarUrl`.',
        '- **CHANGED** Chat nhóm coi các tổ chức có mã chỉ khác chữ hoa/thường là một bệnh viện; thành viên nhóm có thêm `avatarUrl`.',
        '',
        '## Release 2.9.5',
        '',
        '- **NEW** Chat nhóm nội bộ cho nhân viên: tag `staff-groups`, đường dẫn `/api/v1/staff-groups`.',
        '',
        '## Release 2.9.4',
        '',
        '- **NEW** `POST /api/v1/chat/conversations/{id}/messages/{messageId}/reaction`.',
        '- **CHANGED** Gửi tin nhận thêm `replyToId`; mỗi tin có `replyTo`; `GET .../messages` có `reactions`.',
        '',
        '## Release 2.9.3',
        '',
        '- **CHANGED** Nhân viên được xem hội thoại thì trả lời được ngay, không cần `claim`. Người trả lời đầu tiên thành người phụ trách.',
        '- **NEW** `GET /api/v1/chat/conversations/{id}/events` (SSE) và `POST .../typing`.',
        '- **CHANGED** `GET .../messages` trả thêm `peerReadSeq` (đã xem đến đâu) và `peerOnline`.',
        '',
        '## Release 2.9.2',
        '',
        'Chat bệnh nhân ↔ phòng khám (chữ + ảnh), tag `chat`. Chưa có WebSocket, video, thông báo đẩy: client tự polling.',
        '',
        '- **NEW** Cổng bệnh nhân: `GET /api/v1/chat/my/clinics`, `GET|POST /api/v1/chat/my/conversations`.',
        '- **NEW** Cổng nhân viên: `GET /api/v1/chat/inbox`; `POST /api/v1/chat/conversations/{id}/claim|transfer|close|reopen`; `GET .../transfer-targets`.',
        '- **NEW** Cả hai cổng: `GET /api/v1/chat/conversations/{id}`, `GET|POST .../messages`, `POST .../read`, `POST .../attachments`, `GET|DELETE /api/v1/chat/attachments/{attachmentId}` (xem ảnh: thêm `/content`).',
        '- **NEW** Mã lỗi `CHAT_*`. Nhân viên phải nhận hội thoại trước khi trả lời; `super_administrator` luôn nhận `403`.',
        '',
        '## Release 2.9.1',
        '',
        '- **NEW** `GET /api/v1/me/permissions`: quyền đang có hiệu lực của người đang đăng nhập (mọi vai trò). `Cache-Control: no-store`.',
        '- **CHANGED** Cấp hoặc thu hồi quyền có hiệu lực ngay ở lần gọi kế tiếp (bỏ cache 5 phút).',
        '- **CHANGED** Các API nghiệp vụ (lịch hẹn, lượt khám, chẩn đoán, chỉ định, hồ sơ, hàng đợi, quy trình, đồng thuận, hồ sơ bệnh nhân) kiểm tra quyền ở từng lần gọi.',
        '- **CHANGED** Thiếu quyền trả `403` với `code: "PERMISSION_DENIED"` (trước đây là `AUTH_FORBIDDEN`).',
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
