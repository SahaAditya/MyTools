/**
 * Tool registry: metadata only. No implementations, no browser APIs.
 * Imported by the app (for routing, search, UI) and by vite.config.ts
 * (for prerendering SEO pages and the sitemap).
 */

export type Category =
  | 'images'
  | 'pdf'
  | 'audio-video'
  | 'data'
  | 'ebooks'
  | 'fonts'
  | 'archives'
  | 'developer'
  | 'text';

export type OptionValue = string | number | boolean;

export interface ToolOption {
  id: string;
  label: string;
  type: 'select' | 'number' | 'range' | 'checkbox' | 'text';
  default: OptionValue;
  choices?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  help?: string;
  /** Only show this option when another option has a given value. */
  showIf?: { id: string; equals: OptionValue | OptionValue[] };
}

export interface FAQ {
  q: string;
  a: string;
}

export interface ToolMeta {
  slug: string;
  name: string;
  category: Category;
  description: string;
  input: string[];
  output: string[];
  /**
   * file:   files in -> files out (batch queue, previews, ZIP download)
   * text:   text in -> text (or a file) out; also accepts an opened text file
   * custom: tool ships its own UI component
   */
  mode: 'file' | 'text' | 'custom';
  /** <input accept> for file pickers. */
  accept?: string;
  maxSizeMB?: number;
  options?: ToolOption[];
  faq?: FAQ[];
  keywords: string[];
  /** file mode: 'batch' processes each file on its own; 'combine' turns all files into one output. */
  combine?: boolean;
  popular?: boolean;
  /** Honest note about limitations, shown on the tool page. */
  note?: string;
}

export interface CategoryMeta {
  slug: Category;
  name: string;
  icon: string;
  description: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { slug: 'images', name: 'Images', icon: '🖼️', description: 'Convert, compress, resize, crop and clean images: JPG, PNG, WebP, AVIF, HEIC, TIFF, SVG, ICO and more.' },
  { slug: 'pdf', name: 'PDF & Documents', icon: '📄', description: 'Merge, split, rotate and optimize PDFs, turn PDFs into images or text, and convert Word and Markdown documents.' },
  { slug: 'data', name: 'Data', icon: '🧮', description: 'Convert and format CSV, JSON, YAML, XML, SQL and Excel spreadsheets.' },
  { slug: 'developer', name: 'Developer', icon: '🛠️', description: 'Encoders, decoders, hashes, JWT, UUIDs, regex and diff tools for developers.' },
  { slug: 'text', name: 'Text', icon: '✍️', description: 'Count words, change case, preview Markdown and turn text into PDF.' },
  { slug: 'archives', name: 'Archives', icon: '🗜️', description: 'Create and extract ZIP, GZIP and TAR archives.' },
  { slug: 'ebooks', name: 'Ebooks & Comics', icon: '📚', description: 'Convert comic archives to PDF and extract text from EPUB e-books.' },
  { slug: 'fonts', name: 'Fonts', icon: '🔤', description: 'Convert desktop fonts to web fonts and back.' },
  { slug: 'audio-video', name: 'Audio & Video', icon: '🎵', description: 'Convert audio files to WAV using your browser’s built-in decoders.' },
];

// ---------------------------------------------------------------- helpers

const IMAGE_ACCEPT: Record<string, string> = {
  JPG: 'image/jpeg,.jpg,.jpeg,.jfif',
  PNG: 'image/png,.png',
  WEBP: 'image/webp,.webp',
  AVIF: 'image/avif,.avif',
  BMP: 'image/bmp,.bmp',
  GIF: 'image/gif,.gif',
  SVG: 'image/svg+xml,.svg',
  HEIC: 'image/heic,image/heif,.heic,.heif',
  TIFF: 'image/tiff,.tif,.tiff',
  JXL: 'image/jxl,.jxl',
  IMAGE: 'image/*,.jpg,.jpeg,.png,.webp,.avif,.gif,.bmp',
};

const LABEL: Record<string, string> = { WEBP: 'WebP', JXL: 'JPEG XL', IMAGE: 'Image' };
const label = (f: string) => LABEL[f] ?? f;

const qualityOption = (def = 0.9): ToolOption => ({
  id: 'quality',
  label: 'Quality',
  type: 'range',
  default: def,
  min: 0.1,
  max: 1,
  step: 0.01,
  help: 'Lower quality gives smaller files.',
});

const bgOption: ToolOption = {
  id: 'background',
  label: 'Background for transparent areas',
  type: 'text',
  default: '#ffffff',
  help: 'JPG has no transparency, so transparent pixels are filled with this color.',
};

function imageConvert(from: string, to: string, extra: Partial<ToolMeta> = {}): ToolMeta {
  const options: ToolOption[] = [];
  if (to === 'JPG' || to === 'WEBP') options.push(qualityOption(to === 'JPG' ? 0.92 : 0.9));
  if (to === 'JPG') options.push(bgOption);
  if (from === 'SVG') {
    options.push({ id: 'scale', label: 'Scale', type: 'number', default: 2, min: 0.1, max: 16, step: 0.1, help: 'Rendered size relative to the SVG’s own width/height.' });
  }
  const slug = `${from.toLowerCase()}-to-${to.toLowerCase()}`;
  return {
    slug,
    name: `${label(from)} to ${label(to)}`,
    category: 'images',
    description: `Convert ${label(from)} images to ${label(to)} in your browser. Batch convert, preview and download — your images never leave your device.`,
    input: [from],
    output: [to],
    mode: 'file',
    accept: IMAGE_ACCEPT[from],
    maxSizeMB: 200,
    options,
    keywords: [from.toLowerCase(), to.toLowerCase(), `${from} to ${to}`.toLowerCase(), 'convert', 'image'],
    ...extra,
  };
}

