/**
 * Sinh `src/core/documentation/endpoint-errors.generated.ts`: danh sách lỗi THỰC TẾ
 * của từng endpoint, suy ra bằng cách lần theo đường gọi trong mã nguồn
 * (controller → service → policy/helper, tối đa MAX_DEPTH tầng) và gom mọi
 * `new *AppError(...)` có thể đạt tới, cộng với lỗi do guard/pipe/DTO của endpoint.
 *
 * Chạy:  npm run docs:errors
 * Không phải mọi nhánh đều chắc chắn xảy ra (đây là phân tích tĩnh), nhưng mọi mã
 * được liệt kê đều có một câu lệnh ném lỗi thật nằm trên đường gọi của endpoint.
 */
import * as ts from 'typescript';
import * as fs from 'fs';
import * as path from 'path';
import { ERROR_CATALOG } from '../src/core/errors/error-codes';
import { viMessageForConstraint } from '../src/core/http/validation-messages';

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'src/core/documentation/endpoint-errors.generated.ts');
const MAX_DEPTH = 6;

const cfgFile = ts.readConfigFile(path.join(ROOT, 'tsconfig.json'), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(cfgFile.config, ts.sys, ROOT);
const program = ts.createProgram(
  parsed.fileNames.filter((f) => f.includes('/src/') && !f.endsWith('.spec.ts')),
  { ...parsed.options, noEmit: true, incremental: false },
);
const checker = program.getTypeChecker();

const CLASS_STATUS: Record<string, number | undefined> = {
  NotFoundAppError: 404,
  ConflictAppError: 409,
  ForbiddenAppError: 403,
  UnauthorizedAppError: 401,
  ValidationAppError: 400,
  AppError: undefined,
};
const HTTP_STATUS: Record<string, number> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  PAYMENT_REQUIRED: 402,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  INTERNAL_SERVER_ERROR: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
};

export interface ThrowInfo {
  status: number;
  code: string;
  message?: string;
  fields?: Record<string, string>;
}
interface EndpointError extends ThrowInfo {
  source: 'service' | 'guard' | 'pipe' | 'dto' | 'global';
}

// ---------------------------------------------------------------- helpers
const isSrc = (n: ts.Node) => {
  const f = n.getSourceFile().fileName;
  return f.includes('/src/') && !f.includes('node_modules') && !f.endsWith('.d.ts');
};

function literalText(node: ts.Node | undefined): string | undefined {
  if (!node) return undefined;
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return (
      node.head.text +
      node.templateSpans.map((s) => '…' + s.literal.text).join('')
    );
  }
  return undefined;
}

function stringLiteralsOf(node: ts.Node | undefined): string[] {
  if (!node) return [];
  const direct = literalText(node);
  if (direct !== undefined) return [direct];
  if (ts.isConditionalExpression(node)) {
    return [...stringLiteralsOf(node.whenTrue), ...stringLiteralsOf(node.whenFalse)];
  }
  if (ts.isParenthesizedExpression(node)) return stringLiteralsOf(node.expression);
  const type = checker.getTypeAtLocation(node);
  const types = type.isUnion() ? type.types : [type];
  const lits = types.filter((t) => t.isStringLiteral()).map((t) => (t as ts.StringLiteralType).value);
  return lits;
}

function statusOf(node: ts.Node | undefined): number | undefined {
  if (!node) return undefined;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isPropertyAccessExpression(node) && node.expression.getText() === 'HttpStatus') {
    return HTTP_STATUS[node.name.text];
  }
  return undefined;
}

function objectProp(obj: ts.ObjectLiteralExpression, name: string): ts.Expression | undefined {
  for (const p of obj.properties) {
    if (ts.isPropertyAssignment(p) && p.name.getText() === name) return p.initializer;
  }
  return undefined;
}

