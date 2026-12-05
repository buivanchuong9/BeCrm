import { ValidationAppError } from '../../core/errors/app-error';

export const MAX_GROUP_NAME = 80;
export const GROUP_NAME_MESSAGE = `Tên nhóm phải từ 1 đến ${MAX_GROUP_NAME} ký tự.`;

/** Control characters (NUL cannot even be stored) and the ones that reorder text on screen. */
const FORBIDDEN = /[\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069]/u;
/** Something a reader can see: not only spaces, joiners or other invisible characters. */
const VISIBLE = /[^\s\p{Cf}\p{Mn}\u115F\u1160\u2800\u3164\uFFA0]/u;

const invalid = (message: string) =>
  new ValidationAppError([{ field: 'name', code: 'VALIDATION_ERROR', message }], message);

/**
 * The name as it is stored. Composed (NFC) first, so Vietnamese typed with separate
 * tone marks counts the same; the length is the one the input box counts.
 */
export function groupName(raw: string): string {
  const name = raw.normalize('NFC').trim();
  if (name.length > MAX_GROUP_NAME || !VISIBLE.test(name)) throw invalid(GROUP_NAME_MESSAGE);
  if (FORBIDDEN.test(name)) throw invalid('Tên nhóm có ký tự không hợp lệ.');
  return name;
}
