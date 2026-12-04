/**
 * Short, factual descriptions of file formats. Used to generate unique
 * per-tool copy (how-to, FAQ) for both the app and the prerendered pages.
 * Pure data: safe to import from vite.config.ts.
 */
export interface FormatInfo {
  name: string;
  /** One-sentence description. */
  about: string;
  /** Is the format lossy (true), lossless (false) or not an image/media format (undefined)? */
  lossy?: boolean;
  transparency?: boolean;
}

export const FORMATS: Record<string, FormatInfo> = {
  JPG: { name: 'JPG', about: 'JPEG is the most widely supported photo format; it uses lossy compression and has no transparency.', lossy: true, transparency: false },
  PNG: { name: 'PNG', about: 'PNG is a lossless raster format with full alpha transparency, ideal for screenshots, logos and graphics.', lossy: false, transparency: true },
  WEBP: { name: 'WebP', about: 'WebP is a modern web image format by Google that supports lossy and lossless compression plus transparency, usually 25–35% smaller than JPEG.', lossy: true, transparency: true },
  AVIF: { name: 'AVIF', about: 'AVIF is an AV1-based image format with excellent compression; browsers can decode it natively but not every app can open it.', lossy: true, transparency: true },
  BMP: { name: 'BMP', about: 'BMP is an old, usually uncompressed Windows bitmap format; files are large but simple.', lossy: false, transparency: false },
  GIF: { name: 'GIF', about: 'GIF is a 256-color format best known for simple animations; it is limited to a palette of 256 colors.', lossy: false, transparency: true },
  SVG: { name: 'SVG', about: 'SVG is an XML-based vector format that scales to any size without blurring.', lossy: false, transparency: true },
  ICO: { name: 'ICO', about: 'ICO is the Windows icon container used for favicons; one file holds several sizes.', lossy: false, transparency: true },
  HEIC: { name: 'HEIC', about: 'HEIC (HEIF) is the default photo format on iPhones; it is efficient but poorly supported outside Apple devices.', lossy: true, transparency: false },
  TIFF: { name: 'TIFF', about: 'TIFF is a flexible, often uncompressed format used in scanning, printing and professional photography.', lossy: false, transparency: true },
  JXL: { name: 'JPEG XL', about: 'JPEG XL is a next-generation image format with lossless JPEG recompression; few browsers can display it yet.', lossy: true, transparency: true },
  IMAGE: { name: 'Image', about: 'Common raster image formats (JPG, PNG, WebP, AVIF, GIF, BMP) are decoded natively by your browser.' },
  PDF: { name: 'PDF', about: 'PDF is a fixed-layout document format that looks the same on every device.' },
  TXT: { name: 'Text', about: 'Plain text has no formatting, just characters.' },
  HTML: { name: 'HTML', about: 'HTML is the markup language of web pages.' },
  MARKDOWN: { name: 'Markdown', about: 'Markdown is a lightweight plain-text syntax for headings, lists, links and emphasis.' },
  DOCX: { name: 'DOCX', about: 'DOCX is the Microsoft Word document format (a ZIP of XML files).' },
  XLSX: { name: 'XLSX', about: 'XLSX is the Microsoft Excel workbook format; one file can hold many sheets.' },
  CSV: { name: 'CSV', about: 'CSV stores tables as comma-separated plain text, one row per line.' },
  JSON: { name: 'JSON', about: 'JSON is a lightweight data-interchange format built from objects, arrays, strings and numbers.' },
  YAML: { name: 'YAML', about: 'YAML is a human-friendly data format often used for configuration files.' },
  XML: { name: 'XML', about: 'XML is a markup language for structured documents and data.' },
  SQL: { name: 'SQL', about: 'SQL is the standard language for querying relational databases.' },
  ZIP: { name: 'ZIP', about: 'ZIP is the most common archive format, bundling many files with Deflate compression.' },
  GZIP: { name: 'GZIP', about: 'GZIP compresses a single file or stream with Deflate; it is common on Linux and the web.' },
  TAR: { name: 'TAR', about: 'TAR bundles files into one archive without compression; it is often combined with GZIP (.tar.gz).' },
  CBZ: { name: 'CBZ', about: 'CBZ is a comic-book archive: a ZIP file of page images in reading order.' },
  EPUB: { name: 'EPUB', about: 'EPUB is the open e-book standard: a ZIP of XHTML chapters plus metadata.' },
  TTF: { name: 'TTF/OTF', about: 'TrueType and OpenType are the standard desktop font formats (SFNT).' },
  WOFF: { name: 'WOFF', about: 'WOFF is a web font wrapper around TrueType/OpenType that compresses each table with zlib.' },
  AUDIO: { name: 'Audio', about: 'Common audio formats (MP3, AAC/M4A, OGG, Opus, FLAC, WAV) are decoded by your browser.' },
  WAV: { name: 'WAV', about: 'WAV stores uncompressed PCM audio that every editor can open.' },
  BASE64: { name: 'Base64', about: 'Base64 encodes binary data as plain ASCII text so it can be embedded in text formats.' },
};