const pdfImage = (to: string): ToolMeta => ({
  slug: `pdf-to-${to.toLowerCase()}`,
  name: `PDF to ${label(to)}`,
  category: 'pdf',
  description: `Render every page of a PDF as a ${label(to)} image, right in your browser. Choose the resolution and page range; nothing is uploaded.`,
  input: ['PDF'],
  output: [to],
  mode: 'file',
  accept: 'application/pdf,.pdf',
  maxSizeMB: 300,
  options: [
    { id: 'dpi', label: 'Resolution (DPI)', type: 'select', default: '150', choices: [{ value: '72', label: '72 DPI (screen)' }, { value: '150', label: '150 DPI (default)' }, { value: '300', label: '300 DPI (print)' }] },
    { id: 'pages', label: 'Pages', type: 'text', default: '', help: 'e.g. 1-3,5. Leave empty for all pages.' },
    ...(to === 'PNG' ? [] : [qualityOption(0.9)]),
  ],
  keywords: ['pdf', to.toLowerCase(), 'pdf to image', `pdf to ${to}`.toLowerCase(), 'render', 'pages'],
  popular: to === 'JPG',
});

const textTool = (t: Omit<ToolMeta, 'mode'>): ToolMeta => ({ mode: 'text', accept: '.txt,text/plain', maxSizeMB: 50, ...t });

// ---------------------------------------------------------------- tools

