/**
 * Copy generated from tool metadata. Shared by the React UI and the build-time
 * prerenderer so crawlers and users see the same text. Pure: no browser APIs.
 */
import { FORMATS } from './formats';
import { type FAQ, type ToolMeta, getCategory, formatLabel } from './registry';

const fmt = (f: string) => FORMATS[f]?.name ?? formatLabel(f);
const list = (fs: string[]) => (fs.length ? fs.map(fmt).join(' / ') : '');

/** "HEIC to JPG" -> "HEIC to JPG converter", "Merge PDF" -> "Merge PDF tool". */
export function toolNoun(t: ToolMeta): string {
  if (/(Converter|Generator|Tester|Checker|Counter|Editor|Decoder|Formatter|Validator|Remover|Resizer|Cropper|Compressor|Preview)\b/.test(t.name)) return t.name;
  return / to | ↔ /i.test(t.name) ? `${t.name} converter` : `${t.name} tool`;
}

export function toolHeadline(t: ToolMeta): string {
  if (t.mode === 'file' && t.input.length && t.output.length && t.input[0] !== t.output[0]) {
    return `How to convert ${list(t.input)} to ${list(t.output)} without uploading`;
  }
  return `How to use the ${toolNoun(t)} without uploading anything`;
}

export function pageTitle(t: ToolMeta): string {
  return `${t.name} — Free, Private, No Upload | MyTools`;
}

export function metaDescription(t: ToolMeta): string {
  const d = t.description.length > 150 ? t.description.slice(0, 147).trimEnd() + '…' : t.description;
  return d;
}

export function howToSteps(t: ToolMeta): string[] {
  const inName = list(t.input) || 'your input';
  const outName = list(t.output) || 'the result';
  if (t.mode === 'file') {
    return [
      t.combine
        ? `Add your ${inName} files by dropping them on the drop zone, choosing them with the file picker, or pasting from the clipboard. Reorder them as needed.`
        : `Drop one or more ${inName} files onto the drop zone, pick them with the file picker, or paste from the clipboard.`,
      t.options?.length
        ? `Adjust the options (${t.options.map((o) => o.label.toLowerCase()).slice(0, 3).join(', ')}) if you need to.`
        : 'No settings are needed — the defaults give the best result.',
      `Click Convert. The ${toolNoun(t)} runs inside your browser${t.category === 'images' || t.category === 'pdf' ? ' in a background Web Worker' : ''}, so the files are never sent to a server.`,
      t.combine ? `Preview and download the ${outName} file.` : `Preview each ${outName} result, download files one by one, or download them all as a ZIP.`,
    ];
  }
  if (t.mode === 'text') {
    return [
      `Paste your ${inName} into the input box, or open a file from your device.`,
      t.options?.length ? `Choose the options you need (${t.options.map((o) => o.label.toLowerCase()).join(', ')}).` : 'There are no settings to configure.',
      `Click Convert (or press Ctrl/⌘ + Enter). The ${outName} output appears instantly — computed locally.`,
      'Copy the result to the clipboard or download it as a file.',
    ];
  }
  return [
    `Open the ${toolNoun(t)} — it loads once and then works offline.`,
    'Enter or paste your input; results update live as you type.',
    'Copy or download the result. Nothing you type is stored or sent anywhere.',
  ];
}

function qualityFaq(t: ToolMeta): FAQ | undefined {
  const from = FORMATS[t.input[0]];
  const to = FORMATS[t.output[0]];
  if (!from || !to || t.category !== 'images' || t.input[0] === t.output[0] || t.output.length !== 1) return undefined;
  let a: string;
  if (to.lossy === false) {
    a = `No additional quality is lost: ${to.name} is lossless, so the ${to.name} file keeps every pixel your browser decoded from the ${from.name}. The file may be larger than the original${from.lossy ? `, because ${from.name} compresses photos more aggressively` : ''}.`;
  } else {
    a = `${to.name} is a lossy format, so a quality slider lets you trade size for fidelity. At the default setting the difference from the ${from.name} is invisible for almost all images.${from.transparency && to.transparency === false ? ` Transparent areas of the ${from.name} are filled with a background color you choose, because ${to.name} has no transparency.` : ''}`;
  }
  return { q: `Will converting ${from.name} to ${to.name} reduce quality?`, a };
}

/** FAQ unique per tool: format facts + tool-specific limits + privacy, plus any hand-written entries. */
export function toolFaq(t: ToolMeta): FAQ[] {
  const faqs: FAQ[] = [];
  faqs.push({
    q: `Is it safe to use the ${toolNoun(t)} with private files?`,
    a: `Yes. The ${toolNoun(t)} runs entirely in your browser with JavaScript${t.category === 'images' || t.category === 'pdf' ? ' and Web Workers' : ''}. Your ${list(t.input) ? list(t.input) + ' data' : 'data'} is never uploaded — MyTools has no server-side upload endpoint at all. You can confirm this by opening DevTools → Network while converting: the request count stays at 0.`,
  });
  const q = qualityFaq(t);
  if (q) faqs.push(q);
  const inFmt = FORMATS[t.input[0]];
  const outFmt = FORMATS[t.output[0]];
  if (inFmt && outFmt && t.input[0] !== t.output[0]) {
    faqs.push({ q: `What is the difference between ${inFmt.name} and ${outFmt.name}?`, a: `${inFmt.about} ${outFmt.about}` });
  } else if (inFmt) {
    faqs.push({ q: `What is ${inFmt.name}?`, a: inFmt.about });
  }
  if (t.mode === 'file') {
    faqs.push({
      q: `How large can my ${list(t.input)} files be?`,
      a: `Up to about ${t.maxSizeMB ?? 100} MB per file is a sensible limit; the real limit is your device’s memory, since everything is processed locally. ${t.combine ? 'All files are combined into one output.' : 'You can queue many files and download the results as a single ZIP.'}`,
    });
  }
  faqs.push({
    q: `Does the ${toolNoun(t)} work offline?`,
    a: `Yes. After your first visit MyTools is installed as a Progressive Web App and caches the ${getCategory(t.category)?.name ?? ''} engine, so the ${toolNoun(t)} keeps working in airplane mode.`,
  });
  if (t.note) faqs.push({ q: `Are there any limitations?`, a: t.note });
  return [...faqs, ...(t.faq ?? [])];
}

export const PRIVACY_NOTE =
  'Files processed locally — 0 bytes uploaded. MyTools is a static site with no backend, no upload endpoint, no analytics and no cookies. Conversions run in your browser tab; the only thing stored is your theme, favorite tools and recently used tools in localStorage (never file names or contents).';