function extractThrows(node: ts.NewExpression): ThrowInfo[] {
  const cls = node.expression.getText();
  if (!(cls in CLASS_STATUS)) return [];
  const args = node.arguments ?? [];
  const out: ThrowInfo[] = [];
  const add = (code: string, status: number | undefined, message?: string, fields?: Record<string, string>) => {
    const catalog = (ERROR_CATALOG as Record<string, { status: number } | undefined>)[code];
    out.push({ code, status: status ?? catalog?.status ?? 400, message, fields });
  };

  if (cls === 'NotFoundAppError') {
    const codes = args[1] ? stringLiteralsOf(args[1]) : ['RESOURCE_NOT_FOUND'];
    for (const c of codes) add(c, 404, literalText(args[0]));
    return out;
  }
  if (cls === 'ValidationAppError') {
    const fields: Record<string, string> = {};
    const arr = args[0];
    if (arr && ts.isArrayLiteralExpression(arr)) {
      for (const el of arr.elements) {
        if (!ts.isObjectLiteralExpression(el)) continue;
        const f = literalText(objectProp(el, 'field'));
        const m = literalText(objectProp(el, 'message'));
        if (f) fields[f.replace(/\.\d+\./g, '.0.')] = m ?? '';
      }
    }
    add('VALIDATION_ERROR', 400, literalText(args[1]), Object.keys(fields).length ? fields : undefined);
    return out;
  }
  const codes = stringLiteralsOf(args[0]);
  // AppError(code, message, status?) | Conflict/Forbidden/Unauthorized(code, message)
  const message = literalText(args[1]);
  const status = CLASS_STATUS[cls] ?? statusOf(args[2]);
  for (const c of codes) add(c === 'VALIDATION_FAILED' ? 'VALIDATION_ERROR' : c, status, message);
  if (codes.length === 0) unresolved.push(`${node.getSourceFile().fileName}:${node.getStart()}`);
  return out;
}

const unresolved: string[] = [];

// ---------------------------------------------------------------- call graph
interface FnInfo {
  throws: ThrowInfo[];
  callees: ts.Node[];
}
const fnCache = new Map<ts.Node, FnInfo>();

function declarationOf(expr: ts.CallExpression): ts.Node | undefined {
  let target: ts.Expression = expr.expression;
  let sym = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(target) ? target.name : target);
  if (!sym) return undefined;
  if (sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym);
  const decl = sym.valueDeclaration ?? sym.declarations?.[0];
  if (!decl || !isSrc(decl)) return undefined;
  if (
    ts.isMethodDeclaration(decl) ||
    ts.isFunctionDeclaration(decl) ||
    (ts.isVariableDeclaration(decl) && decl.initializer &&
      (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer)))
  ) {
    const body = ts.isVariableDeclaration(decl) ? (decl.initializer as ts.FunctionLikeDeclaration).body : decl.body;
    return body ? decl : undefined;
  }
  return undefined;
}

function infoOf(decl: ts.Node): FnInfo {
  const cached = fnCache.get(decl);
  if (cached) return cached;
  const info: FnInfo = { throws: [], callees: [] };
  fnCache.set(decl, info);
  const root = ts.isVariableDeclaration(decl) ? (decl.initializer as ts.Node) : decl;
  const visit = (n: ts.Node) => {
    if (ts.isNewExpression(n)) info.throws.push(...extractThrows(n));
    if (ts.isCallExpression(n)) {
      const d = declarationOf(n);
      if (d) info.callees.push(d);
    }
    ts.forEachChild(n, visit);
  };
  ts.forEachChild(root, visit);
  return info;
}

function reachableThrows(start: ts.Node): ThrowInfo[] {
  const seen = new Set<ts.Node>();
  const out: ThrowInfo[] = [];
  const walk = (d: ts.Node, depth: number) => {
    if (seen.has(d) || depth > MAX_DEPTH) return;
    seen.add(d);
    const info = infoOf(d);
    out.push(...info.throws);
    for (const c of info.callees) walk(c, depth + 1);
  };
  walk(start, 0);
  return out;
}

