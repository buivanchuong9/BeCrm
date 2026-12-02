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
        '## Release 2.9.0',
        '',
        '### Vai trò Bác sĩ — API mới (tag `doctors`)',
        '',
        '- **NEW** `GET /api/v1/doctors/me/dashboard`: tổng quan bác sĩ (counts + ca chờ khám / chờ kết quả / chờ ký + lịch hẹn hôm nay). Thay cho việc FE tự gom từ `GET /encounters`. Hỗ trợ `ETag`/`If-None-Match`.',
        '- **NEW** `GET /api/v1/doctors/me/patients`: bệnh nhân của tôi (`scope=mine|organization`, `search`, `sort`, phân trang `{items,page,limit,total}`). Thay cho việc lọc `GET /patients` phía client.',
        '- **NEW** `GET /api/v1/doctors/me/appointments`: lịch hẹn của bác sĩ theo `date` hoặc `from`+`to`, `status`; kèm `patient` và `checkedIn`.',
        '- **NEW** `GET /api/v1/patients/{patientId}/clinical-summary`: tóm tắt trước khi khám (dị ứng, thuốc đang dùng, chẩn đoán gần nhất, lượt khám gần nhất, số tổn thương, AI chờ review).',
        '- Dữ liệu lấy theo token (không nhận `doctorId` từ client). `403` nếu không phải bác sĩ; `404` nếu bệnh nhân ngoài phạm vi phụ trách.',
        '',
        '### Chuẩn hóa lỗi toàn bộ API (không đổi cấu trúc phản hồi thành công)',
        '',
        '- **CHANGED** Mọi lỗi trả thêm `statusCode`, `timestamp`, `path` (tương thích ngược: `success`, `code`, `message`, `errors`, `requestId` giữ nguyên). `message` luôn là **tiếng Việt**; `code` là mã ổn định UPPER_SNAKE_CASE để FE rẽ nhánh, **không** phân tích `message`.',
        '- **CHANGED** Lỗi validation (`400`) trả `errors` theo từng field bằng tiếng Việt, vd. `{ "limit": "Giá trị phải nhỏ hơn hoặc bằng 100." }`; `message` nêu lỗi đầu tiên và số lỗi còn lại.',
        '- **CHANGED** `401` tách mã: `AUTH_UNAUTHORIZED` (không gửi token), `AUTH_TOKEN_EXPIRED` (hết hạn → gọi session-refresh), `AUTH_TOKEN_INVALID` (sai chữ ký). Trước đây tất cả là `AUTH_SESSION_EXPIRED`; vẫn là `401` nên luồng refresh/đăng xuất hiện có không đổi.',
        '- **CHANGED** `404` có mã riêng theo tài nguyên: `PATIENT_NOT_FOUND`, `ENCOUNTER_NOT_FOUND`, `USER_NOT_FOUND`, `APPOINTMENT_NOT_FOUND`, `MEDICAL_RECORD_NOT_FOUND`, `WORKFLOW_*_NOT_FOUND`, … và `ROUTE_NOT_FOUND` cho đường dẫn không tồn tại (trước đây đều là `RESOURCE_NOT_FOUND`).',
        '- **CHANGED** Trùng dữ liệu (`409`) dùng `DUPLICATE_RESOURCE` kèm tên field; lỗi CSDL không xác định là `500 DATABASE_ERROR`; mất kết nối CSDL là `503 DEPENDENCY_UNAVAILABLE`; JSON sai cú pháp là `400 INVALID_REQUEST_BODY`, body quá lớn là `413 PAYLOAD_TOO_LARGE`.',
        '- **FIXED** Một số lỗi validation trước đây trả nhầm `409`: tải file (mục đích/định dạng/thiếu file/fileHash), `cursor` không hợp lệ, ảnh tiến triển → nay `400 VALIDATION_ERROR` kèm field. Mật khẩu yếu khi kích hoạt lời mời / đặt lại mật khẩu trước đây trả `500` → nay `400` (`errors.password`). `MFA_INVALID_CODE`, `MFA_NOT_ENABLED` nay thống nhất `403`; mã check-in đã dùng là `422 QR_INVALID`.',
        '- **DOCS** Mỗi endpoint chỉ liệt kê các lỗi nó thực sự có thể trả (sinh tự động bằng cách lần theo đường gọi controller → service → policy), mỗi mã lỗi có mô tả tiếng Việt, ví dụ riêng và gợi ý xử lý cho FE. Xem `docs/error-codes.md` và `docs/error-coverage.md`.',
        '',
        '## Release 2.8.1',
        '',
        '- **NEW** `POST /api/v1/ai/skin-analysis-cases`: tối đa 3 ảnh, quality gate, Grad-CAM, abstention, aggregation và triage.',
        '- **NEW** `POST /api/v1/ai/skin-analysis-cases/{caseId}/review`: bác sĩ review kết quả AI.',
        '- **FIXED** `POST /api/v1/ai/skin-analysis`: chạy model qua GPU service và không trả tên nhãn khi mapping training chưa được xác minh.',
        '- **SAFETY** AI production bắt buộc CUDA; không fallback CPU và không coi probability/Grad-CAM là chẩn đoán.',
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
    required: ['success', 'statusCode', 'code', 'message', 'errors', 'requestId', 'timestamp', 'path'],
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
