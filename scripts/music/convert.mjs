#!/usr/bin/env node
// Turns songs into the game's 8-bit console sound and lists them for the in-game player.
//
//   1. put the songs in music-src/ (any format macOS can read: wav, aiff, mp3, m4a, flac)
//      name them "Artist - Title.ext" so the player can show who and what
//   2. node scripts/music/convert.mjs            (macOS: uses the built-in afconvert)
//   3. the results land in assets/music/*.m4a and assets/music/playlist.json is rewritten
//
// The sound: 8-bit, like a sample played back on an 8-bit machine: the detail rounded to 256 steps
// (that hiss and crunch), the rate held down to about 10.7 kHz (the aliasing ring) and a low-pass
// for the dull top end. The file itself stays 16-bit 32 kHz so every browser plays it.
//   --bits 8       bit depth of the grit (16 = none, 10 = milder, 6 = harsher)  default 8
//   --lp 5500      low-pass cutoff in Hz                                         default 5500
//   --hold 3       sample-and-hold factor (32 kHz / 3 ≈ 10.7 kHz)                default 3
//   --clean        only convert to 16-bit 32 kHz, no colouring
//   --kbps 160     AAC bitrate of the web file                             default 160
// music-src/ is git-ignored: the masters never go into the repository, only the converted files.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SRC = path.join(root, 'music-src'), OUT = path.join(root, 'assets/music');
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? Number(args[i + 1]) : def; };
const CLEAN = args.includes('--clean');
const BITS = opt('bits', 8), LP = opt('lp', 5500), HOLD = Math.max(1, Math.round(opt('hold', 3))), KBPS = opt('kbps', 160);
const RATE = 32000;

const slug = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'track';

// a 16-bit PCM WAVE file: find the fmt and data chunks
function readWav(file) {
  const b = fs.readFileSync(file);
  let o = 12, ch = 2, data = null;
  while (o + 8 <= b.length) {
    const id = b.toString('ascii', o, o + 4), size = b.readUInt32LE(o + 4);
    if (id === 'fmt ') ch = b.readUInt16LE(o + 10);
    if (id === 'data') { data = b.subarray(o + 8, o + 8 + size); break; }
    o += 8 + size + (size & 1);
  }
  if (!data) throw new Error('no audio data in ' + file);
  const n = Math.floor(data.length / 2 / ch);
  const chans = Array.from({ length: ch }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) chans[c][i] = data.readInt16LE((i * ch + c) * 2) / 32768;
  return chans;
}
function writeWav(file, chans) {
  const ch = chans.length, n = chans[0].length, bytes = n * ch * 2;
  const b = Buffer.alloc(44 + bytes);
  b.write('RIFF', 0); b.writeUInt32LE(36 + bytes, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(ch, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * ch * 2, 28); b.writeUInt16LE(ch * 2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(bytes, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(chans[c][i] * 32767))), 44 + (i * ch + c) * 2);
  fs.writeFileSync(file, b);
}

// the colouring: a 2-pole low-pass, sample-and-hold, fewer bits, then back up to full level
function colour(chans) {
  const w = Math.tan(Math.PI * Math.min(LP, RATE * 0.45) / RATE), q = Math.SQRT1_2;
  const k = 1 / (1 + w / q + w * w), b0 = w * w * k, b1 = 2 * b0, a1 = 2 * (w * w - 1) * k, a2 = (1 - w / q + w * w) * k;
  const step = 2 / 2 ** BITS;
  for (const x of chans) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, held = 0;
    for (let i = 0; i < x.length; i++) {
      const y = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y;
      if (i % HOLD === 0) held = BITS < 16 ? Math.round(y / step) * step : y;
      x[i] = held;
    }
  }
  return chans;
}
function normalise(chans, peakDb = -1) {
  let peak = 0;
  for (const x of chans) for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  const g = peak > 0 ? 10 ** (peakDb / 20) / peak : 1;
  for (const x of chans) for (let i = 0; i < x.length; i++) x[i] *= g;
  return chans;
}

if (!fs.existsSync(SRC)) { fs.mkdirSync(SRC, { recursive: true }); console.log('music-src/ created: put the songs in it and run again'); process.exit(0); }
const files = fs.readdirSync(SRC).filter((f) => /\.(wav|aif|aiff|mp3|m4a|aac|flac|caf)$/i.test(f)).sort();
if (!files.length) { console.log('no songs in music-src/'); process.exit(0); }
fs.mkdirSync(OUT, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'co-music-'));
const tracks = [];
for (const f of files) {
  const base = f.replace(/\.[^.]+$/, '');
  const [artist, title] = base.includes(' - ') ? base.split(' - ', 2) : ['Crash Out', base];
  const name = slug(base), dec = path.join(tmp, name + '.wav'), proc = path.join(tmp, name + '-16.wav'), out = path.join(OUT, name + '.m4a');
  process.stdout.write(`${f} → assets/music/${name}.m4a … `);
  execFileSync('afconvert', ['-f', 'WAVE', '-d', `LEI16@${RATE}`, '-c', '2', path.join(SRC, f), dec]);
  let chans = readWav(dec);
  if (!CLEAN) chans = colour(chans);
  writeWav(proc, normalise(chans));
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', String(KBPS * 1000), '-s', '0', proc, out]);
  const secs = Math.round(chans[0].length / RATE);
  tracks.push({ file: `assets/music/${name}.m4a`, artist: artist.trim(), title: title.trim(), length: secs });
  console.log(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`);
}
fs.rmSync(tmp, { recursive: true, force: true });
fs.writeFileSync(path.join(OUT, 'playlist.json'), JSON.stringify({ tracks }, null, 2) + '\n');
console.log(`${tracks.length} track(s) in assets/music/playlist.json${CLEAN ? ' (clean 16-bit)' : ` (8-bit colour: ${BITS} bit, low-pass ${LP} Hz, hold ${HOLD})`}`);
