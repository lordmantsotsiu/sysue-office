/* -------------------------------------------------------------------------
   PDF standard security handler: write side only.
   Produces the /Encrypt dictionary values for revision 3 (V = 2, 128-bit
   RC4), the format Acrobat, Chrome, Preview and every mainstream reader
   open without conversion. Nothing here touches the network: the passwords
   and the file key live in this tab's memory only.
   ---------------------------------------------------------------------- */

/* The 32-byte password padding string from the PDF specification. */
const PADDING = new Uint8Array([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41,
  0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80,
  0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a
]);

/* ------------------------------------------------------------------ md5 --- */
const S = new Uint8Array([
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
]);

const K = new Int32Array([
  0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee,
  0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
  0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be,
  0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
  0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa,
  0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
  0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed,
  0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
  0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c,
  0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
  0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05,
  0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
  0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039,
  0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
  0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1,
  0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391
]);

const rotl = (x, n) => (x << n) | (x >>> (32 - n));

function md5Block(h, buf, off, w) {
  for (let i = 0; i < 16; i++) {
    const j = off + i * 4;
    w[i] = buf[j] | (buf[j + 1] << 8) | (buf[j + 2] << 16) | (buf[j + 3] << 24);
  }
  let a = h[0];
  let b = h[1];
  let c = h[2];
  let d = h[3];

  for (let i = 0; i < 64; i++) {
    let f;
    let g;
    if (i < 16) {
      f = (b & c) | (~b & d);
      g = i;
    } else if (i < 32) {
      f = (d & b) | (~d & c);
      g = (5 * i + 1) % 16;
    } else if (i < 48) {
      f = b ^ c ^ d;
      g = (3 * i + 5) % 16;
    } else {
      f = c ^ (b | ~d);
      g = (7 * i) % 16;
    }
    const tmp = d;
    d = c;
    c = b;
    b = (b + rotl((a + f + K[i] + w[g]) | 0, S[i])) | 0;
    a = tmp;
  }

  h[0] = (h[0] + a) | 0;
  h[1] = (h[1] + b) | 0;
  h[2] = (h[2] + c) | 0;
  h[3] = (h[3] + d) | 0;
}

/** MD5 of a byte array → 16 bytes. */
export function md5(data) {
  const len = data.length;
  const total = Math.ceil((len + 9) / 64) * 64;
  const buf = new Uint8Array(total);
  buf.set(data);
  buf[len] = 0x80;
  const dv = new DataView(buf.buffer);
  const bits = len * 8;
  dv.setUint32(total - 8, bits >>> 0, true);
  dv.setUint32(total - 4, Math.floor(bits / 4294967296), true);

  const h = new Int32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]);
  const w = new Int32Array(16);
  for (let off = 0; off < total; off += 64) md5Block(h, buf, off, w);

  const out = new Uint8Array(16);
  const ov = new DataView(out.buffer);
  for (let i = 0; i < 4; i++) ov.setInt32(i * 4, h[i], true);
  return out;
}

/* ------------------------------------------------------------------ rc4 --- */
export function rc4(key, data) {
  const Sbox = new Uint8Array(256);
  for (let i = 0; i < 256; i++) Sbox[i] = i;
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + Sbox[i] + key[i % key.length]) & 255;
    const t = Sbox[i];
    Sbox[i] = Sbox[j];
    Sbox[j] = t;
  }

  const out = new Uint8Array(data.length);
  let a = 0;
  j = 0;
  for (let k = 0; k < data.length; k++) {
    a = (a + 1) & 255;
    j = (j + Sbox[a]) & 255;
    const t = Sbox[a];
    Sbox[a] = Sbox[j];
    Sbox[j] = t;
    out[k] = data[k] ^ Sbox[(Sbox[a] + Sbox[j]) & 255];
  }
  return out;
}

const xorKey = (key, n) => {
  const out = new Uint8Array(key.length);
  for (let i = 0; i < key.length; i++) out[i] = key[i] ^ n;
  return out;
};

/* --------------------------------------------------------------- helpers --- */
const toBytes = (str) => {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
  return out;
};

function padPassword(password) {
  const bytes = typeof password === "string" ? toBytes(password) : password;
  const used = Math.min(bytes.length, 32);
  const out = new Uint8Array(32);
  out.set(bytes.subarray(0, used));
  out.set(PADDING.subarray(0, 32 - used), used);
  return out;
}

