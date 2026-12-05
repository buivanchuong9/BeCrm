import { groupName } from './group-name';

describe('group name', () => {
  it('trims, composes and keeps Vietnamese and emoji', () => {
    expect(groupName('  Hội chẩn da liễu  ')).toBe('Hội chẩn da liễu');
    expect(groupName('Hội chẩn'.normalize('NFD'))).toBe('Hội chẩn');
    expect(groupName('Ca trực 👨‍⚕️')).toBe('Ca trực 👨‍⚕️');
    expect(groupName('a'.repeat(80))).toHaveLength(80);
    expect(groupName(` ${'ộ'.normalize('NFD').repeat(80)} `)).toHaveLength(80);
  });

  it.each(['', '   ', '\u200B\u200D', '\u3164', 'a'.repeat(81)])('rejects %j by length', (raw) => {
    expect(() => groupName(raw)).toThrow('Tên nhóm phải từ 1 đến 80 ký tự.');
  });

  it.each(['a\u0000b', 'a\nb', 'a\tb', 'abc\u202Egnp.exe', 'a\u2028b'])('rejects %j', (raw) => {
    expect(() => groupName(raw)).toThrow('ký tự không hợp lệ');
  });
});
