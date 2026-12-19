# Zero-Alloc CSV Dedupe — one byte scan, no split, no Set of strings

![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)
![License](https://img.shields.io/badge/license-MIT-blue)

A single short Node program, `main.mjs`, for the make.fun bounty
"Fastest CSV Dedupe Sprint in Node". It reads each `/input/<id>.in`
and writes `/output/<id>.out`:

- the header is printed once, unchanged;
- exact duplicate data rows are removed, comparing whole lines;
- the first occurrence wins and original order is kept;
- a single trailing empty line is ignored;
- every output line ends in a newline.

There is no CSV field parsing: quoting is just bytes inside the
line, so a quoted comma (`1,"a,b"`) never splits a row, and rows
that differ only by a trailing space stay distinct.

## How it is fast

The obvious `split('\n')` + `Set` + `join` allocates one string per
row plus a full join copy. This program never materialises a row:

1. One `readFileSync` loads the input as a Buffer.
2. Rows stay as `(start, length)` ranges in that Buffer, found with
   native `Buffer.indexOf` newline scans.
3. An open-addressing hash table over typed arrays remembers first
   occurrences: FNV-1a hashed four bytes at a time, with an exact
   byte compare on every collision, so a hash clash can never drop
   a distinct row. The table grows by rehashing past 70% load, so
   millions of very short rows stay correct.
4. Kept rows are copied straight into a preallocated output Buffer
   and written with one `writeFileSync`.

Zero per-row allocation, one pass, O(n) average.

## Measured

Local benchmark (Node 24): 62.9 MB input, 2,000,000 data rows,
1,000,000 unique (50% duplicates).

| implementation | median of 3 |
| --- | --- |
| split + Set + join | 4.71 s |
| this program | 2.54 s |

About 1.9x faster, with byte-identical output (same SHA-256).
A 31.1 MB file of 4,000,000 short rows (hash-table growth path)
also dedupes correctly.

## Correctness checks

Byte-for-byte cases verified locally: non-adjacent duplicates,
quoted fields containing commas, blank rows in the middle (kept
once), a single trailing empty line (ignored; two trailing empty
lines keep one), header-only input, missing final newline, empty
input, CRLF rows, a data row equal to the header, and rows
differing only by trailing whitespace.

## Run

```sh
node main.mjs   # reads /input/*.in, writes /output/*.out
```

`INPUT_DIR` / `OUTPUT_DIR` environment variables override the
directories for local testing.