const concat = (...parts) => {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  parts.forEach((p) => {
    out.set(p, at);
    at += p.length;
  });
  return out;
};

const le32 = (n) =>
  new Uint8Array([n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff]);

export function toHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

/* ------------------------------------------------------- security values --- */
const REV = 3;
const KEY_LEN = 16; /* 128 bits */

/* Algorithm 3: the /O entry. */
function computeOwnerValue(ownerPassword, userPassword) {
  const ownerPad = padPassword(ownerPassword || userPassword);
  let hash = md5(ownerPad);
  for (let i = 0; i < 50; i++) hash = md5(hash);
  const key = hash.subarray(0, KEY_LEN);
  let out = rc4(key, padPassword(userPassword));
  for (let i = 1; i <= 19; i++) out = rc4(xorKey(key, i), out);
  return out;
}

/* Revisions 4 and above pass four 0xFF bytes when metadata is left in the
   clear. Revision 3 must not include them, or readers derive a different
   key and every string decrypts to noise. */
const metadataSalt = (encryptMetadata) =>
  REV >= 4 && encryptMetadata === false ? new Uint8Array([0xff, 0xff, 0xff, 0xff]) : new Uint8Array(0);

/* Algorithm 2: the file encryption key. */
function computeFileKey(userPassword, O, P, id0, encryptMetadata) {
  const material = concat(
    padPassword(userPassword),
    O,
    le32(P),
    id0,
    metadataSalt(encryptMetadata)
  );
  let hash = md5(material);
  for (let i = 0; i < 50; i++) hash = md5(hash);
  return hash.subarray(0, KEY_LEN);
}

/* Algorithm 5 (R = 3): the /U entry. The validation value hashes the fixed
   padding string together with the file identifier and is then wrapped in the
   file key, which is what ties a password to one specific document. */
function computeUserValue(_userPassword, _O, _P, id0, fileKey) {
  const material = concat(PADDING.slice(0), id0);
  let out = rc4(fileKey, md5(material));
  for (let i = 1; i <= 19; i++) out = rc4(xorKey(fileKey, i), out);
  return concat(out, new Uint8Array(16));
}

/**
 * Build every value needed for an /Encrypt dictionary.
 *
 * @param {object} opts
 * @param {string} opts.userPassword   password required to open the document
 * @param {string} [opts.ownerPassword] password that guards the permission bits
 * @param {boolean} [opts.allowPrint]
 * @param {boolean} [opts.allowCopy]
 * @param {Uint8Array} opts.id0        16-byte file identifier (part of the key)
 */
export function buildProtection(opts = {}) {
  const userPassword = opts.userPassword || "";
  const ownerPassword = opts.ownerPassword || "";
  const id0 = opts.id0 && opts.id0.length === 16 ? opts.id0 : new Uint8Array(16);

  const O = computeOwnerValue(ownerPassword, userPassword);

  /* Bits 1-2 reserved (0), bit 3 print, bit 5 copy, bits 7-8 set, 9-32 set.
     Modify and annotate are deliberately not granted: they are not offered
     as options, so a protected document stays read-only. */
  const flags = 0xc0 | (opts.allowPrint === false ? 0 : 4) | (opts.allowCopy === false ? 0 : 16);
  const P = (0xffffff00 | flags) | 0;

  const encryptMetadata = opts.encryptMetadata !== false;
  const fileKey = computeFileKey(userPassword, O, P, id0, encryptMetadata);
  const U = computeUserValue(userPassword, O, P, id0, fileKey, encryptMetadata);

  return { filter: "Standard", v: 2, r: REV, length: 128, O, U, P, fileKey };
}

/* Algorithm 1: the per-object key. The "sAlT" suffix belongs to the AES
   crypt filters only; plain RC4 keys are just the file key plus the object
   and generation numbers. */
export function objectKey(fileKey, objectNumber, generationNumber, aes = false) {
  const parts = [
    fileKey,
    new Uint8Array([
      objectNumber & 0xff,
      (objectNumber >> 8) & 0xff,
      (objectNumber >> 16) & 0xff,
      generationNumber & 0xff,
      (generationNumber >> 8) & 0xff
    ])
  ];
  if (aes) parts.push(new Uint8Array([0x73, 0x41, 0x6c, 0x54]) /* "sAlT" */);
  return md5(concat(...parts)).subarray(0, Math.min(fileKey.length + 5, 16));
}
