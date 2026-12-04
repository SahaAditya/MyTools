/**
 * Lazily-created worker singletons. Workers are started when a tool page mounts
 * (via the tool's prepare()), never on the Convert click, so that no network
 * request happens during a conversion.
 */
import * as Comlink from 'comlink';
import type { ImageWorkerApi } from './image.worker';
import type { PdfWorkerApi } from './pdf.worker';

let imageWorker: Comlink.Remote<ImageWorkerApi> | undefined;
let pdfWorker: Comlink.Remote<PdfWorkerApi> | undefined;

export async function getImageWorker() {
  if (!imageWorker) {
    imageWorker = Comlink.wrap<ImageWorkerApi>(
      new Worker(new URL('./image.worker.ts', import.meta.url), { type: 'module', name: 'image-worker' }),
    );
  }
  await imageWorker.ping(); // make sure the worker script is fully loaded
  return imageWorker;
}

export async function getPdfWorker() {
  if (!pdfWorker) {
    pdfWorker = Comlink.wrap<PdfWorkerApi>(
      new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module', name: 'pdf-worker' }),
    );
  }
  await pdfWorker.ping();
  return pdfWorker;
}

export { Comlink };