export const TOOLS: ToolMeta[] = [
  // ------------------------------------------------ images
  imageConvert('JPG', 'PNG', { popular: true }),
  imageConvert('PNG', 'JPG', { popular: true }),
  imageConvert('JPG', 'WEBP'),
  imageConvert('WEBP', 'JPG', { popular: true }),
  imageConvert('PNG', 'WEBP'),
  imageConvert('WEBP', 'PNG'),
  imageConvert('AVIF', 'JPG'),
  imageConvert('AVIF', 'PNG'),
  imageConvert('AVIF', 'WEBP'),
  imageConvert('BMP', 'PNG'),
  imageConvert('BMP', 'JPG'),
  imageConvert('GIF', 'PNG', { note: 'Animated GIFs: only the first frame is converted.' }),
  imageConvert('GIF', 'WEBP', { note: 'Animated GIFs: only the first frame is converted (the result is a still WebP).' }),
  imageConvert('SVG', 'PNG', { popular: true, note: 'SVGs are rasterized by your browser in its secure image mode: external images, fonts and scripts referenced by the SVG are not loaded.' }),
  imageConvert('SVG', 'JPG', { note: 'SVGs are rasterized by your browser in its secure image mode: external images, fonts and scripts referenced by the SVG are not loaded.' }),
  imageConvert('HEIC', 'JPG', { popular: true, note: 'HEIC decoding uses a WebAssembly build of libheif (≈2 MB), loaded once when you open this page and cached for offline use.' }),
  imageConvert('HEIC', 'PNG', { note: 'HEIC decoding uses a WebAssembly build of libheif (≈2 MB), loaded once when you open this page and cached for offline use.' }),
  imageConvert('TIFF', 'PNG', { note: 'Multi-page TIFFs: only the first page is converted.' }),
  imageConvert('TIFF', 'JPG', { note: 'Multi-page TIFFs: only the first page is converted.' }),
  imageConvert('JXL', 'PNG', { note: 'JPEG XL decoding uses a WebAssembly decoder loaded once when you open this page.' }),
  imageConvert('JXL', 'JPG', { note: 'JPEG XL decoding uses a WebAssembly decoder loaded once when you open this page.' }),
  {
    slug: 'image-converter',
    name: 'Image Converter',
    category: 'images',
    description: 'Convert any browser-readable image (JPG, PNG, WebP, AVIF, GIF, BMP) to JPG, PNG or WebP. Batch-friendly and fully offline.',
    input: ['IMAGE'],
    output: ['JPG', 'PNG', 'WEBP'],
    mode: 'file',
    accept: IMAGE_ACCEPT.IMAGE,
    maxSizeMB: 200,
    options: [
      { id: 'format', label: 'Output format', type: 'select', default: 'image/png', choices: [{ value: 'image/png', label: 'PNG' }, { value: 'image/jpeg', label: 'JPG' }, { value: 'image/webp', label: 'WebP' }] },
      { ...qualityOption(0.9), showIf: { id: 'format', equals: ['image/jpeg', 'image/webp'] } },
    ],
    keywords: ['image', 'convert', 'format', 'jpg', 'png', 'webp', 'avif', 'gif', 'bmp'],
  },
  {
    slug: 'image-to-ico',
    name: 'Image to ICO (Favicon)',
    category: 'images',
    description: 'Create a multi-size .ico favicon (16–256 px) from a PNG, JPG, WebP or SVG image, entirely in your browser.',
    input: ['IMAGE', 'SVG'],
    output: ['ICO'],
    mode: 'file',
    accept: IMAGE_ACCEPT.IMAGE + ',' + IMAGE_ACCEPT.SVG,
    maxSizeMB: 50,
    options: [
      { id: 'sizes', label: 'Icon sizes', type: 'select', default: '16,32,48', choices: [{ value: '16,32,48', label: '16, 32, 48 (classic favicon)' }, { value: '16,32,48,64,128,256', label: '16 – 256 (all sizes)' }, { value: '256', label: '256 only' }] },
    ],
    keywords: ['ico', 'favicon', 'icon', 'png to ico', 'windows icon'],
    popular: true,
    note: 'Each size is stored as a PNG inside the ICO container (supported by all modern browsers and Windows Vista+). Non-square images are centered on a transparent square.',
  },
  {
    slug: 'image-to-base64',
    name: 'Image to Base64',
    category: 'images',
    description: 'Encode an image as a Base64 data URI for CSS, HTML or JSON. Copy it with one click; the image never leaves your device.',
    input: ['IMAGE', 'SVG'],
    output: ['BASE64'],
    mode: 'file',
    accept: IMAGE_ACCEPT.IMAGE + ',' + IMAGE_ACCEPT.SVG,
    maxSizeMB: 20,
    options: [{ id: 'dataUri', label: 'Include data: URI prefix', type: 'checkbox', default: true }],
    keywords: ['base64', 'data uri', 'image', 'encode', 'css', 'inline'],
  },
  {
    slug: 'image-compressor',
    name: 'Image Compressor',
    category: 'images',
    description: 'Shrink JPG, PNG and WebP images by re-encoding with adjustable quality and optional downscaling. See before/after sizes instantly.',
    input: ['IMAGE'],
    output: ['JPG', 'WEBP', 'PNG'],
    mode: 'file',
    accept: IMAGE_ACCEPT.IMAGE,
    maxSizeMB: 200,
    options: [
      { id: 'format', label: 'Output format', type: 'select', default: 'same', choices: [{ value: 'same', label: 'Same as input' }, { value: 'image/jpeg', label: 'JPG' }, { value: 'image/webp', label: 'WebP' }] },
      qualityOption(0.75),
      { id: 'maxDim', label: 'Max width/height (px, 0 = keep)', type: 'number', default: 0, min: 0, max: 20000, step: 1 },
    ],
    keywords: ['compress', 'reduce size', 'optimize', 'image', 'jpg', 'png', 'webp', 'smaller'],
    popular: true,
    note: 'PNG is lossless, so “same as input” PNGs only shrink if you downscale them. Choose WebP or JPG for big savings. If the result would be larger than the original, you get the original back.',
  },
  {
    slug: 'image-resizer',
    name: 'Image Resizer',
    category: 'images',
    description: 'Resize images to exact pixel dimensions or a percentage, keeping the aspect ratio if you like. Works offline, in batches.',
    input: ['IMAGE'],
    output: ['IMAGE'],
    mode: 'file',
    accept: IMAGE_ACCEPT.IMAGE,
    maxSizeMB: 200,
    options: [
      { id: 'by', label: 'Resize by', type: 'select', default: 'percent', choices: [{ value: 'percent', label: 'Percentage' }, { value: 'pixels', label: 'Pixels' }] },
      { id: 'percent', label: 'Percent', type: 'number', default: 50, min: 1, max: 1000, step: 1, showIf: { id: 'by', equals: 'percent' } },
      { id: 'width', label: 'Width (px)', type: 'number', default: 1280, min: 1, max: 20000, step: 1, showIf: { id: 'by', equals: 'pixels' } },
      { id: 'height', label: 'Height (px, 0 = auto)', type: 'number', default: 0, min: 0, max: 20000, step: 1, showIf: { id: 'by', equals: 'pixels' } },
      { id: 'format', label: 'Output format', type: 'select', default: 'same', choices: [{ value: 'same', label: 'Same as input' }, { value: 'image/png', label: 'PNG' }, { value: 'image/jpeg', label: 'JPG' }, { value: 'image/webp', label: 'WebP' }] },
    ],
    keywords: ['resize', 'scale', 'dimensions', 'shrink', 'enlarge', 'image', 'pixels'],
    popular: true,
  },
  {
    slug: 'image-cropper',
    name: 'Image Cropper',
    category: 'images',
    description: 'Crop images to a fixed aspect ratio (1:1, 4:3, 16:9…) or a custom region, applied consistently to a whole batch.',
    input: ['IMAGE'],
    output: ['IMAGE'],
    mode: 'file',
    accept: IMAGE_ACCEPT.IMAGE,
    maxSizeMB: 200,
    options: [
      { id: 'aspect', label: 'Aspect ratio', type: 'select', default: '1:1', choices: [{ value: '1:1', label: '1:1 square' }, { value: '4:3', label: '4:3' }, { value: '3:2', label: '3:2' }, { value: '16:9', label: '16:9' }, { value: '9:16', label: '9:16 (story)' }, { value: '4:5', label: '4:5 (portrait post)' }, { value: 'custom', label: 'Custom region (%)' }] },
      { id: 'anchor', label: 'Position', type: 'select', default: 'center', choices: [{ value: 'center', label: 'Center' }, { value: 'start', label: 'Top / left' }, { value: 'end', label: 'Bottom / right' }], showIf: { id: 'aspect', equals: ['1:1', '4:3', '3:2', '16:9', '9:16', '4:5'] } },
      { id: 'left', label: 'Left (%)', type: 'number', default: 10, min: 0, max: 99, step: 1, showIf: { id: 'aspect', equals: 'custom' } },
      { id: 'top', label: 'Top (%)', type: 'number', default: 10, min: 0, max: 99, step: 1, showIf: { id: 'aspect', equals: 'custom' } },
      { id: 'width', label: 'Width (%)', type: 'number', default: 80, min: 1, max: 100, step: 1, showIf: { id: 'aspect', equals: 'custom' } },
      { id: 'height', label: 'Height (%)', type: 'number', default: 80, min: 1, max: 100, step: 1, showIf: { id: 'aspect', equals: 'custom' } },
    ],
    keywords: ['crop', 'trim', 'aspect ratio', 'square', 'cut', 'image'],
  },
  {
    slug: 'image-rotate',
    name: 'Rotate & Flip Image',
    category: 'images',
    description: 'Rotate images by 90°, 180° or 270° and flip them horizontally or vertically. Batch-process photos without uploading them.',
    input: ['IMAGE'],
    output: ['IMAGE'],
    mode: 'file',
    accept: IMAGE_ACCEPT.IMAGE,
    maxSizeMB: 200,
    options: [
      { id: 'rotate', label: 'Rotate', type: 'select', default: '90', choices: [{ value: '0', label: 'None' }, { value: '90', label: '90° clockwise' }, { value: '180', label: '180°' }, { value: '270', label: '90° counter-clockwise' }] },
      { id: 'flipH', label: 'Flip horizontally', type: 'checkbox', default: false },
      { id: 'flipV', label: 'Flip vertically', type: 'checkbox', default: false },
    ],
    keywords: ['rotate', 'flip', 'mirror', 'orientation', 'image', 'turn'],
  },
  {
    slug: 'exif-remover',
    name: 'EXIF / Metadata Remover',
    category: 'images',
    description: 'Strip EXIF, GPS location and camera metadata from photos by re-encoding the pixels. Your photos are cleaned on your device.',
    input: ['JPG', 'PNG', 'WEBP'],
    output: ['JPG', 'PNG', 'WEBP'],
    mode: 'file',
    accept: 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp',
    maxSizeMB: 200,
    options: [qualityOption(0.95)],
    keywords: ['exif', 'metadata', 'gps', 'location', 'privacy', 'strip', 'remove', 'clean'],
    popular: true,
    note: 'The image is decoded and re-encoded, which drops all metadata (EXIF, GPS, XMP, ICC profiles). Rotation from the EXIF orientation tag is applied to the pixels first. JPG/WebP are re-compressed at the chosen quality.',
  },
  {
    slug: 'images-to-pdf',
    name: 'Images to PDF',
    category: 'pdf',
    description: 'Combine JPG, PNG, WebP and other images into a single PDF, one image per page, in the order you choose.',
    input: ['IMAGE'],
    output: ['PDF'],
    mode: 'file',
    combine: true,
    accept: IMAGE_ACCEPT.IMAGE,
    maxSizeMB: 200,
    options: [
      { id: 'pageSize', label: 'Page size', type: 'select', default: 'fit', choices: [{ value: 'fit', label: 'Fit to image' }, { value: 'a4', label: 'A4' }, { value: 'letter', label: 'US Letter' }] },
      { id: 'margin', label: 'Margin (pt)', type: 'number', default: 0, min: 0, max: 144, step: 1 },
    ],
    keywords: ['jpg to pdf', 'png to pdf', 'image to pdf', 'photos to pdf', 'combine', 'pdf'],
    popular: true,
    note: 'JPGs are embedded as-is (no re-compression) unless they need rotating; other formats are embedded losslessly as PNG.',
  },

  // ------------------------------------------------ pdf & docs
  {
    slug: 'merge-pdf',
    name: 'Merge PDF',
    category: 'pdf',
    description: 'Combine multiple PDF files into one document in the order you choose. Runs locally with pdf-lib — no upload, no watermark.',
    input: ['PDF'],
    output: ['PDF'],
    mode: 'file',
    combine: true,
    accept: 'application/pdf,.pdf',
    maxSizeMB: 500,
    keywords: ['merge', 'combine', 'join', 'pdf', 'append'],
    popular: true,
    note: 'Encrypted (password-protected) PDFs cannot be merged.',
  },
  {
    slug: 'split-pdf',
    name: 'Split PDF',
    category: 'pdf',
    description: 'Split a PDF into single pages or custom page ranges, or extract just the pages you need — all in your browser.',
    input: ['PDF'],
    output: ['PDF'],
    mode: 'file',
    accept: 'application/pdf,.pdf',
    maxSizeMB: 500,
    options: [
      { id: 'mode', label: 'Split mode', type: 'select', default: 'each', choices: [{ value: 'each', label: 'Every page as its own PDF' }, { value: 'ranges', label: 'Custom ranges (one PDF per range)' }, { value: 'extract', label: 'Extract pages into one PDF' }] },
      { id: 'ranges', label: 'Pages / ranges', type: 'text', default: '1-2,3', help: 'e.g. 1-3,5,8-10', showIf: { id: 'mode', equals: ['ranges', 'extract'] } },
    ],
    keywords: ['split', 'extract pages', 'separate', 'pdf', 'page range'],
    popular: true,
  },
  {
    slug: 'rotate-pdf',
    name: 'Rotate PDF',
    category: 'pdf',
    description: 'Rotate all or selected pages of a PDF by 90°, 180° or 270° and save it, without uploading the document.',
    input: ['PDF'],
    output: ['PDF'],
    mode: 'file',
    accept: 'application/pdf,.pdf',
    maxSizeMB: 500,
    options: [
      { id: 'angle', label: 'Rotate', type: 'select', default: '90', choices: [{ value: '90', label: '90° clockwise' }, { value: '180', label: '180°' }, { value: '270', label: '90° counter-clockwise' }] },
      { id: 'pages', label: 'Pages', type: 'text', default: '', help: 'e.g. 1,3-4. Leave empty for all pages.' },
    ],
    keywords: ['rotate', 'turn', 'orientation', 'pdf', 'landscape', 'portrait'],
  },
  {
    slug: 'optimize-pdf',
    name: 'Optimize PDF (lossless)',
    category: 'pdf',
    description: 'Re-save a PDF with compact object streams and remove unused objects. Lossless: images and text are untouched.',
    input: ['PDF'],
    output: ['PDF'],
    mode: 'file',
    accept: 'application/pdf,.pdf',
    maxSizeMB: 500,
    options: [{ id: 'stripMetadata', label: 'Remove document metadata (title, author, producer)', type: 'checkbox', default: false }],
    keywords: ['optimize', 'compress', 'reduce', 'pdf', 'smaller', 'size'],
    note: 'This is a lossless re-save with pdf-lib (object streams, dropped unreferenced objects). It does not downsample images, so savings are usually modest (0–30%) and some files may not shrink at all — if the result is larger you get the original back.',
  },
  pdfImage('JPG'),
  pdfImage('PNG'),
  pdfImage('WEBP'),
  {
    slug: 'pdf-to-text',
    name: 'PDF to Text',
    category: 'pdf',
    description: 'Extract the text layer of a PDF into a plain .txt file using pdf.js, page by page, without sending the PDF anywhere.',
    input: ['PDF'],
    output: ['TXT'],
    mode: 'file',
    accept: 'application/pdf,.pdf',
    maxSizeMB: 300,
    options: [{ id: 'pageBreaks', label: 'Mark page breaks', type: 'checkbox', default: true }],
    keywords: ['pdf to text', 'extract text', 'pdf to txt', 'copy text'],
    popular: true,
    note: 'Scanned PDFs (images of text) have no text layer; OCR is not included.',
  },
  textTool({
    slug: 'text-to-pdf',
    name: 'Text to PDF',
    category: 'text',
    description: 'Turn plain text into a clean, paginated PDF with your choice of font size and page format.',
    input: ['TXT'],
    output: ['PDF'],
    options: [
      { id: 'fontSize', label: 'Font size (pt)', type: 'number', default: 11, min: 6, max: 36, step: 1 },
      { id: 'font', label: 'Font', type: 'select', default: 'Helvetica', choices: [{ value: 'Helvetica', label: 'Helvetica (sans)' }, { value: 'TimesRoman', label: 'Times (serif)' }, { value: 'Courier', label: 'Courier (monospace)' }] },
      { id: 'pageSize', label: 'Page size', type: 'select', default: 'a4', choices: [{ value: 'a4', label: 'A4' }, { value: 'letter', label: 'US Letter' }] },
    ],
    keywords: ['text to pdf', 'txt to pdf', 'pdf', 'convert text'],
    note: 'Uses the 14 standard PDF fonts, which cover Western European (Latin-1) characters. Other characters are replaced with “?”.',
  }),
  textTool({
    slug: 'markdown-to-html',
    name: 'Markdown to HTML',
    category: 'pdf',
    description: 'Convert Markdown (GitHub-flavored) to clean HTML with marked, and preview it in a sandbox.',
    input: ['MARKDOWN'],
    output: ['HTML'],
    accept: '.md,.markdown,.txt,text/markdown,text/plain',
    options: [{ id: 'fullDoc', label: 'Wrap in a full HTML document', type: 'checkbox', default: false }],
    keywords: ['markdown', 'md to html', 'html', 'convert', 'gfm'],
  }),
  {
    slug: 'docx-to-html',
    name: 'DOCX to HTML',
    category: 'pdf',
    description: 'Convert Word .docx documents into clean semantic HTML (headings, lists, tables, images) using mammoth.js.',
    input: ['DOCX'],
    output: ['HTML'],
    mode: 'file',
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    maxSizeMB: 100,
    options: [{ id: 'fullDoc', label: 'Wrap in a full HTML document', type: 'checkbox', default: true }],
    keywords: ['docx', 'word', 'html', 'convert', 'doc to html'],
    note: 'mammoth focuses on semantic structure; exact fonts, colors and page layout are not preserved. Legacy .doc files are not supported.',
  },

  // ------------------------------------------------ data
  textTool({
    slug: 'csv-to-json',
    name: 'CSV to JSON',
    category: 'data',
    description: 'Convert CSV to JSON (array of objects or arrays) with PapaParse. Auto-detects delimiters and handles quoted fields.',
    input: ['CSV'],
    output: ['JSON'],
    accept: '.csv,.tsv,.txt,text/csv,text/plain',
    options: [
      { id: 'header', label: 'First row is a header', type: 'checkbox', default: true },
      { id: 'dynamicTyping', label: 'Convert numbers and booleans', type: 'checkbox', default: true },
      { id: 'indent', label: 'Indent', type: 'select', default: '2', choices: [{ value: '2', label: '2 spaces' }, { value: '4', label: '4 spaces' }, { value: '0', label: 'Minified' }] },
    ],
    keywords: ['csv', 'json', 'convert', 'spreadsheet', 'table'],
    popular: true,
  }),
  textTool({
    slug: 'json-to-csv',
    name: 'JSON to CSV',
    category: 'data',
    description: 'Convert a JSON array of objects into CSV with automatic column detection — ready for Excel or Google Sheets.',
    input: ['JSON'],
    output: ['CSV'],
    accept: '.json,application/json,text/plain',
    options: [{ id: 'delimiter', label: 'Delimiter', type: 'select', default: ',', choices: [{ value: ',', label: 'Comma' }, { value: ';', label: 'Semicolon' }, { value: '\t', label: 'Tab' }] }],
    keywords: ['json', 'csv', 'convert', 'excel', 'table'],
  }),
  textTool({
    slug: 'yaml-to-json',
    name: 'YAML to JSON',
    category: 'data',
    description: 'Convert YAML (configs, Kubernetes manifests, OpenAPI) to JSON with js-yaml, with clear error messages.',
    input: ['YAML'],
    output: ['JSON'],
    accept: '.yaml,.yml,text/yaml,text/plain',
    options: [{ id: 'indent', label: 'Indent', type: 'select', default: '2', choices: [{ value: '2', label: '2 spaces' }, { value: '4', label: '4 spaces' }, { value: '0', label: 'Minified' }] }],
    keywords: ['yaml', 'yml', 'json', 'convert', 'config'],
  }),
  textTool({
    slug: 'json-to-yaml',
    name: 'JSON to YAML',
    category: 'data',
    description: 'Convert JSON to readable YAML for configuration files and manifests.',
    input: ['JSON'],
    output: ['YAML'],
    accept: '.json,application/json,text/plain',
    keywords: ['json', 'yaml', 'yml', 'convert', 'config'],
  }),
  textTool({
    slug: 'json-formatter',
    name: 'JSON Formatter & Validator',
    category: 'data',
    description: 'Pretty-print, minify and validate JSON. Errors point to the line and column of the problem.',
    input: ['JSON'],
    output: ['JSON'],
    accept: '.json,application/json,text/plain',
    options: [
      { id: 'indent', label: 'Indent', type: 'select', default: '2', choices: [{ value: '2', label: '2 spaces' }, { value: '4', label: '4 spaces' }, { value: 'tab', label: 'Tab' }, { value: '0', label: 'Minify' }] },
      { id: 'sortKeys', label: 'Sort keys', type: 'checkbox', default: false },
    ],
    keywords: ['json', 'format', 'pretty print', 'beautify', 'validate', 'minify', 'lint'],
    popular: true,
  }),
  textTool({
    slug: 'xml-formatter',
    name: 'XML Formatter & Validator',
    category: 'data',
    description: 'Validate and pretty-print XML with your browser’s own XML parser. Shows parser errors clearly.',
    input: ['XML'],
    output: ['XML'],
    accept: '.xml,text/xml,application/xml,text/plain',
    options: [{ id: 'indent', label: 'Indent', type: 'select', default: '2', choices: [{ value: '2', label: '2 spaces' }, { value: '4', label: '4 spaces' }, { value: '0', label: 'Minify' }] }],
    keywords: ['xml', 'format', 'pretty print', 'validate', 'beautify'],
  }),
  textTool({
    slug: 'sql-formatter',
    name: 'SQL Formatter',
    category: 'data',
    description: 'Format SQL queries for readability, with dialects for PostgreSQL, MySQL, SQLite, BigQuery and more.',
    input: ['SQL'],
    output: ['SQL'],
    accept: '.sql,text/plain',
    options: [
      { id: 'language', label: 'Dialect', type: 'select', default: 'sql', choices: [{ value: 'sql', label: 'Standard SQL' }, { value: 'postgresql', label: 'PostgreSQL' }, { value: 'mysql', label: 'MySQL' }, { value: 'sqlite', label: 'SQLite' }, { value: 'bigquery', label: 'BigQuery' }, { value: 'tsql', label: 'SQL Server (T-SQL)' }] },
      { id: 'keywordCase', label: 'Keyword case', type: 'select', default: 'upper', choices: [{ value: 'upper', label: 'UPPER' }, { value: 'lower', label: 'lower' }, { value: 'preserve', label: 'Preserve' }] },
    ],
    keywords: ['sql', 'format', 'beautify', 'query', 'pretty print'],
  }),
  {
    slug: 'xlsx-to-csv',
    name: 'Excel (XLSX) to CSV',
    category: 'data',
    description: 'Convert every sheet of an Excel workbook (XLSX, XLS, ODS) to CSV with SheetJS — locally, without uploading.',
    input: ['XLSX'],
    output: ['CSV'],
    mode: 'file',
    accept: '.xlsx,.xls,.xlsm,.ods,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel',
    maxSizeMB: 100,
    keywords: ['excel', 'xlsx', 'xls', 'csv', 'spreadsheet', 'convert'],
    popular: true,
  },
  {
    slug: 'xlsx-to-json',
    name: 'Excel (XLSX) to JSON',
    category: 'data',
    description: 'Convert Excel workbook sheets into JSON arrays of rows keyed by the header row, using SheetJS.',
    input: ['XLSX'],
    output: ['JSON'],
    mode: 'file',
    accept: '.xlsx,.xls,.xlsm,.ods,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel',
    maxSizeMB: 100,
    keywords: ['excel', 'xlsx', 'json', 'spreadsheet', 'convert'],
  },

  // ------------------------------------------------ developer
  textTool({
    slug: 'base64',
    name: 'Base64 Encode / Decode',
    category: 'developer',
    description: 'Encode text to Base64 or decode Base64 back to text (UTF-8 safe, URL-safe variant supported).',
    input: ['TXT'],
    output: ['BASE64'],
    options: [
      { id: 'direction', label: 'Direction', type: 'select', default: 'encode', choices: [{ value: 'encode', label: 'Encode' }, { value: 'decode', label: 'Decode' }] },
      { id: 'urlSafe', label: 'URL-safe alphabet (-_)', type: 'checkbox', default: false },
    ],
    keywords: ['base64', 'encode', 'decode', 'btoa', 'atob'],
    popular: true,
  }),
  textTool({
    slug: 'url-encode',
    name: 'URL Encode / Decode',
    category: 'developer',
    description: 'Percent-encode or decode URLs and query-string components.',
    input: ['TXT'],
    output: ['TXT'],
    options: [
      { id: 'direction', label: 'Direction', type: 'select', default: 'encode', choices: [{ value: 'encode', label: 'Encode' }, { value: 'decode', label: 'Decode' }] },
      { id: 'component', label: 'Encode as component (also escapes / ? & =)', type: 'checkbox', default: true },
    ],
    keywords: ['url', 'percent encoding', 'encodeURIComponent', 'decode', 'query string'],
  }),
  textTool({
    slug: 'hex-encode',
    name: 'Text ↔ Hex',
    category: 'developer',
    description: 'Convert text to hexadecimal bytes (UTF-8) or decode hex back to text.',
    input: ['TXT'],
    output: ['TXT'],
    options: [
      { id: 'direction', label: 'Direction', type: 'select', default: 'encode', choices: [{ value: 'encode', label: 'Text → Hex' }, { value: 'decode', label: 'Hex → Text' }] },
      { id: 'separator', label: 'Separator', type: 'select', default: ' ', choices: [{ value: ' ', label: 'Space' }, { value: '', label: 'None' }] },
    ],
    keywords: ['hex', 'hexadecimal', 'bytes', 'encode', 'decode', 'text to hex'],
  }),
  textTool({
    slug: 'binary-encode',
    name: 'Text ↔ Binary',
    category: 'developer',
    description: 'Convert text to 8-bit binary (UTF-8) or decode binary strings back into text.',
    input: ['TXT'],
    output: ['TXT'],
    options: [{ id: 'direction', label: 'Direction', type: 'select', default: 'encode', choices: [{ value: 'encode', label: 'Text → Binary' }, { value: 'decode', label: 'Binary → Text' }] }],
    keywords: ['binary', 'bits', 'encode', 'decode', 'text to binary', '01'],
  }),
  {
    slug: 'hash-generator',
    name: 'Hash Generator (MD5, SHA)',
    category: 'developer',
    description: 'Compute MD5, SHA-1, SHA-256 and SHA-512 hashes of text or files. Files are hashed locally — verify downloads safely.',
    input: ['TXT', 'FILE'],
    output: ['TXT'],
    mode: 'custom',
    maxSizeMB: 2000,
    keywords: ['hash', 'md5', 'sha1', 'sha256', 'sha512', 'checksum', 'digest'],
    popular: true,
  },
  textTool({
    slug: 'jwt-decoder',
    name: 'JWT Decoder',
    category: 'developer',
    description: 'Decode JSON Web Tokens to inspect the header, payload and expiry. Tokens never leave your browser.',
    input: ['TXT'],
    output: ['JSON'],
    keywords: ['jwt', 'json web token', 'decode', 'bearer', 'claims', 'oauth'],
    note: 'Decoding only: signatures are not verified.',
  }),
  { slug: 'uuid-generator', name: 'UUID Generator', category: 'developer', description: 'Generate random v4 UUIDs (and time-ordered v7) in bulk with the browser’s cryptographic RNG.', input: [], output: ['TXT'], mode: 'custom', keywords: ['uuid', 'guid', 'random', 'v4', 'v7', 'identifier'] },
  { slug: 'regex-tester', name: 'Regex Tester', category: 'developer', description: 'Test JavaScript regular expressions live with highlighted matches, capture groups and flags.', input: ['TXT'], output: [], mode: 'custom', keywords: ['regex', 'regular expression', 'regexp', 'test', 'match'] },
  { slug: 'diff-checker', name: 'Diff Checker', category: 'developer', description: 'Compare two texts and see added and removed lines or words highlighted, side by side.', input: ['TXT'], output: [], mode: 'custom', keywords: ['diff', 'compare', 'difference', 'text compare'] },
  { slug: 'timestamp-converter', name: 'Unix Timestamp Converter', category: 'developer', description: 'Convert Unix timestamps (seconds or milliseconds) to dates and dates back to timestamps, in UTC and local time.', input: [], output: [], mode: 'custom', keywords: ['timestamp', 'unix', 'epoch', 'date', 'time', 'convert'] },

  // ------------------------------------------------ text
  { slug: 'word-counter', name: 'Word Counter', category: 'text', description: 'Count words, characters, sentences, paragraphs and reading time as you type or paste.', input: ['TXT'], output: [], mode: 'custom', accept: '.txt,.md,text/plain', keywords: ['word count', 'character count', 'letters', 'reading time'] },
  textTool({
    slug: 'case-converter',
    name: 'Case Converter',
    category: 'text',
    description: 'Convert text to UPPERCASE, lowercase, Title Case, Sentence case, camelCase, snake_case and kebab-case.',
    input: ['TXT'],
    output: ['TXT'],
    options: [{ id: 'case', label: 'Case', type: 'select', default: 'title', choices: [{ value: 'upper', label: 'UPPERCASE' }, { value: 'lower', label: 'lowercase' }, { value: 'title', label: 'Title Case' }, { value: 'sentence', label: 'Sentence case' }, { value: 'camel', label: 'camelCase' }, { value: 'pascal', label: 'PascalCase' }, { value: 'snake', label: 'snake_case' }, { value: 'kebab', label: 'kebab-case' }, { value: 'constant', label: 'CONSTANT_CASE' }] }],
    keywords: ['case', 'uppercase', 'lowercase', 'title case', 'camelcase', 'snake case'],
  }),
  { slug: 'markdown-editor', name: 'Markdown Editor & Preview', category: 'text', description: 'Write Markdown with a live, sandboxed preview, then download it as .md or .html.', input: ['MARKDOWN'], output: ['HTML'], mode: 'custom', accept: '.md,.markdown,.txt', keywords: ['markdown', 'editor', 'preview', 'md', 'write'] },

  // ------------------------------------------------ archives
  {
    slug: 'create-zip',
    name: 'Create ZIP',
    category: 'archives',
    description: 'Bundle any files into a ZIP archive with adjustable compression, without uploading them.',
    input: ['FILE'],
    output: ['ZIP'],
    mode: 'file',
    combine: true,
    accept: '*/*',
    maxSizeMB: 1000,
    options: [{ id: 'level', label: 'Compression', type: 'select', default: '6', choices: [{ value: '0', label: 'Store (no compression)' }, { value: '1', label: 'Fast' }, { value: '6', label: 'Normal' }, { value: '9', label: 'Maximum' }] }],
    keywords: ['zip', 'compress', 'archive', 'bundle', 'create zip'],
    popular: true,
  },
  {
    slug: 'extract-zip',
    name: 'Extract ZIP',
    category: 'archives',
    description: 'Open a ZIP archive and download individual files from it, right in your browser.',
    input: ['ZIP'],
    output: ['FILE'],
    mode: 'file',
    accept: '.zip,application/zip',
    maxSizeMB: 1000,
    keywords: ['unzip', 'extract', 'zip', 'open zip', 'decompress'],
    note: 'Encrypted ZIPs and ZIP64 archives over 4 GB are not supported.',
  },
  {
    slug: 'gzip-compress',
    name: 'GZIP Compress',
    category: 'archives',
    description: 'Compress any file to .gz with GZIP (Deflate) using fflate.',
    input: ['FILE'],
    output: ['GZIP'],
    mode: 'file',
    accept: '*/*',
    maxSizeMB: 1000,
    options: [{ id: 'level', label: 'Compression level', type: 'range', default: 6, min: 1, max: 9, step: 1 }],
    keywords: ['gzip', 'gz', 'compress', 'deflate'],
  },
  {
    slug: 'gunzip',
    name: 'GUNZIP (Extract .gz)',
    category: 'archives',
    description: 'Decompress .gz files back to the original file in your browser.',
    input: ['GZIP'],
    output: ['FILE'],
    mode: 'file',
    accept: '.gz,.gzip,.tgz,application/gzip',
    maxSizeMB: 1000,
    keywords: ['gunzip', 'gz', 'decompress', 'extract'],
  },
  {
    slug: 'extract-tar',
    name: 'Extract TAR / TAR.GZ',
    category: 'archives',
    description: 'List and extract files from .tar and .tar.gz/.tgz archives without installing anything.',
    input: ['TAR'],
    output: ['FILE'],
    mode: 'file',
    accept: '.tar,.tgz,.gz,application/x-tar',
    maxSizeMB: 1000,
    keywords: ['tar', 'tgz', 'tar.gz', 'extract', 'untar'],
  },

  // ------------------------------------------------ ebooks
  {
    slug: 'cbz-to-pdf',
    name: 'CBZ to PDF',
    category: 'ebooks',
    description: 'Convert CBZ comic archives into a PDF with one page per image, in natural reading order.',
    input: ['CBZ'],
    output: ['PDF'],
    mode: 'file',
    accept: '.cbz,.zip',
    maxSizeMB: 1000,
    keywords: ['cbz', 'comic', 'pdf', 'manga', 'convert'],
    note: 'CBR (RAR) comics are not supported yet.',
  },
  {
    slug: 'epub-to-txt',
    name: 'EPUB to Text',
    category: 'ebooks',
    description: 'Extract the readable text of a DRM-free EPUB e-book, chapter by chapter in spine order.',
    input: ['EPUB'],
    output: ['TXT'],
    mode: 'file',
    accept: '.epub,application/epub+zip',
    maxSizeMB: 200,
    keywords: ['epub', 'ebook', 'text', 'txt', 'extract'],
    note: 'DRM-protected e-books cannot be read.',
  },

  // ------------------------------------------------ fonts
  {
    slug: 'ttf-to-woff',
    name: 'TTF/OTF to WOFF',
    category: 'fonts',
    description: 'Convert TrueType or OpenType fonts to compressed WOFF web fonts for @font-face.',
    input: ['TTF'],
    output: ['WOFF'],
    mode: 'file',
    accept: '.ttf,.otf,font/ttf,font/otf',
    maxSizeMB: 50,
    keywords: ['ttf', 'otf', 'woff', 'web font', 'font-face', 'convert'],
    note: 'Produces WOFF 1.0 (zlib). WOFF2 (Brotli) is on the roadmap.',
  },
  {
    slug: 'woff-to-ttf',
    name: 'WOFF to TTF/OTF',
    category: 'fonts',
    description: 'Unpack WOFF web fonts back to installable TrueType/OpenType font files.',
    input: ['WOFF'],
    output: ['TTF'],
    mode: 'file',
    accept: '.woff,font/woff',
    maxSizeMB: 50,
    keywords: ['woff', 'ttf', 'otf', 'font', 'convert', 'install'],
    note: 'WOFF 1.0 only; WOFF2 input is on the roadmap.',
  },

  // ------------------------------------------------ audio
  {
    slug: 'audio-to-wav',
    name: 'Audio to WAV',
    category: 'audio-video',
    description: 'Convert MP3, M4A/AAC, OGG, Opus or FLAC to uncompressed WAV with your browser’s built-in audio decoders.',
    input: ['AUDIO'],
    output: ['WAV'],
    mode: 'file',
    accept: 'audio/*,.mp3,.m4a,.aac,.ogg,.oga,.opus,.flac,.wav,.webm',
    maxSizeMB: 300,
    options: [
      { id: 'sampleRate', label: 'Sample rate', type: 'select', default: '44100', choices: [{ value: '44100', label: '44.1 kHz' }, { value: '48000', label: '48 kHz' }, { value: '22050', label: '22.05 kHz' }, { value: '16000', label: '16 kHz (speech)' }] },
      { id: 'channels', label: 'Channels', type: 'select', default: 'keep', choices: [{ value: 'keep', label: 'Keep' }, { value: '1', label: 'Mono' }, { value: '2', label: 'Stereo' }] },
    ],
    keywords: ['audio', 'wav', 'mp3 to wav', 'm4a to wav', 'convert', 'pcm'],
    note: 'Which inputs work depends on your browser’s codecs (Chrome and Firefox decode MP3, AAC, Ogg Vorbis, Opus and FLAC). Output is 16-bit PCM.',
  },
];

