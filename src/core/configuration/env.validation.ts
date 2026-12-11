import { z } from 'zod';

const boolFromString = z
  .string()
  .transform((v) => v.toLowerCase() === 'true')
  .pipe(z.boolean());

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  API_BASE_PATH: z.string().min(1).default('/api/v1'),

  FRONTEND_ORIGINS: z.string().min(1),
  PORTAL_USER_ORIGIN: z.string().min(1),
  PORTAL_ADMIN_ORIGIN: z.string().min(1),
  // Organization a self-registering patient joins when the request names none.
  PATIENT_DEFAULT_ORGANIZATION_CODE: z.string().default('DERMAHEALTH'),
  APP_PUBLIC_URL: z.string().url(),
  REQUEST_BODY_LIMIT: z
    .string()
    .regex(/^\d+(?:kb|mb)$/i)
    .default('1mb'),
  DOCS_USER: z.string().optional(),
  DOCS_PASSWORD: z.string().optional(),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  RATE_LIMIT_TTL_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),

  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),

  ACCESS_TOKEN_PRIVATE_KEY: z.string().min(1),
  ACCESS_TOKEN_PUBLIC_KEY: z.string().min(1),
  ACCESS_TOKEN_TTL: z.string().min(1).default('10m'),
  REFRESH_TOKEN_TTL: z.string().min(1).default('30d'),
  REFRESH_TOKEN_TTL_NOT_REMEMBERED: z.string().min(1).default('24h'),
  COOKIE_DOMAIN: z.string().optional().default(''),
  COOKIE_SECURE: boolFromString.default('false'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),

  PASSWORD_PEPPER: z.string().min(1),
  FIELD_ENCRYPTION_KEY: z.string().min(1),

  S3_ENDPOINT: z.string().optional(),
  S3_PUBLIC_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: boolFromString.optional().default('true'),
  LOCAL_STORAGE_PATH: z.string().min(1).default('/app/storage'),

  MAIL_FROM: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),

  SMS_PROVIDER: z.string().default('disabled'),
  SMS_API_KEY: z.string().optional(),

  AI_PROVIDER: z.string().default('deterministic'),
  AI_MODEL_VERSION: z.string().default('derma-vision-2.4.0'),
  AI_API_KEY: z.string().optional(),
  AI_SERVICE_URL: z.string().url().default('http://localhost:8000'),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().max(120_000).default(30_000),
  // Background 3D reconstruction jobs may take longer than interactive AI calls.
  LESION_3D_TIMEOUT_MS: z.coerce.number().int().positive().max(600_000).default(180_000),
  CHAT_IMAGE_RETENTION_DAYS: z.coerce.number().int().positive().max(3650).default(30),
  // Shown to patients in the chat header. Unset: no response time is promised.
  CHAT_EXPECTED_RESPONSE_HOURS: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.coerce.number().int().positive().max(720).optional(),
  ),
  // Video calls. Off unless switched on with a complete LiveKit configuration.
  MEETINGS_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  // WebSocket address the browser connects to (ws:// locally, wss:// in production).
  LIVEKIT_URL: z.string().default(''),
  // HTTP address this server calls; derived from LIVEKIT_URL when empty.
  LIVEKIT_API_URL: z.string().default(''),
  LIVEKIT_API_KEY: z.string().default(''),
  LIVEKIT_API_SECRET: z.string().default(''),
  // Dictating a visit conclusion. Off unless all of the token and the Gemini key are set.
  ASR_URL: z.string().url().default('http://127.0.0.1:8010'),
  ASR_API_TOKEN: z.string().default(''),
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  // Voice typing in internal chat. Opt-in, so deploying the code never starts GPU work by
  // itself; also needs ASR_API_TOKEN. Nothing goes to Gemini.
  CHAT_VOICE_ENABLED: z.enum(['true', 'false']).default('false'),
  SELF_SKIN_IMAGE_RETENTION_DAYS: z.coerce.number().int().positive().max(3650).default(30),
  // How long an unfinished request holds its Idempotency-Key before it is presumed dead.
  IDEMPOTENCY_IN_PROGRESS_TTL_MS: z.coerce.number().int().positive().default(180_000),
  // How long a record (and a replayable response) lives: ordinary and clinical routes.
  IDEMPOTENCY_TTL_MS: z.coerce.number().int().positive().default(86_400_000),
  IDEMPOTENCY_CLINICAL_TTL_MS: z.coerce.number().int().positive().default(604_800_000),
  // Demo only: gives ONE super administrator account every staff right on the admin portal.
  DEMO_SUPER_ADMIN_FULL_ACCESS: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  DEMO_SUPER_ADMIN_EMAIL: z.string().email().or(z.literal('')).default(''),
  AI_MAX_RESPONSE_BYTES: z.coerce.number().int().positive().max(20_000_000).default(5_000_000),

  /** Selects which ImageAnalysisAdapter backs lesion-comparison image analysis.
   * 'real' (default) calls the self-hosted AI service via
   * RealImageAnalysisAdapter for every real patient. 'demo' additionally
   * requires the seeded demo lesion AND the derma_timeline_demo_analysis
   * feature flag — see DemoImageAnalysisAdapter. 'unavailable' disables
   * automated image analysis entirely (clinical-data-only comparisons). */
  DERMA_TIMELINE_ANALYSIS_ADAPTER: z.enum(['unavailable', 'demo', 'real']).default('real'),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  SENTRY_DSN: z.string().optional(),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
});

export type EnvConfig = z.infer<typeof envSchema>;

