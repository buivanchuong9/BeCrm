import { readFileSync } from 'fs';
import { join } from 'path';
import { PortalOrigins } from '../security/portals';
import { EnvConfig } from './env.validation';

function packageVersion(): string {
  // Avoid a static JSON import outside src/: it changes TypeScript's inferred
  // rootDir and moves the production entrypoint from dist/main.js to
  // dist/src/main.js. The runtime image always copies package.json to /app.
  //
  // BUG FIX (production incident): this used to be
  // `join(__dirname, '../../package.json')`, which depended on this file's
  // exact nesting depth under dist/ (it was correct back when this file
  // lived at src/config/configuration.ts, two levels deep). The backend
  // refactor moved it to src/core/configuration/configuration.ts, one level
  // deeper, silently turning `../../` into `dist/package.json` instead of
  // the real `/app/package.json` -- ENOENT on every boot in the built Docker
  // image, invisible in this repo's tests because every test provides a
  // fake ConfigService and never exercises the real buildConfiguration()
  // path. process.cwd() is not tied to this file's location at all: `npm
  // run <script>` and a container's WORKDIR both put it at the app root
  // (where package.json actually lives), so this survives the file being
  // moved again.
  const path = join(process.cwd(), 'package.json');
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as { version: string };
  return parsed.version;
}

export function buildConfiguration(env: EnvConfig) {
  return {
    nodeEnv: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    port: env.PORT,
    apiBasePath: env.API_BASE_PATH,
    documentation: {
      version: packageVersion(),
      user: env.DOCS_USER,
      password: env.DOCS_PASSWORD,
    },
    frontendOrigins: env.FRONTEND_ORIGINS.split(',').map((origin) => origin.trim()),
    portalOrigins: {
      user: env.PORTAL_USER_ORIGIN,
      admin: env.PORTAL_ADMIN_ORIGIN,
    } satisfies PortalOrigins,
    patientDefaultOrganizationCode: env.PATIENT_DEFAULT_ORGANIZATION_CODE,
    appPublicUrl: env.APP_PUBLIC_URL,
    requestBodyLimit: env.REQUEST_BODY_LIMIT,
    trustProxyHops: env.TRUST_PROXY_HOPS,
    rateLimit: { ttlMs: env.RATE_LIMIT_TTL_MS, max: env.RATE_LIMIT_MAX },
    database: { url: env.DATABASE_URL },
    redis: { url: env.REDIS_URL },
    demoMode: {
      superAdminFullAccess: env.DEMO_SUPER_ADMIN_FULL_ACCESS,
      superAdminEmail: env.DEMO_SUPER_ADMIN_EMAIL.toLowerCase(),
    },
    idempotency: {
      inProgressTtlMs: env.IDEMPOTENCY_IN_PROGRESS_TTL_MS,
      ttlMs: env.IDEMPOTENCY_TTL_MS,
      clinicalTtlMs: env.IDEMPOTENCY_CLINICAL_TTL_MS,
    },
    auth: {
      accessTokenPrivateKey: env.ACCESS_TOKEN_PRIVATE_KEY.replace(/\\n/g, '\n'),
      accessTokenPublicKey: env.ACCESS_TOKEN_PUBLIC_KEY.replace(/\\n/g, '\n'),
      accessTokenTtl: env.ACCESS_TOKEN_TTL,
      refreshTokenTtl: env.REFRESH_TOKEN_TTL,
      refreshTokenTtlNotRemembered: env.REFRESH_TOKEN_TTL_NOT_REMEMBERED,
      cookieSecure: env.COOKIE_SECURE,
      cookieSameSite: env.COOKIE_SAME_SITE,
      passwordPepper: env.PASSWORD_PEPPER,
      fieldEncryptionKey: env.FIELD_ENCRYPTION_KEY,
    },
    storage: {
      endpoint: env.S3_ENDPOINT,
      publicEndpoint: env.S3_PUBLIC_ENDPOINT || env.S3_ENDPOINT,
      region: env.S3_REGION,
      bucket: env.S3_BUCKET,
      accessKey: env.S3_ACCESS_KEY,
      secretKey: env.S3_SECRET_KEY,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      localPath: env.LOCAL_STORAGE_PATH,
      publicUrl: env.APP_PUBLIC_URL.replace(/\/+$/, ''),
      signingSecret: env.FIELD_ENCRYPTION_KEY,
    },
    mail: {
      from: env.MAIL_FROM,
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      user: env.SMTP_USER,
      password: env.SMTP_PASSWORD,
    },
    sms: { provider: env.SMS_PROVIDER, apiKey: env.SMS_API_KEY },
    ai: {
      provider: env.AI_PROVIDER,
      modelVersion: env.AI_MODEL_VERSION,
      apiKey: env.AI_API_KEY,
      serviceUrl: env.AI_SERVICE_URL.replace(/\/+$/, ''),
      timeoutMs: env.AI_TIMEOUT_MS,
      lesion3dTimeoutMs: env.LESION_3D_TIMEOUT_MS,
      maxResponseBytes: env.AI_MAX_RESPONSE_BYTES,
      selfImageRetentionDays: env.SELF_SKIN_IMAGE_RETENTION_DAYS,
    },
    chat: {
      imageRetentionDays: env.CHAT_IMAGE_RETENTION_DAYS,
      expectedResponseHours: env.CHAT_EXPECTED_RESPONSE_HOURS ?? null,
    },
    meetings: {
      enabled: env.MEETINGS_ENABLED,
      livekitUrl: env.LIVEKIT_URL.replace(/\/+$/, ''),
      livekitApiUrl: (env.LIVEKIT_API_URL || env.LIVEKIT_URL.replace(/^ws/, 'http')).replace(
        /\/+$/,
        '',
      ),
      apiKey: env.LIVEKIT_API_KEY,
      apiSecret: env.LIVEKIT_API_SECRET,
    },
    dictation: {
      asrUrl: env.ASR_URL.replace(/\/+$/, ''),
      asrToken: env.ASR_API_TOKEN,
      geminiApiKey: env.GEMINI_API_KEY,
      geminiModel: env.GEMINI_MODEL,
    },
    chatVoice: {
      enabled: env.CHAT_VOICE_ENABLED === 'true',
    },
    logLevel: env.LOG_LEVEL,
    lesionTracking: {
      analysisAdapter: env.DERMA_TIMELINE_ANALYSIS_ADAPTER,
    },
  };
}

export type AppConfiguration = ReturnType<typeof buildConfiguration>;
