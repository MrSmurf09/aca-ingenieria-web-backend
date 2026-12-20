// libraries
import { detectMime } from './file-signatures';

const bytes = (...values: number[]): Buffer => Buffer.from(values);
const pad = (head: Buffer): Buffer => Buffer.concat([head, Buffer.alloc(32)]);

describe('detectMime', () => {
  it.each([
    ['PNG', pad(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)), 'image/png'],
    ['JPEG', pad(bytes(0xff, 0xd8, 0xff, 0xe0)), 'image/jpeg'],
    ['GIF87a', pad(Buffer.from('GIF87a')), 'image/gif'],
    ['GIF89a', pad(Buffer.from('GIF89a')), 'image/gif'],
    ['PDF', pad(Buffer.from('%PDF-1.7')), 'application/pdf'],
    ['WebP', pad(Buffer.concat([Buffer.from('RIFF'), bytes(0, 0, 0, 0), Buffer.from('WEBP')])), 'image/webp'],
  ])('recognizes %s by its first bytes', (_name, content, expected) => {
    expect(detectMime(content)).toBe(expected);
  });

  it('does not recognize a Windows executable renamed as an image (AC3)', () => {
    expect(detectMime(pad(Buffer.from('MZ')))).toBeNull();
  });

  it('does not recognize a RIFF file that is not WebP (a WAV)', () => {
    expect(detectMime(pad(Buffer.concat([Buffer.from('RIFF'), bytes(0, 0, 0, 0), Buffer.from('WAVE')])))).toBeNull();
  });

  it('does not recognize HTML or SVG, which could run script when served', () => {
    expect(detectMime(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(detectMime(Buffer.from('<html><script>alert(1)</script></html>'))).toBeNull();
  });

  it('returns null for an empty or too short buffer', () => {
    expect(detectMime(Buffer.alloc(0))).toBeNull();
    expect(detectMime(bytes(0xff))).toBeNull();
  });
});