// ---------------------------------------------------------------- DTO fields
const CONSTRAINT_BY_DECORATOR: Record<string, string> = {
  IsString: 'isString',
  IsInt: 'isInt',
  IsNumber: 'isNumber',
  IsBoolean: 'isBoolean',
  IsUUID: 'isUuid',
  IsEmail: 'isEmail',
  IsIn: 'isIn',
  IsEnum: 'isEnum',
  Min: 'min',
  Max: 'max',
  MinLength: 'minLength',
  MaxLength: 'maxLength',
  IsDateString: 'isDateString',
  IsISO8601: 'isISO8601',
  IsArray: 'isArray',
  IsObject: 'isObject',
  IsNotEmpty: 'isNotEmpty',
  Matches: 'matches',
  ArrayMinSize: 'arrayMinSize',
  ArrayMaxSize: 'arrayMaxSize',
  IsUrl: 'isUrl',
};
const PRIORITY = ['min', 'max', 'isIn', 'isEnum', 'isUuid', 'isEmail', 'minLength', 'maxLength', 'isDateString', 'isISO8601', 'matches', 'isInt', 'isNumber', 'isBoolean', 'isArray', 'isString', 'isNotEmpty'];

function syntheticEnglish(constraint: string, args: readonly ts.Expression[]): string {
  const a0 = args[0]?.getText();
  switch (constraint) {
    case 'min':
      return `must not be less than ${a0}`;
    case 'max':
      return `must not be greater than ${a0}`;
    case 'minLength':
      return `must be longer than or equal to ${a0} characters`;
    case 'maxLength':
      return `must be shorter than or equal to ${a0} characters`;
    case 'isIn':
      return `must be one of the following values: ${(args[0] && ts.isArrayLiteralExpression(args[0]) ? args[0].elements.map((e) => literalText(e) ?? e.getText()).join(', ') : '…')}`;
    case 'arrayMinSize':
      return `must contain at least ${a0} elements`;
    case 'arrayMaxSize':
      return `must contain no more than ${a0} elements`;
    default:
      return '';
  }
}

function dtoFields(type: ts.Type): Record<string, string> | undefined {
  const candidates: Array<{ field: string; rank: number; message: string }> = [];
  for (const prop of checker.getPropertiesOfType(type)) {
    const decl = prop.valueDeclaration;
    if (!decl || !ts.isPropertyDeclaration(decl) || !isSrc(decl)) continue;
    const decorators = ts.canHaveDecorators(decl) ? ts.getDecorators(decl) ?? [] : [];
    const names = decorators.map((d) => {
      const e = d.expression;
      return ts.isCallExpression(e) ? e.expression.getText() : e.getText();
    });
    const optional = names.includes('IsOptional');
    let best: { constraint: string; rank: number; msg: string } | undefined;
    for (const d of decorators) {
      const e = d.expression;
      if (!ts.isCallExpression(e)) continue;
      const constraint = CONSTRAINT_BY_DECORATOR[e.expression.getText()];
      if (!constraint) continue;
      const rank = PRIORITY.indexOf(constraint);
      const msg = viMessageForConstraint(constraint, syntheticEnglish(constraint, e.arguments));
      if (!best || rank < best.rank) best = { constraint, rank, msg };
    }
    if (!best) continue;
    // Trường bắt buộc (không IsOptional) lên trước vì dễ gặp nhất.
    candidates.push({ field: prop.getName(), rank: (optional ? 100 : 0) + best.rank, message: best.msg });
  }
  if (candidates.length === 0) return undefined;
  candidates.sort((a, b) => a.rank - b.rank);
  return Object.fromEntries(candidates.slice(0, 3).map((c) => [c.field, c.message]));
}

// ---------------------------------------------------------------- controllers
interface Doc {
  module: string;
  method: string;
  path: string;
  errors: EndpointError[];
}
const result: Record<string, Doc> = {};
const HTTP_DECORATORS = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete']);

function decoratorsOf(node: ts.Node): ts.Decorator[] {
  return ts.canHaveDecorators(node) ? [...(ts.getDecorators(node) ?? [])] : [];
}
function decName(d: ts.Decorator): string {
  const e = d.expression;
  return ts.isCallExpression(e) ? e.expression.getText() : e.getText();
}
function decArgs(d: ts.Decorator): readonly ts.Expression[] {
  const e = d.expression;
  return ts.isCallExpression(e) ? e.arguments : [];
}

function pathOfController(cls: ts.ClassDeclaration): string {
  const d = decoratorsOf(cls).find((x) => decName(x) === 'Controller');
  const a = d && decArgs(d)[0];
  if (!a) return '';
  if (ts.isStringLiteralLike(a)) return a.text;
  if (ts.isObjectLiteralExpression(a)) return literalText(objectProp(a, 'path')) ?? '';
  return '';
}

