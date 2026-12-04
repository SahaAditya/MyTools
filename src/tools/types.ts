import type { ComponentType } from 'react';
import type { OptionValue, ToolMeta } from './registry';

export type Options = Record<string, OptionValue>;

export interface OutputFile {
  name: string;
  blob: Blob;
  /** Optional text to preview/copy (e.g. Base64, extracted text). */
  text?: string;
}

export interface RunContext {
  progress(fraction: number, label?: string): void;
}

export interface FileImpl {
  kind: 'file';
  /** Called when the tool page mounts: load libraries, start workers, warm WASM. */
  prepare?(): Promise<void>;
  /** Batch mode: one input file -> outputs. */
  run?(file: File, opts: Options, ctx: RunContext): Promise<OutputFile[]>;
  /** Combine mode: all files -> outputs. */
  runAll?(files: File[], opts: Options, ctx: RunContext): Promise<OutputFile[]>;
}

export interface TextResult {
  text?: string;
  /** Downloadable file result (e.g. text -> PDF). */
  file?: OutputFile;
  /** HTML to show in a sandboxed preview iframe. */
  html?: string;
  /** File name + MIME for downloading `text`. */
  downloadName?: string;
  mime?: string;
}

export interface TextImpl {
  kind: 'text';
  prepare?(): Promise<void>;
  run(input: string, opts: Options): Promise<TextResult> | TextResult;
  /** Example input shown as placeholder / "Try an example". */
  example?: string;
}

export interface CustomImpl {
  kind: 'custom';
  prepare?(): Promise<void>;
  Component: ComponentType<{ tool: ToolMeta }>;
}

export type ToolImpl = FileImpl | TextImpl | CustomImpl;

export interface CategoryModule {
  tools: Record<string, ToolImpl>;
}
