// A small zip writer and reader (PKZIP, APPNOTE 6.3): no library, no DOM, no network. Used for the sensor data file (DATAFILE.md): the
// phone writes the zip, the decoder page reads it.
//
//   writeZip(entries, {deflate, time})  entries = [{name, data: Uint8Array | string (UTF-8)}] -> Promise<Uint8Array>
//   writeZipBlob(entries, {deflate, time}) the same zip as a Blob, one entry in memory at a time (recordings: up to 400 MB)
//   readZip(bytes, {maxBytes})          -> Promise<[{name, data: Uint8Array}]>
//
// Written: UTF-8 names with the language flag (general purpose bit 11), method 8 (deflate, through CompressionStream('deflate-raw'))
// where the browser has it and it makes the entry smaller, else method 0 (stored); CRC-32; no zip password, no zip64 (the data file is
// far below 4 GB), no data descriptors, no extra fields.
// Read: methods 0 and 8 (DecompressionStream('deflate-raw')); the sizes of the central directory are checked, so are the CRC-32 and
// the bounds of every entry; zip64, passwords and other methods are refused with a clear message. The names are returned as they
// are stored: a reader that writes files must check them itself.
import { utf8, utf8Decode, concatBytes, crc32 } from './util.js';

export class ZipError extends Error {
  // code: bad_name | too_big | not_zip | damaged | crc | unsupported | no_deflate
  constructor(code, msg) { super(msg || code); this.name = 'ZipError'; this.code = code; }
}

const SIG_LOCAL = 0x04034b50, SIG_CENTRAL = 0x02014b50, SIG_END = 0x06054b50;
const LOCAL_LEN = 30, CENTRAL_LEN = 46, END_LEN = 22;
const FLAG_ENCRYPTED = 1, FLAG_UTF8 = 0x0800;
const MAX32 = 0xffffffff, MAX16 = 0xffff;
export const DEFAULT_MAX_BYTES = 512 * 1024 * 1024;           // what readZip is willing to unpack, in all

// ---------------------------------------------------------------- deflate through the browser
let canStreams = null;
function haveStreams() {
  if (canStreams === null) {
    try { canStreams = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function' && !!new CompressionStream('deflate-raw') && !!new DecompressionStream('deflate-raw'); } catch (e) { canStreams = false; }
  }
  return canStreams;
}

// Runs bytes through a (De)CompressionStream. limit: the most it may give out (a damaged or hostile zip must not fill the memory).
async function runStream(stream, bytes, limit = Infinity) {
  const writer = stream.writable.getWriter(), reader = stream.readable.getReader();
  const writing = (async () => { try { await writer.write(bytes); await writer.close(); } catch (e) { /* the reader sees the same error */ } })();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > limit) { await reader.cancel().catch(() => {}); throw new ZipError('damaged', 'an entry is larger than its size in the directory'); }
      chunks.push(value);
    }
  } finally { await writing; }
  return chunks.length === 1 ? chunks[0] : concatBytes(...chunks);
}
const deflateRaw = (bytes) => runStream(new CompressionStream('deflate-raw'), bytes);
async function inflateRaw(bytes, limit) {
  try { return await runStream(new DecompressionStream('deflate-raw'), bytes, limit); } catch (e) {
    if (e instanceof ZipError) throw e;
    throw new ZipError('damaged', 'an entry cannot be unpacked (' + ((e && e.message) || 'bad data') + ')');
  }
}

// ---------------------------------------------------------------- the writer
// MS-DOS date and time (local time, two-second steps, 1980 to 2107).
function dosStamp(ms) {
  const d = new Date(Number.isFinite(ms) ? ms : Date.now());
  const y = Math.min(2107, Math.max(1980, d.getFullYear()));
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}

// entries -> the bytes of a zip. deflate: false stores everything. time: the time stamp of the entries (ms, default now).
export async function writeZip(entries, opts = {}) { return concatBytes(...(await zipPieces(entries, opts))); }
export async function writeZipBlob(entries, opts = {}) { return new Blob(await zipPieces(entries, opts, (b) => new Blob([b])), { type: 'application/zip' }); }

