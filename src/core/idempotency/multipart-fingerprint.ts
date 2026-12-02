import { createHash, Hash } from 'crypto';

export interface FingerprintFile {
  buffer: Buffer;
  mimetype: string;
}

/** Each part is length-prefixed, so no two different requests can serialise alike. */
function feed(hash: Hash, part: string | Buffer): void {
  hash.update(`${Buffer.byteLength(part)}:`);
  hash.update(part);
}

/** SHA-256 over the form fields and the bytes of every uploaded file, fed to the hash part
 * by part so no combined or re-encoded copy of the images is built. Field order and file
 * names do not matter; field values, file slots, types and bytes do. */
export function multipartFingerprint(
  fields: Record<string, unknown> | undefined,
  files: Record<string, FingerprintFile[] | undefined> | undefined,
): string {
  const hash = createHash('sha256');
  for (const name of Object.keys(fields ?? {}).sort()) {
    feed(hash, 'field');
    feed(hash, name);
    feed(hash, JSON.stringify(fields![name]) ?? '');
  }
  for (const slot of Object.keys(files ?? {}).sort()) {
    for (const file of files![slot] ?? []) {
      feed(hash, 'file');
      feed(hash, slot);
      feed(hash, file.mimetype);
      feed(hash, file.buffer);
    }
  }
  return hash.digest('hex');
}
