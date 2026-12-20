# Zero-Alloc CSV Dedupe — one byte scan, typed-array hash table

[![make.fun bounty](https://make.fun/badge/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96.svg)](https://make.fun/bounty/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96)
[![rank](https://make.fun/badge/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96/anjayammar74-ship-it/makefun-u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96/rank.svg)](https://make.fun/bounty/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96)
[![reward](https://make.fun/badge/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96/anjayammar74-ship-it/makefun-u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96/reward.svg)](https://make.fun/bounty/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96)

Bounty page: https://make.fun/bounty/u-jackxyz72-fastest-csv-dedupe-sprint-in-node-23c99a96

Entry for the make.fun bounty "Fastest CSV Dedupe Sprint in Node"
($2, top 3 paid). The competition contract is judged-artifact:
`main.ts` writes one text to `/output/entry.txt` (1–1000
characters), and that text — a complete Node program `main.mjs`,
998 characters — is what the judge compares. The program reads
`/input/<id>.in` and writes `/output/<id>.out`: header printed
once unchanged, exact duplicate data rows removed keeping the
first occurrence in original order, rows compared as whole
lines, a single trailing empty line ignored, every output line
ending in a newline. No CSV field parsing: quoting is just bytes
inside the line, so a quoted comma never splits a row, and rows
differing only by trailing whitespace stay distinct.

## How it is fast

The obvious `split('\n')` + `Set` + `join` allocates one string
per row plus a full join copy. This program never materialises
a row:

1. One `readFileSync` loads the input as a Buffer.
2. Rows stay as `(start, length)` ranges in that Buffer, found
   with native `Buffer.indexOf` newline scans.
3. An open-addressing hash table over a typed array remembers
   first occurrences: hashed four bytes at a time, with an exact
   byte compare on every collision, so a hash clash can never
   drop a distinct row. The table is sized at least the input
   byte length, so its load stays under 50% (a unique row takes
   at least two input bytes).
4. Kept rows are copied straight into a preallocated output
   Buffer and written with one `writeFileSync`.

Zero per-row allocation, one pass, O(n) average.

## Measured

Local benchmark of the exact judged program text (Node, median
of 3): 53.3 MB input, 2,000,000 data rows, 1,000,000 unique
(50% duplicates).

| implementation | median of 3 |
| --- | --- |
| split + Set + join | 2.82 s |
| this program | 1.48 s |

About 1.9x faster, with byte-identical output (same SHA-256).

## Correctness checks

15/15 byte-for-byte cases verified grader-style (stdin closed,
cwd `/`, empty `/output`): non-adjacent duplicates, quoted
fields containing commas, blank rows in the middle (kept once),
a single trailing empty line (ignored; two trailing empty lines
keep one blank row), header-only input, missing final newline,
empty input, CRLF rows, a data row equal to the header, rows
differing only by trailing whitespace, and 50,000 short rows
with 5,000 unique.