// The pieces of the zip in order: header and body of each entry, then the directory. keep: what is kept of a finished body.
async function zipPieces(entries, { deflate = true, time = Date.now() } = {}, keep = (b) => b) {
  if (entries.length >= MAX16) throw new ZipError('too_big', 'more than 65534 entries');   // (65535 is the zip64 marker the reader refuses)
  const stamp = dosStamp(time), useDeflate = deflate && haveStreams(), seen = new Set(), files = [];
  let size = END_LEN;
  for (const e of entries) {
    const name = String(e && e.name);
    const nameBytes = utf8(name);
    if (!name || name.startsWith('/') || name.includes('\0') || name.includes('\\') || name.split('/').includes('..') || nameBytes.length > MAX16) throw new ZipError('bad_name', 'not a usable file name: ' + JSON.stringify(name.slice(0, 80)));
    if (seen.has(name)) throw new ZipError('bad_name', 'the name is there twice: ' + name);
    seen.add(name);
    const data = typeof e.data === 'string' ? utf8(e.data) : e.data;
    if (!(data instanceof Uint8Array)) throw new ZipError('bad_name', 'no data for ' + name);
    let method = 0, body = data;
    if (useDeflate && data.length > 0) {
      const z = await deflateRaw(data);
      if (z.length < data.length) { method = 8; body = z; }
    }
    if (body.length > MAX32 || data.length > MAX32) throw new ZipError('too_big', name + ' is larger than 4 GB');
    files.push({ nameBytes, method, body: keep(body), csize: body.length, crc: crc32(data), usize: data.length, offset: 0 });
    size += LOCAL_LEN + CENTRAL_LEN + 2 * nameBytes.length + body.length;
  }
  if (size > MAX32) throw new ZipError('too_big', 'the zip would be larger than 4 GB');
  const pieces = [];
  let cdStart = 0;                                               // (where the next entry begins; after the loop: the directory)
  for (const f of files) {
    f.offset = cdStart;
    const head = new Uint8Array(LOCAL_LEN + f.nameBytes.length), h = new DataView(head.buffer);
    h.setUint32(0, SIG_LOCAL, true);
    h.setUint16(4, f.method === 8 ? 20 : 10, true);              // version needed to extract
    h.setUint16(6, FLAG_UTF8, true);
    h.setUint16(8, f.method, true);
    h.setUint16(10, stamp.time, true);
    h.setUint16(12, stamp.date, true);
    h.setUint32(14, f.crc, true);
    h.setUint32(18, f.csize, true);
    h.setUint32(22, f.usize, true);
    h.setUint16(26, f.nameBytes.length, true);
    h.setUint16(28, 0, true);                                    // no extra field
    head.set(f.nameBytes, LOCAL_LEN);
    pieces.push(head, f.body);
    cdStart += head.length + f.csize;
  }
  const out = new Uint8Array(size - cdStart), v = new DataView(out.buffer);
  let p = 0;
  for (const f of files) {
    v.setUint32(p, SIG_CENTRAL, true);
    v.setUint16(p + 4, 20, true);                                // version made by: 2.0, MS-DOS attributes
    v.setUint16(p + 6, f.method === 8 ? 20 : 10, true);
    v.setUint16(p + 8, FLAG_UTF8, true);
    v.setUint16(p + 10, f.method, true);
    v.setUint16(p + 12, stamp.time, true);
    v.setUint16(p + 14, stamp.date, true);
    v.setUint32(p + 16, f.crc, true);
    v.setUint32(p + 20, f.csize, true);
    v.setUint32(p + 24, f.usize, true);
    v.setUint16(p + 28, f.nameBytes.length, true);
    // extra field, comment, disk number, internal and external attributes: all 0 (the buffer starts zeroed)
    v.setUint32(p + 42, f.offset, true);
    out.set(f.nameBytes, p + CENTRAL_LEN);
    p += CENTRAL_LEN + f.nameBytes.length;
  }
  v.setUint32(p, SIG_END, true);
  v.setUint16(p + 8, files.length, true);
  v.setUint16(p + 10, files.length, true);
  v.setUint32(p + 12, p, true);
  v.setUint32(p + 16, cdStart, true);
  pieces.push(out);
  return pieces;
}