function dedupe(errors: EndpointError[]): EndpointError[] {
  const map = new Map<string, EndpointError>();
  for (const e of errors) {
    const key = `${e.status}:${e.code}`;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, { ...e });
    } else {
      if (!prev.message && e.message) prev.message = e.message;
      if (e.fields) prev.fields = { ...(prev.fields ?? {}), ...e.fields };
      // Ưu tiên nguồn "service" (cụ thể nhất).
      if (e.source === 'service') prev.source = 'service';
    }
  }
  return [...map.values()].sort((a, b) => a.status - b.status || a.code.localeCompare(b.code));
}

function analyseController(cls: ts.ClassDeclaration) {
  const className = cls.name?.text;
  if (!className) return;
  const classDecs = decoratorsOf(cls);
  const classPublic = classDecs.some((d) => decName(d) === 'Public');
  const classRoles = classDecs.some((d) => ['Roles', 'RequirePermission'].includes(decName(d)));
  const basePath = pathOfController(cls);

  for (const member of cls.members) {
    if (!ts.isMethodDeclaration(member) || !member.name) continue;
    const decs = decoratorsOf(member);
    const http = decs.find((d) => HTTP_DECORATORS.has(decName(d)));
    if (!http) continue;
    const methodName = member.name.getText();
    const sub = decArgs(http)[0];
    const subPath = sub && ts.isStringLiteralLike(sub) ? sub.text : '';
    const errors: EndpointError[] = [];

    // --- Đường gọi nghiệp vụ
    for (const t of reachableThrows(member)) {
      errors.push({ ...t, source: 'service' });
    }

    // --- Guard: 401 / 403
    const isPublic = classPublic || decs.some((d) => decName(d) === 'Public');
    if (!isPublic) {
      for (const [code, msg] of [
        ['AUTH_UNAUTHORIZED', 'Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục.'],
        ['AUTH_TOKEN_EXPIRED', 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.'],
        ['AUTH_TOKEN_INVALID', 'Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại.'],
      ] as const) {
        errors.push({ status: 401, code, message: msg, source: 'guard' });
      }
    }
    const rolesDec = decs.find((d) => decName(d) === 'Roles');
    const permDec = decs.find((d) => decName(d) === 'RequirePermission');
    if (rolesDec || classDecs.some((d) => decName(d) === 'Roles')) {
      const d = rolesDec ?? classDecs.find((x) => decName(x) === 'Roles')!;
      const roles = decArgs(d).map((a) => literalText(a) ?? a.getText()).join(', ');
      errors.push({
        status: 403,
        code: 'AUTH_FORBIDDEN',
        message: `Thao tác này yêu cầu một trong các vai trò: ${roles}.`,
        source: 'guard',
      });
    }
    if (permDec || classDecs.some((d) => decName(d) === 'RequirePermission')) {
      const d = permDec ?? classDecs.find((x) => decName(x) === 'RequirePermission')!;
      const a = decArgs(d)[0];
      const perm = a ? (permissionValue(a) ?? literalText(a)) : undefined;
      errors.push({
        status: 403,
        code: 'AUTH_FORBIDDEN',
        message: `Thao tác này yêu cầu quyền "${perm ?? '…'}".`,
        source: 'guard',
      });
    }
    void classRoles;

    // --- Idempotency
    const idempotency = decs.find((d) => decName(d) === 'RequireIdempotencyKey');
    if (idempotency) {
      errors.push({ status: 400, code: 'IDEMPOTENCY_KEY_REQUIRED', source: 'guard' });
      errors.push({ status: 409, code: 'IDEMPOTENCY_IN_PROGRESS', source: 'guard' });
      // Multipart routes bind the key to the uploaded content and answer 422.
      errors.push(
        /multipart:\s*true/.test(idempotency.getText())
          ? { status: 422, code: 'IDEMPOTENCY_PAYLOAD_MISMATCH', source: 'guard' }
          : { status: 409, code: 'IDEMPOTENCY_KEY_REUSED', source: 'guard' },
      );
    }

    // --- Tham số: Body/Query DTO, Param + pipe
    for (const p of member.parameters) {
      const pDecs = decoratorsOf(p);
      const kind = pDecs.map(decName).find((n) => ['Body', 'Query', 'Param'].includes(n));
      if (!kind) continue;
      const dec = pDecs.find((d) => decName(d) === kind)!;
      const args = decArgs(dec);
      if (kind === 'Param') {
        const usesPipe = args.slice(1).some((a) => /Parse(UUID|Int|Bool|Enum)Pipe/.test(a.getText()));
        if (usesPipe) {
          errors.push({
            status: 400,
            code: 'INVALID_REQUEST_PARAMETER',
            fields: { [literalText(args[0]) ?? 'param']: 'Phải là mã định danh (UUID) hợp lệ.' },
            source: 'pipe',
          });
        }
        continue;
      }
      if (args.length > 0 && kind === 'Query') {
        // @Query('x') đơn lẻ: không có DTO, bỏ qua
        continue;
      }
      const type = checker.getTypeAtLocation(p);
      const fields = dtoFields(type);
      errors.push({
        status: 400,
        code: 'VALIDATION_ERROR',
        fields,
        message: fields
          ? `Dữ liệu gửi lên không hợp lệ: ${Object.keys(fields)[0]} — ${Object.values(fields)[0]}`
          : undefined,
        source: 'dto',
      });
    }

    // --- Toàn cục
    errors.push({ status: 429, code: 'RATE_LIMITED', source: 'global' });
    errors.push({ status: 500, code: 'INTERNAL_ERROR', source: 'global' });

    result[`${className}_${methodName}`] = {
      module: moduleOf(cls),
      method: decName(http).toUpperCase(),
      path: `/${[basePath, subPath].filter(Boolean).join('/')}`.replace(/\/+/g, '/'),
      errors: dedupe(errors),
    };
  }
}

function moduleOf(cls: ts.ClassDeclaration): string {
  const m = /\/src\/(?:modules|core|common)\/([^/]+)\//.exec(cls.getSourceFile().fileName);
  return m ? m[1] : 'core';
}

function permissionValue(node: ts.Expression): string | undefined {
  // PERMISSIONS.USER_INVITE -> giá trị chuỗi qua type checker
  const t = checker.getTypeAtLocation(node);
  return t.isStringLiteral() ? t.value : undefined;
}

for (const sf of program.getSourceFiles()) {
  if (!sf.fileName.includes('/src/') || sf.fileName.endsWith('.d.ts')) continue;
  ts.forEachChild(sf, (n) => {
    if (
      ts.isClassDeclaration(n) &&
      decoratorsOf(n).some((d) => decName(d) === 'Controller')
    ) {
      analyseController(n);
    }
  });
}

const keys = Object.keys(result).sort();
const body = keys
  .map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(result[k])},`)
  .join('\n');
fs.writeFileSync(
  OUT,
  `/* eslint-disable */
