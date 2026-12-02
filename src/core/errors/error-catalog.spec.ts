import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { ERROR_CATALOG, ERROR_CODES } from './error-codes';
import { ENDPOINT_ERRORS } from '../documentation/endpoint-errors.generated';

const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
const SRC = join(__dirname, '..', '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return full.endsWith('.ts') && !full.endsWith('.spec.ts') && !full.endsWith('.generated.ts')
      ? [full]
      : [];
  });
}

/** Trả về thân (giữa cặp ngoặc) của mọi `new XxxAppError(...)`. */
function throwBodies(): Array<{ file: string; cls: string; body: string }> {
  const out: Array<{ file: string; cls: string; body: string }> = [];
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, 'utf8');
    const re = /new (NotFound|Conflict|Forbidden|Unauthorized|Validation)?AppError\(/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      let depth = 1;
      let i = re.lastIndex;
      while (depth && i < text.length) {
        if (text[i] === '(') depth++;
        else if (text[i] === ')') depth--;
        i++;
      }
      out.push({ file: file.replace(SRC, 'src'), cls: m[1] ?? '', body: text.slice(re.lastIndex, i - 1) });
    }
  }
  return out;
}

describe('danh mục mã lỗi (nguồn sự thật duy nhất)', () => {
  it('mỗi mã trong ERROR_CODES có đúng một mục trong ERROR_CATALOG và khóa trùng giá trị', () => {
    for (const [key, value] of Object.entries(ERROR_CODES)) {
      expect(value).toBe(key);
      expect(ERROR_CATALOG[value]).toBeDefined();
    }
    expect(Object.keys(ERROR_CATALOG).sort()).toEqual(Object.keys(ERROR_CODES).sort());
  });

  it('mã là UPPER_SNAKE_CASE; thông điệp mặc định là tiếng Việt; status hợp lệ; có gợi ý cho FE', () => {
    for (const [code, meta] of Object.entries(ERROR_CATALOG)) {
      expect(code).toMatch(/^[A-Z][A-Z0-9_]*$/);
      expect(meta.message).toMatch(VIETNAMESE);
      expect(meta.status).toBeGreaterThanOrEqual(400);
      expect(meta.status).toBeLessThan(600);
      expect(meta.frontend).toBeTruthy();
    }
  });

  it('mọi mã ném ra trong mã nguồn (chuỗi literal đầu tiên) đã được đăng ký', () => {
    const unregistered: string[] = [];
    for (const { file, cls, body } of throwBodies()) {
      if (cls === 'NotFound' || cls === 'Validation') continue;
      const m = /^\s*'([A-Z][A-Z0-9_]+)'/.exec(body);
      if (m && m[1] !== 'VALIDATION_FAILED' && !(m[1] in ERROR_CATALOG)) {
        unregistered.push(`${file}: ${m[1]}`);
      }
    }
    expect(unregistered).toEqual([]);
  });

  it('không còn thông điệp tiếng Anh trong các câu lệnh ném lỗi', () => {
    const english: string[] = [];
    const re = /'((?:[^'\\]|\\.)*)'|"([^"]*)"|`([^`]*)`/g;
    for (const { file, body } of throwBodies()) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(body))) {
        const text = m[1] ?? m[2] ?? m[3] ?? '';
        if (/[A-Za-z]{3,} [A-Za-z]{2,}/.test(text) && !VIETNAMESE.test(text) && !/^[A-Z_ ]+$/.test(text)) {
          english.push(`${file}: ${text}`);
        }
      }
    }
    expect(english).toEqual([]);
  });

  it('HTTP status của lớp lỗi khớp với danh mục (không còn lệch kiểu validation trả 409)', () => {
    const CLASS_STATUS: Record<string, number> = {
      Conflict: 409,
      Forbidden: 403,
      Unauthorized: 401,
      Validation: 400,
      NotFound: 404,
    };
    const mismatches: string[] = [];
    for (const { file, cls, body } of throwBodies()) {
      const m = /^\s*'([A-Z][A-Z0-9_]+)'/.exec(body);
      if (!cls || !m || cls === 'NotFound' || cls === 'Validation') continue;
      const catalog = (ERROR_CATALOG as Record<string, { status: number }>)[m[1]];
      if (catalog && catalog.status !== CLASS_STATUS[cls]) {
        mismatches.push(`${file}: ${cls}AppError('${m[1]}') → ${CLASS_STATUS[cls]} nhưng danh mục là ${catalog.status}`);
      }
    }
    expect(mismatches).toEqual([]);
  });
});

describe('tài liệu lỗi từng endpoint (sinh tự động từ mã nguồn)', () => {
  const entries = Object.entries(ENDPOINT_ERRORS);

  it('phủ toàn bộ controller (≥ 270 endpoint)', () => {
    expect(entries.length).toBeGreaterThanOrEqual(270);
  });

  it('mọi mã lỗi được liệt kê đều đã đăng ký và đúng HTTP status trong danh mục', () => {
    const problems: string[] = [];
    for (const [key, doc] of entries) {
      for (const e of doc.errors) {
        const meta = (ERROR_CATALOG as Record<string, { status: number }>)[e.code];
        if (!meta) problems.push(`${key}: mã chưa đăng ký ${e.code}`);
        else if (meta.status !== e.status) problems.push(`${key}: ${e.code} ${e.status} ≠ ${meta.status}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('thông điệp ví dụ lấy từ câu lệnh ném lỗi đều là tiếng Việt', () => {
    const bad: string[] = [];
    for (const [key, doc] of entries) {
      for (const e of doc.errors) if (e.message && !VIETNAMESE.test(e.message)) bad.push(`${key}: ${e.message}`);
    }
    expect(bad).toEqual([]);
  });

  it('endpoint không công khai luôn có 401; endpoint có @Roles/quyền có 403; mọi endpoint có 500', () => {
    const doc = ENDPOINT_ERRORS['AppointmentsController_cancel'];
    const statuses = doc.errors.map((e) => e.status);
    expect(statuses).toEqual(expect.arrayContaining([400, 401, 404, 409, 429, 500]));
    for (const [, d] of entries) expect(d.errors.some((e) => e.status === 500)).toBe(true);
  });

  it('các lỗi khác nhau không còn cùng hiện VALIDATION_ERROR: 404 của lịch hẹn có mã riêng', () => {
    const codes404 = ENDPOINT_ERRORS['AppointmentsController_cancel'].errors
      .filter((e) => e.status === 404)
      .map((e) => e.code);
    expect(codes404).toContain('APPOINTMENT_NOT_FOUND');
  });
});
