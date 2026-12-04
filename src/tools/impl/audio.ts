import type { ToolImpl } from '../types';
import { withExt } from '../../lib/util';

function encodeWav(buf: AudioBuffer): Uint8Array {
  const ch = buf.numberOfChannels, len = buf.length, rate = buf.sampleRate;
  const dataSize = len * ch * 2;
  const out = new Uint8Array(44 + dataSize);
  const v = new DataView(out.buffer);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + dataSize, true); w(8, 'WAVE');
  w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, dataSize, true);
  const chans = Array.from({ length: ch }, (_, i) => buf.getChannelData(i));
  let o = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, chans[c][i]));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return out;
}

export const tools: Record<string, ToolImpl> = {
  'audio-to-wav': {
    kind: 'file',
    async run(file, opts, ctx) {
      const rate = Number(opts.sampleRate) || 44100;
      ctx.progress(0.1, 'Decoding…');
      let decoded: AudioBuffer;
      try {
        decoded = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await file.arrayBuffer());
      } catch {
        throw new Error('Your browser cannot decode this audio file (unsupported codec or corrupt file).');
      }
      const channels = opts.channels === 'keep' || !opts.channels ? Math.min(decoded.numberOfChannels, 2) : Number(opts.channels);
      ctx.progress(0.5, 'Resampling…');
      const off = new OfflineAudioContext(channels, Math.ceil(decoded.duration * rate), rate);
      const src = off.createBufferSource();
      src.buffer = decoded;
      src.connect(off.destination);
      src.start();
      const rendered = await off.startRendering();
      ctx.progress(0.9, 'Encoding WAV…');
      return [{ name: withExt(file.name, 'wav'), blob: new Blob([encodeWav(rendered) as BlobPart], { type: 'audio/wav' }) }];
    },
  },
};