// TỰ SINH bởi scripts/generate-error-docs.ts — KHÔNG sửa tay. Chạy: npm run docs:errors
import type { EndpointErrorDoc } from './endpoint-errors.types';

export const ENDPOINT_ERRORS: Record<string, EndpointErrorDoc> = {
${body}
};
`,
);
console.log(`Wrote ${keys.length} endpoints to ${path.relative(ROOT, OUT)}`);
if (unresolved.length) {
  console.log(`CẢNH BÁO: ${unresolved.length} câu lệnh ném lỗi không xác định được mã:`);
  for (const u of unresolved) console.log('  ' + u);
}

// ---------------------------------------------------------------- tài liệu markdown
const STATUS_NAME: Record<number, string> = {
  400: 'Dữ liệu không hợp lệ',
  401: 'Chưa xác thực',
  402: 'Hết hạn mức',
  403: 'Không đủ quyền',
  404: 'Không tìm thấy',
  409: 'Xung đột trạng thái',
  422: 'Vi phạm quy tắc nghiệp vụ',
  429: 'Gọi quá nhanh',
  500: 'Lỗi hệ thống',
  502: 'Dịch vụ AI lỗi',
  503: 'Dịch vụ phụ trợ không khả dụng',
};

function writeMarkdown() {
  const docsDir = path.join(ROOT, 'docs');
  // 1) Danh mục mã lỗi
  const byStatus = new Map<number, string[]>();
  for (const [code, meta] of Object.entries(ERROR_CATALOG)) {
    byStatus.set(meta.status, [...(byStatus.get(meta.status) ?? []), code]);
  }
  let md = `# Danh mục mã lỗi API

