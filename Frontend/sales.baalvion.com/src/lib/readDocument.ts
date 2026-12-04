import { readCsv } from './readCsv';

// Word and PDF files are read here in the browser. Only the text the person then saves is sent anywhere.

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_PAGES = 100;

export const ACCEPTED = '.txt,.md,.csv,.pdf,.docx';

export interface ReadFile {
  text: string;
  format: 'text' | 'table';
  /** True when the text was taken out of a laid-out document and may not match what was on the page. */
  converted: boolean;
}

/** An error whose message is meant for the person who chose the file. */
export class FileProblem extends Error {}

interface Piece {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

/** Puts the fragments of a PDF page back into lines, with a blank line where the page leaves a gap. */
function pageText(pieces: Piece[]) {
  let out = '';
  let last: { y: number; end: number; height: number } | null = null;
  for (const piece of pieces) {
    if (!piece.str) continue;
    const [x = 0, y = 0] = piece.transform.slice(4);
    const height: number = piece.height || last?.height || 10;
    if (last) {
      const drop = Math.abs(last.y - y);
      if (drop > height * 0.5) out += drop > height * 1.8 ? '\n\n' : '\n';
      else if (x - last.end > height * 0.2 && !/\s$/.test(out) && !/^\s/.test(piece.str)) out += ' ';
    }
    out += piece.str;
    last = { y, end: x + piece.width, height };
  }
  return out;
}

async function readPdf(data: ArrayBuffer) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const worker = new Worker(new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url), { type: 'module' });
  pdfjs.GlobalWorkerOptions.workerPort = worker;
  // A damaged file is reported to the person below, so the library need not also write to the console.
  const task = pdfjs.getDocument({ data, verbosity: pdfjs.VerbosityLevel.ERRORS });
  try {
    const document = await task.promise;
    if (document.numPages > MAX_PAGES) throw new FileProblem(`That PDF has ${document.numPages} pages. Split it into parts of ${MAX_PAGES} or fewer.`);
    const pages: string[] = [];
    for (let number = 1; number <= document.numPages; number += 1) {
      const content = await (await document.getPage(number)).getTextContent();
      pages.push(pageText(content.items.filter((item) => 'str' in item) as Piece[]));
    }
    return pages.join('\n\n');
  } catch (error) {
    if (error instanceof FileProblem) throw error;
    if (error instanceof Error && error.name === 'PasswordException') throw new FileProblem('That PDF is locked with a password. Save an unlocked copy and choose it.');
    throw new FileProblem('That PDF could not be read. It may be damaged.');
  } finally {
    await task.destroy();
    worker.terminate();
  }
}

const words = (node: Element) => (node.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Keeps headings, lists and table rows apart, so each answer stays with its subject. */
function block(node: Element): string {
  const heading = /^H([1-6])$/.exec(node.tagName);
  if (heading) return words(node) && `${'#'.repeat(Number(heading[1]))} ${words(node)}`;
  if (node.tagName === 'UL' || node.tagName === 'OL') {
    return Array.from(node.querySelectorAll('li'), (item) => {
      const own = item.cloneNode(true) as Element;
      own.querySelectorAll('ul, ol').forEach((nested) => nested.remove());
      return words(own) && `- ${words(own)}`;
    }).filter(Boolean).join('\n');
  }
  if (node.tagName === 'TABLE') {
    return Array.from(node.querySelectorAll('tr'), (row) => Array.from(row.children, words).filter(Boolean).join(' | ')).filter(Boolean).join('\n');
  }
  return words(node);
}

async function readWord(data: ArrayBuffer) {
  const mammoth = (await import('mammoth')).default;
  let html: string;
  try {
    // Pictures are left out; only words are wanted.
    ({ value: html } = await mammoth.convertToHtml({ arrayBuffer: data }, { convertImage: mammoth.images.imgElement(async () => ({ src: '' })) }));
  } catch {
    throw new FileProblem('That Word file could not be read. It may be damaged or locked.');
  }
  // A parsed document runs no scripts and loads nothing.
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  return Array.from(parsed.body.children, block).filter(Boolean).join('\n\n');
}

export async function readDocument(file: File): Promise<ReadFile> {
  const kind = /\.([a-z]+)$/i.exec(file.name)?.[1]?.toLowerCase();
  if (kind === 'doc') throw new FileProblem('This is the old Word format. In Word, save it as .docx or PDF and choose that.');
  if (!kind || !ACCEPTED.split(',').includes(`.${kind}`)) throw new FileProblem('Choose a PDF, a Word .docx, or a .txt, .md or .csv file.');
  if (file.size > MAX_BYTES) throw new FileProblem('That file is larger than 10 MB. Use a smaller file or split it.');

  if (kind !== 'pdf' && kind !== 'docx') return { text: await readCsv(file), format: kind === 'csv' ? 'table' : 'text', converted: false };

  const data = await file.arrayBuffer();
  const text = (kind === 'pdf' ? await readPdf(data) : await readWord(data)).replace(/\n{3,}/g, '\n\n').trim();
  if (!text) {
    throw new FileProblem(kind === 'pdf'
      ? 'No text was found in that PDF. It is probably a scan or a picture, which cannot be read yet. Type the text in instead.'
      : 'No text was found in that Word file.');
  }
  return { text, format: 'text', converted: true };
}
