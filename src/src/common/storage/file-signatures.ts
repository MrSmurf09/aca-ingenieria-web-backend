// File types recognized by their first bytes. The declared Content-Type and the extension are ignored: a client
// controls both. Only types that are safe to serve back are listed (no HTML, no SVG).
const startsWith = (buffer: Buffer, signature: number[], offset = 0): boolean =>
  buffer.length >= offset + signature.length && signature.every((byte, index) => buffer[offset + index] === byte);

const ascii = (text: string): number[] => [...Buffer.from(text, 'ascii')];

export function detectMime(buffer: Buffer): string | null {
  if (startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(buffer, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(buffer, ascii('GIF87a')) || startsWith(buffer, ascii('GIF89a'))) return 'image/gif';
  if (startsWith(buffer, ascii('%PDF-'))) return 'application/pdf';
  // WebP is a RIFF container: "RIFF" + 4 size bytes + "WEBP" (a WAV shares the first four bytes).
  if (startsWith(buffer, ascii('RIFF')) && startsWith(buffer, ascii('WEBP'), 8)) return 'image/webp';
  return null;
}