> TỰ SINH bởi \`npm run docs:errors\` từ \`src/core/errors/error-codes.ts\` — không sửa tay.

## Hợp đồng phản hồi lỗi

\`\`\`json
{
  "success": false,
  "statusCode": 409,
  "code": "OPTIMISTIC_LOCK_FAILED",
  "message": "Lịch hẹn vừa được người khác cập nhật. Vui lòng tải lại và thử lại.",
  "errors": {},
  "requestId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "timestamp": "2026-12-01T15:00:00.000Z",
  "path": "/api/v1/appointments/3fa85f64-5717-4562-b3fc-2c963f66afa6/cancellations"
}
\`\`\`

- \`statusCode\`, \`timestamp\`, \`path\` là trường **bổ sung** (v2.9.0); \`success\`, \`code\`, \`message\`, \`errors\`, \`requestId\` giữ nguyên như trước.
- \`code\`: mã ổn định UPPER_SNAKE_CASE — **dùng để rẽ nhánh xử lý**. Không phân tích \`message\`.
- \`message\`: tiếng Việt, hiển thị trực tiếp được cho người dùng.
- \`errors\`: \`{ tênField: lýDo }\` cho lỗi theo field (field lồng nhau dùng dấu chấm); \`{}\` nếu lỗi không gắn field.
- \`path\` không gồm query string.

`;
  for (const status of [...byStatus.keys()].sort((a, b) => a - b)) {
    md += `## ${status} — ${STATUS_NAME[status] ?? ''}\n\n| Mã lỗi | Thông điệp mặc định | Cách FE xử lý |\n|---|---|---|\n`;
    for (const code of byStatus.get(status)!.sort()) {
      const m = (ERROR_CATALOG as Record<string, { message: string; frontend: string }>)[code];
      md += `| \`${code}\` | ${m.message} | \`${m.frontend}\` |\n`;
    }
    md += '\n';
  }
  fs.writeFileSync(path.join(docsDir, 'error-codes.md'), md);

  // 2) Độ phủ lỗi theo endpoint
  const byModule = new Map<string, string[]>();
  for (const k of keys) byModule.set(result[k].module, [...(byModule.get(result[k].module) ?? []), k]);
  let cov = `# Lỗi theo từng endpoint

> TỰ SINH bởi \`npm run docs:errors\` bằng cách lần theo đường gọi controller → service → policy trong mã nguồn.
> Mỗi dòng là một câu lệnh ném lỗi (hoặc guard/pipe/DTO) có thật trên đường gọi của endpoint; không phải danh sách chung.
> "Nguồn": service = nghiệp vụ, guard = xác thực/phân quyền/idempotency, pipe = tham số đường dẫn, dto = validation body/query, global = áp dụng mọi endpoint.

Tổng: ${keys.length} endpoint, ${byModule.size} module.

`;
  for (const mod of [...byModule.keys()].sort()) {
    cov += `## Module \`${mod}\`\n\n`;
    for (const k of byModule.get(mod)!) {
      const d = result[k];
      cov += `### \`${d.method} ${d.path}\` _(${k})_\n\n| HTTP | Mã lỗi | Thông điệp / field | Nguồn |\n|---|---|---|---|\n`;
      for (const e of d.errors) {
        const catalog = (ERROR_CATALOG as Record<string, { message: string }>)[e.code];
        const fields = e.fields ? ' — ' + Object.entries(e.fields).map(([f, m]) => `\`${f}\`: ${m}`).join('; ') : '';
        const msg = (e.message && !e.message.includes('…') ? e.message : catalog?.message ?? '').replace(/\|/g, '\\|');
        cov += `| ${e.status} | \`${e.code}\` | ${msg}${fields} | ${e.source} |\n`;
      }
      cov += '\n';
    }
  }
  fs.writeFileSync(path.join(docsDir, 'error-coverage.md'), cov);
}
writeMarkdown();