/** Planned tools that are NOT shipped. Shown on /changelog and in the README, never as working tools. */
export const COMING_SOON: { name: string; category: Category; reason: string }[] = [
  { name: 'Video & audio conversion (MP4, MOV, MP3 encoding) via ffmpeg.wasm', category: 'audio-video', reason: 'The ffmpeg core is ~30 MB and multi-threading needs cross-origin isolation headers GitHub Pages cannot send.' },
  { name: 'WOFF2 fonts', category: 'fonts', reason: 'Needs a Brotli/WOFF2 WebAssembly encoder.' },
  { name: 'EPUB ↔ MOBI / AZW3', category: 'ebooks', reason: 'No reliable client-side MOBI writer yet.' },
  { name: 'RAR / 7z extraction (incl. CBR)', category: 'archives', reason: 'Requires a libarchive WebAssembly build.' },
  { name: 'PPTX conversion', category: 'pdf', reason: 'No faithful client-side PowerPoint renderer.' },
  { name: 'Unlock / redact PDF', category: 'pdf', reason: 'Needs decryption and true content removal, not just covering text.' },
  { name: 'AVIF / JPEG XL encoding', category: 'images', reason: 'Browsers can decode these but not encode them; needs WebAssembly encoders.' },
  { name: 'OCR for scanned PDFs', category: 'pdf', reason: 'Tesseract language data is large; planned as an optional download.' },
];

export const TOOL_MAP: Record<string, ToolMeta> = Object.fromEntries(TOOLS.map((t) => [t.slug, t]));

export const getTool = (slug: string | undefined): ToolMeta | undefined => (slug ? TOOL_MAP[slug] : undefined);
export const getCategory = (slug: string | undefined): CategoryMeta | undefined => CATEGORIES.find((c) => c.slug === slug);
export const toolsInCategory = (c: Category) => TOOLS.filter((t) => t.category === c);
export const formatLabel = label;

/** Tools related to the given tool: same input or output format first, then same category. */
export function relatedTools(tool: ToolMeta, n = 6): ToolMeta[] {
  const score = (t: ToolMeta) =>
    (t.input.some((f) => tool.input.includes(f)) ? 2 : 0) +
    (t.output.some((f) => tool.output.includes(f)) ? 1 : 0) +
    (t.category === tool.category ? 1 : 0);
  return TOOLS.filter((t) => t.slug !== tool.slug)
    .map((t) => [t, score(t)] as const)
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([t]) => t);
}
