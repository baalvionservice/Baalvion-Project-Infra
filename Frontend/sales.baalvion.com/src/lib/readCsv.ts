/**
 * Reads a chosen file as text. Meta lead-ad exports are UTF-16, which read as UTF-8 turns
 * into unreadable text, so the byte-order mark decides.
 */
export async function readCsv(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  return new TextDecoder(encoding).decode(bytes);
}
