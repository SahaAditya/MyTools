declare module 'libheif-js/libheif-wasm/libheif-bundle.mjs' {
  const factory: (opts?: object) => Promise<unknown>;
  export default factory;
}

declare module 'utif' {
  interface IFD {
    width: number;
    height: number;
    [key: string]: unknown;
  }
  const UTIF: {
    decode(buf: ArrayBuffer): IFD[];
    decodeImage(buf: ArrayBuffer, ifd: IFD): void;
    toRGBA8(ifd: IFD): Uint8Array;
  };
  export default UTIF;
}

declare module 'mammoth/mammoth.browser' {
  const mammoth: {
    convertToHtml(input: { arrayBuffer: ArrayBuffer }, options?: object): Promise<{ value: string; messages: { type: string; message: string }[] }>;
  };
  export default mammoth;
}
