// Fastest CSV dedupe in Node: one read, one byte scan, one write.
// Contract: header printed once unchanged; exact duplicate data rows
// (compared as whole lines) removed, first occurrence and original
// order kept; a single trailing empty line ignored; every output
// line ends in a newline. No CSV field parsing: quoting is just bytes
// inside the line, so a quoted comma never splits a row.
//
// Why not split()+Set? That allocates one string per row plus a join
// copy. Here rows stay as (start,length) ranges in the input Buffer:
// an open-addressing hash table (FNV-1a over the row bytes, exact
// byte compare on collision, so hash clashes can never drop a row)
// remembers first occurrences, and kept rows are copied straight
// into a preallocated output Buffer. Zero per-row allocation.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const IN = process.env.INPUT_DIR || '/input';
const OUT = process.env.OUTPUT_DIR || '/output';
mkdirSync(OUT, { recursive: true });

function dedupe(buf) {
  const len = buf.length;
  if (!len) return buf;
  const out = Buffer.allocUnsafe(len + 1);
  let w = 0;
  // Header: copy unchanged, guarantee its newline.
  let nl = buf.indexOf(10);
  if (nl === -1) { buf.copy(out, 0); out[len] = 10; return out.subarray(0, len + 1); }
  buf.copy(out, 0, 0, nl + 1);
  w = nl + 1;
  // Data range [start, limit): drop the final newline, then one
  // trailing empty line if present.
  let limit = len;
  if (buf[limit - 1] === 10) limit--;
  if (limit > w && buf[limit - 1] === 10) limit--;
  if (limit <= w) return out.subarray(0, w);

  // Hash table sized from input bytes (a CSV row averages well over
  // 16 bytes); grows by rehash if short rows fill it past 70%, so
  // the table stays lean on normal rows and correct on tiny ones.
  let cap = 16;
  while (cap * 16 < len) cap <<= 1;
  let starts = new Int32Array(cap).fill(-1);
  let lens = new Int32Array(cap);
  let used = 0;
  const hash = (s, n) => {
    // FNV-1a, four bytes per step via unaligned word reads.
    let h = 2166136261 ^ n;
    let i = 0;
    for (; i + 4 <= n; i += 4) h = Math.imul(h ^ buf.readUInt32LE(s + i), 16777619);
    for (; i < n; i++) h = Math.imul(h ^ buf[s + i], 16777619);
    return h ^ (h >>> 16);
  };
  const grow = () => {
    const oldS = starts, oldL = lens;
    cap <<= 1;
    starts = new Int32Array(cap).fill(-1);
    lens = new Int32Array(cap);
    for (let i = 0; i < oldS.length; i++) {
      const s = oldS[i];
      if (s === -1) continue;
      let slot = hash(s, oldL[i]) & (cap - 1);
      while (starts[slot] !== -1) slot = (slot + 1) & (cap - 1);
      starts[slot] = s;
      lens[slot] = oldL[i];
    }
  };

  let s = w;
  while (s <= limit) {
    let e = buf.indexOf(10, s);
    if (e === -1 || e > limit) e = limit;
    const n = e - s;
    let slot = hash(s, n) & (cap - 1);
    let dup = false;
    while (starts[slot] !== -1) {
      if (lens[slot] === n && buf.compare(buf, s, e, starts[slot], starts[slot] + n) === 0) {
        dup = true;
        break;
      }
      slot = (slot + 1) & (cap - 1);
    }
    if (!dup) {
      starts[slot] = s;
      lens[slot] = n;
      if (++used * 10 > cap * 7) grow();
      buf.copy(out, w, s, e);
      w += n;
      out[w++] = 10;
    }
    if (e === limit) break;
    s = e + 1;
  }
  return out.subarray(0, w);
}

for (const name of readdirSync(IN)) {
  if (!name.endsWith('.in')) continue;
  writeFileSync(`${OUT}/${name.slice(0, -3)}.out`, dedupe(readFileSync(`${IN}/${name}`)));
}
