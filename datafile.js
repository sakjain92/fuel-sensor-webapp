// The encrypted sensor data file (DATAFILE.md): the zip of everything the sensor gives without a login, sealed in the same container as
// the encrypted fill-report file (reportfile.js, ENCRYPTED_FILE.md) with its own magic and key label, so that one kind of file can never
// be taken for the other:
//   "MRMD" | 0x01 | key id (4) | ephemeral public key (65) | IV (12) | AES-256-GCM(zip bytes) + 16-byte tag
//   key  = HKDF-SHA256(ECDH(ephemeral private, IT public), salt = empty, info = "MRM-SENSOR-DATA-1")
//   AAD  = everything before the IV
// The file the operator shares (and downloads) is that container as armored text, because Chrome's share sheet takes text files but not
// a zip or an unknown binary type:
//   -----BEGIN MRM SENSOR DATA-----
//   <Base64 of the container, 64 characters per line>
//   -----END MRM SENSOR DATA-----
// (the armour code is reportfile.js's, with another label). dearmorDataFile also takes the raw container bytes (a file that is not armored).
//
// Pure: WebCrypto and Uint8Array only, no DOM and no app code, so the offline decoder page can import it as it is.
import { sealContainer, openContainer, armorAs, armorBytesAs, dearmorAs, ArmorError, ReportFileError, HEADER_LEN, IV_LEN, TAG_LEN } from './reportfile.js';
import { toHex, utf8Decode } from './util.js';

export const DATA_MAGIC = 'MRMD';
export const DATA_VERSION = 1;
export const DATA_HKDF_INFO = 'MRM-SENSOR-DATA-1';
export const DATA_ARMOR_LABEL = 'MRM SENSOR DATA';
export const DATA_EXT = '.txt';                      // the shared and the downloaded file: armored text, MIME text/plain
export const DATA_MIME = 'text/plain';

export class DataFileError extends Error {
  // code: not_data_file | version | damaged | wrong_key (reading); bad_key (writing: the public key is not a P-256 point)
  constructor(code, msg) { super(msg || code); this.name = 'DataFileError'; this.code = code; }
}
const CODES = { magic: 'not_data_file', version: 'version', damaged: 'damaged', wrong_key: 'wrong_key', bad_key: 'bad_key' };
const wrap = (e) => (e instanceof ReportFileError ? new DataFileError(CODES[e.code] || 'damaged', e.message) : e);

// zipBytes (Uint8Array) -> the bytes of the file. itPublicRaw: Uint8Array(65), the uncompressed P-256 point (0x04 | X | Y).
export async function encryptDataFile(zipBytes, itPublicRaw, { crypto = globalThis.crypto } = {}) {
  try { return await sealContainer(zipBytes, itPublicRaw, { magic: DATA_MAGIC, info: DATA_HKDF_INFO, crypto }); } catch (e) { throw wrap(e); }
}

// The key id of a file (the first 4 bytes of SHA-256 of IT's public key) as 8 hex digits; tells which private key opens it.
// Throws DataFileError not_data_file (wrong magic) | version | damaged (too short).
export function dataFileKeyId(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 4 || String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== DATA_MAGIC) throw new DataFileError('not_data_file', 'this is not a sensor data file');
  if (bytes.length < 5 || bytes[4] !== DATA_VERSION) throw new DataFileError('version', 'a version of the data file that this reader does not know');
  if (bytes.length < HEADER_LEN + IV_LEN + TAG_LEN) throw new DataFileError('damaged', 'the data file is too short');
  return toHex(bytes.subarray(5, 9));
}

// The bytes of a file -> the zip inside. privateKey: a CryptoKey (ECDH, P-256, usage deriveBits).
// Throws DataFileError: not_data_file | version | damaged | wrong_key. A file for another key and a file that was changed both fail the
// GCM tag; the two are told apart when the key can be exported (extractable), else both say wrong_key.
export async function decryptDataFile(bytes, privateKey, { crypto = globalThis.crypto } = {}) {
  try { return await openContainer(bytes, privateKey, { magic: DATA_MAGIC, info: DATA_HKDF_INFO, crypto }); } catch (e) { throw wrap(e); }
}

const hasMagic = (b) => b.length >= 4 && String.fromCharCode(b[0], b[1], b[2], b[3]) === DATA_MAGIC;

// container bytes -> the text of the file the operator shares: the BEGIN line, Base64 in lines of 64, the END line.
export function armorDataFile(container) { return armorAs(DATA_ARMOR_LABEL, container); }
// The same text as ASCII bytes (what is shared or saved), built in one buffer.
export function armorDataFileBytes(container) { return armorBytesAs(DATA_ARMOR_LABEL, container); }

// The armored text of a data file (as a string, or as the bytes of a text file), or the container bytes themselves (they start with
// "MRMD"; returned as they are), -> the container bytes, for decryptDataFile / dataFileKeyId. Tolerates what chat apps and word
// processors do to text: CRLF, wrapped lines, spaces and invisible characters inside the Base64, other kinds of dash, any text before the
// BEGIN line or after the END line. Throws DataFileError not_data_file for anything else (no block, another label, a cut or changed block,
// not Base64, a block that does not hold a data file).
export function dearmorDataFile(textOrBytes) {
  let text;
  if (textOrBytes instanceof ArrayBuffer) textOrBytes = new Uint8Array(textOrBytes);
  if (textOrBytes instanceof Uint8Array) {
    if (hasMagic(textOrBytes)) return textOrBytes;
    text = utf8Decode(textOrBytes);
  } else if (typeof textOrBytes === 'string') text = textOrBytes;
  else throw new DataFileError('not_data_file', 'this is not a sensor data file');
  let bytes;
  try { bytes = dearmorAs(DATA_ARMOR_LABEL, text); } catch (e) {
    if (e instanceof ArmorError) throw new DataFileError('not_data_file', 'this is not a sensor data file (' + e.message + ')');
    throw e;
  }
  if (!hasMagic(bytes)) throw new DataFileError('not_data_file', 'this is not a sensor data file (the block does not hold one)');
  return bytes;
}