// ---------------------------------------------------------------- the reader
// bytes -> [{name, data}] in the order of the directory. Throws ZipError (a clear message) on anything that is not a whole, sound zip.
export async function readZip(bytes, { maxBytes = DEFAULT_MAX_BYTES } = {}) {
  if (!(bytes instanceof Uint8Array)) throw new ZipError('not_zip', 'not a byte array');
  const n = bytes.length, v = new DataView(bytes.buffer, bytes.byteOffset, n);
  if (n < END_LEN) throw new ZipError('not_zip', 'too short to be a zip file');
  // the end record: the last 22 bytes, or up to 64 KB back when the zip has a comment
  let end = -1;
  for (let p = n - END_LEN; p >= Math.max(0, n - END_LEN - MAX16); p--) {
    if (v.getUint32(p, true) === SIG_END && p + END_LEN + v.getUint16(p + 20, true) <= n) { end = p; break; }
  }
  if (end < 0) throw new ZipError('not_zip', 'this is not a zip file (no end record)');
  const disk = v.getUint16(end + 4, true), cdDisk = v.getUint16(end + 6, true), count = v.getUint16(end + 10, true), cdSize = v.getUint32(end + 12, true), cdStart = v.getUint32(end + 16, true);
  if (disk !== 0 || cdDisk !== 0 || v.getUint16(end + 8, true) !== count) throw new ZipError('unsupported', 'zip files in several parts are not supported');
  if (count === MAX16 || cdSize === MAX32 || cdStart === MAX32) throw new ZipError('unsupported', 'zip64 files are not supported');
  if (cdStart + cdSize > end) throw new ZipError('damaged', 'the directory of the zip file is damaged');
  const out = [];
  let total = 0, p = cdStart;
  for (let i = 0; i < count; i++) {
    if (p + CENTRAL_LEN > end || v.getUint32(p, true) !== SIG_CENTRAL) throw new ZipError('damaged', 'the directory of the zip file is damaged (entry ' + (i + 1) + ')');
    const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true);
    const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), commentLen = v.getUint16(p + 32, true), local = v.getUint32(p + 42, true);
    if (p + CENTRAL_LEN + nameLen + extraLen + commentLen > end) throw new ZipError('damaged', 'the directory of the zip file is damaged (entry ' + (i + 1) + ')');
    const name = utf8Decode(bytes.subarray(p + CENTRAL_LEN, p + CENTRAL_LEN + nameLen));
    p += CENTRAL_LEN + nameLen + extraLen + commentLen;
    if (flags & FLAG_ENCRYPTED) throw new ZipError('unsupported', name + ' has a zip password, which is not supported');
    if (csize === MAX32 || usize === MAX32 || local === MAX32) throw new ZipError('unsupported', 'zip64 files are not supported');
    if (method !== 0 && method !== 8) throw new ZipError('unsupported', name + ' uses compression method ' + method + ' (only stored and deflate are supported)');
    if (local + LOCAL_LEN > cdStart || v.getUint32(local, true) !== SIG_LOCAL) throw new ZipError('damaged', name + ': its header is missing');
    const start = local + LOCAL_LEN + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    if (start + csize > cdStart) throw new ZipError('damaged', name + ': its data is cut off');
    total += usize;
    if (total > maxBytes) throw new ZipError('too_big', 'the zip file holds more than ' + Math.round(maxBytes / 1048576) + ' MB');
    let data;
    if (method === 0) {
      if (csize !== usize) throw new ZipError('damaged', name + ': stored size and size differ');
      data = bytes.slice(start, start + csize);
    } else {
      if (!haveStreams()) throw new ZipError('no_deflate', 'this browser cannot unpack compressed zip entries');
      data = await inflateRaw(bytes.subarray(start, start + csize), usize);
      if (data.length !== usize) throw new ZipError('damaged', name + ': its size is not what the directory says');
    }
    if (crc32(data) !== crc) throw new ZipError('crc', name + ': the checksum does not match (the file is damaged)');
    out.push({ name, data });
  }
  return out;
}
