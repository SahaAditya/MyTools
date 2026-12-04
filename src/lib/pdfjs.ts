/**
 * pdf.js loader. Imported dynamically from a tool's prepare(), which also
 * starts the pdf.js worker, so rendering never triggers a network request.
 */
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

let started = false;

export function initPdfjs() {
  if (!started) {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(workerUrl, { type: 'module', name: 'pdfjs-worker' });
    started = true;
  }
  return pdfjs;
}

export async function openPdf(data: Uint8Array) {
  const lib = initPdfjs();
  try {
    return await lib.getDocument({
      data,
      isEvalSupported: false,
      useSystemFonts: true,
      disableFontFace: false,
      // No cMapUrl / standardFontDataUrl: pdf.js must not fetch anything.
    }).promise;
  } catch (e) {
    const name = (e as Error)?.name;
    if (name === 'PasswordException') throw new Error('This PDF is password-protected.');
    throw new Error('This file does not look like a valid PDF.');
  }
}

export type PdfjsLib = typeof pdfjs;
