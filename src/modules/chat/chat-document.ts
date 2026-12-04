const OFFICE = [
  ['word/', 'docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['xl/', 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['ppt/', 'pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
] as const;

/**
 * PDF, DOCX, XLSX or PPTX, decided by content; null for anything else. Files
 * carrying macros are refused. This is a type check, not a virus scan.
 */
export function detectDocument(bytes: Buffer): { ext: string; mime: string } | null {
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') {
    return { ext: 'pdf', mime: 'application/pdf' };
  }
  // Office files are zip archives; entry names are stored uncompressed.
  if (bytes.subarray(0, 4).toString('latin1') !== 'PK\u0003\u0004') return null;
  if (!bytes.includes('[Content_Types].xml') || bytes.includes('vbaProject.bin')) return null;
  const found = OFFICE.find(([folder]) => bytes.includes(folder));
  return found ? { ext: found[1], mime: found[2] } : null;
}

/** A name safe to show and to put in a download header, with the detected extension. */
export function documentName(original: string | undefined, ext: string): string {
  // Multer hands over UTF-8 names read as latin1.
  const base = Buffer.from(original ?? '', 'latin1')
    .toString('utf8')
    .replace(/^.*[\\/]/, '')
    .replace(/[\u0000-\u001F\u007F"\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/\.[^.]*$/, '')
    .trim()
    .slice(0, 120);
  return `${base || 'tai-lieu'}.${ext}`;
}

export const attachmentHeader = (name: string) =>
  `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;