function assertValidMeetingConfig(
  env: { LIVEKIT_URL: string; LIVEKIT_API_KEY: string; LIVEKIT_API_SECRET: string },
  isProduction: boolean,
): void {
  const fail = (reason: string): never => {
    throw new Error(`Invalid environment configuration: ${reason}`);
  };
  if (!/^wss?:\/\/[^/\s]+\/?$/.test(env.LIVEKIT_URL)) {
    fail('LIVEKIT_URL must be a ws:// or wss:// address when MEETINGS_ENABLED=true');
  }
  if (!env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) {
    fail('LIVEKIT_API_KEY and LIVEKIT_API_SECRET are required when MEETINGS_ENABLED=true');
  }
  if (isProduction && !env.LIVEKIT_URL.startsWith('wss://')) {
    fail('LIVEKIT_URL must use wss:// in production');
  }
  if (isProduction && env.LIVEKIT_API_SECRET.length < 32) {
    fail('LIVEKIT_API_SECRET must be at least 32 characters in production');
  }
}

function assertValidOrigin(name: string, origin: string, isProduction: boolean): void {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    throw new Error(`Invalid environment configuration: ${name} contains invalid URL: ${origin}`);
  }
  if (url.origin !== origin || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error(`Invalid environment configuration: ${name} must contain origins only: ${origin}`);
  }
  if (isProduction && url.protocol !== 'https:') {
    throw new Error(
      `Invalid environment configuration: production origin in ${name} must use HTTPS: ${origin}`,
    );
  }
}

function assertValidPortalOrigins(
  env: Pick<EnvConfig, 'PORTAL_USER_ORIGIN' | 'PORTAL_ADMIN_ORIGIN'>,
  frontendOrigins: readonly string[],
  isProduction: boolean,
): void {
  const portals = {
    PORTAL_USER_ORIGIN: env.PORTAL_USER_ORIGIN,
    PORTAL_ADMIN_ORIGIN: env.PORTAL_ADMIN_ORIGIN,
  };
  for (const [name, origin] of Object.entries(portals)) {
    assertValidOrigin(name, origin, isProduction);
    if (!frontendOrigins.includes(origin)) {
      throw new Error(`Invalid environment configuration: ${name} must also be listed in FRONTEND_ORIGINS`);
    }
  }
  if (env.PORTAL_USER_ORIGIN === env.PORTAL_ADMIN_ORIGIN) {
    throw new Error(
      'Invalid environment configuration: PORTAL_USER_ORIGIN and PORTAL_ADMIN_ORIGIN must differ',
    );
  }
}

export function validateEnv(raw: Record<string, unknown>): EnvConfig {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  const isProduction = parsed.data.NODE_ENV === 'production';
  const origins = parsed.data.FRONTEND_ORIGINS.split(',').map((origin) => origin.trim());
  for (const origin of origins) {
    assertValidOrigin('FRONTEND_ORIGINS', origin, isProduction);
  }
  assertValidPortalOrigins(parsed.data, origins, isProduction);
  if (parsed.data.DEMO_SUPER_ADMIN_FULL_ACCESS && !parsed.data.DEMO_SUPER_ADMIN_EMAIL) {
    throw new Error(
      'Invalid environment configuration: DEMO_SUPER_ADMIN_EMAIL is required when DEMO_SUPER_ADMIN_FULL_ACCESS=true',
    );
  }
  if (parsed.data.MEETINGS_ENABLED) {
    assertValidMeetingConfig(parsed.data, isProduction);
  }
  if (parsed.data.IDEMPOTENCY_IN_PROGRESS_TTL_MS <= parsed.data.AI_TIMEOUT_MS) {
    throw new Error(
      'Invalid environment configuration: IDEMPOTENCY_IN_PROGRESS_TTL_MS must be greater than AI_TIMEOUT_MS',
    );
  }
  if (parsed.data.COOKIE_DOMAIN) {
    throw new Error(
      'Invalid environment configuration: COOKIE_DOMAIN must not be set — refresh cookies are host-only so the two portals can never share a session.',
    );
  }
  if (parsed.data.COOKIE_SAME_SITE === 'none' && !parsed.data.COOKIE_SECURE) {
    throw new Error(
      'Invalid environment configuration: COOKIE_SECURE must be true when COOKIE_SAME_SITE=none',
    );
  }
  if (parsed.data.NODE_ENV === 'production' && !parsed.data.COOKIE_SECURE) {
    throw new Error(
      'Invalid environment configuration: COOKIE_SECURE must be true in production — the refresh_token cookie must never be sent over plain HTTP.',
    );
  }
  if (
    parsed.data.NODE_ENV === 'production' &&
    parsed.data.COOKIE_SAME_SITE !== 'strict'
  ) {
    throw new Error(
      'Invalid environment configuration: COOKIE_SAME_SITE must be strict in production for the refresh-token cookie.',
    );
  }
  if (
    parsed.data.NODE_ENV === 'production' &&
    parsed.data.DERMA_TIMELINE_ANALYSIS_ADAPTER === 'demo'
  ) {
    throw new Error(
      'Invalid environment configuration: DERMA_TIMELINE_ANALYSIS_ADAPTER=demo must never be forced in production — simulated analysis must stay confined to the seeded demo lesion.',
    );
  }
  for (const name of ['IDEMPOTENCY_TTL_MS', 'IDEMPOTENCY_CLINICAL_TTL_MS'] as const) {
    if (parsed.data[name] <= parsed.data.IDEMPOTENCY_IN_PROGRESS_TTL_MS) {
      throw new Error(
        `Invalid environment configuration: ${name} must be greater than IDEMPOTENCY_IN_PROGRESS_TTL_MS`,
      );
    }
  }
  return parsed.data;
}
