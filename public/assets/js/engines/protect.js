/* -------------------------------------------------------------------------
   PDF protection: standard security handler, revision 3 (RC4, 128-bit).

   pdf-lib has no encryptor, so the document is loaded, every string and
   stream in its object graph is encrypted with the per-object key from
   security.js, and an /Encrypt dictionary plus a trailer /ID are added
   before the file is written back out.

   The file is always written with object streams disabled: packed object
   streams cannot hold individually encrypted strings, and a cross-reference
   stream must stay in the clear, so a classic xref table keeps the whole
   structure unambiguous for readers.
   ---------------------------------------------------------------------- */

import { buildProtection, objectKey, rc4, toHex } from "./security.js";
import { blobFromBytes, fail } from "./util.js";

const engine = () => {
  const lib = globalThis.PDFLib;
  if (!lib) fail("The PDF engine did not load.", "Reload the page and try again.");
  return lib;
};

/* 16-byte file identifier: random where the browser allows it, otherwise
   derived from the document itself so the value is still unique-ish. */
function fileId(bytes) {
  const id = new Uint8Array(16);
  const crypto = globalThis.crypto;
  if (crypto && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(id);
    return id;
  }
  for (let i = 0; i < 16; i++) {
    id[i] = (bytes[i % bytes.length] ^ (i * 37 + Date.now())) & 0xff;
  }
  return id;
}

/* Rewrite one node in place. Direct strings become hex strings (safe for
   arbitrary bytes); indirect references are left alone because their own
   objects are visited separately. */
function encryptNode(lib, node, key) {
  if (!node) return node;

  if (node instanceof lib.PDFString || node instanceof lib.PDFHexString) {
    return lib.PDFHexString.of(toHex(rc4(key, node.asBytes())));
  }

  if (node instanceof lib.PDFDict) {
    for (const [name, value] of node.entries()) {
      const next = encryptNode(lib, value, key);
      if (next !== value) node.set(name, next);
    }
    return node;
  }

  if (node instanceof lib.PDFArray) {
    for (let i = 0, n = node.size(); i < n; i++) {
      const value = node.get(i);
      const next = encryptNode(lib, value, key);
      if (next !== value) node.set(i, next);
    }
    return node;
  }

  if (node instanceof lib.PDFRawStream) {
    /* strings in the stream dictionary are encrypted like any other string;
       the stream data itself is stored bytes, encrypted after filtering */
    encryptNode(lib, node.dict, key);
    node.contents = rc4(key, node.contents);
    return node;
  }

  return node;
}

export async function protectPdf(bytes, opts = {}) {
  const lib = engine();
  const userPassword = String(opts.userPassword == null ? "" : opts.userPassword);
  if (!userPassword) {
    fail(
      "Enter a password to open the document.",
      "Without one the file would open for anyone, so it would not be protected."
    );
  }

  let doc;
  try {
    doc = await lib.PDFDocument.load(bytes, {
      updateMetadata: false,
      throwOnInvalidObject: false
    });
  } catch (err) {
    const message = (err && err.message) || "";
    if (/encrypt/i.test(message) || /encrypted/i.test(String(err && err.name))) {
      fail("This PDF is already protected.", "Unlock it first, then protect it again with a new password.");
    }
    fail("That PDF could not be opened.", message);
  }

  const id0 = fileId(bytes);
  const protection = buildProtection({
    userPassword,
    ownerPassword: opts.ownerPassword || "",
    allowPrint: opts.allowPrint !== false,
    allowCopy: opts.allowCopy !== false,
    id0
  });

  const context = doc.context;
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    const key = objectKey(protection.fileKey, ref.objectNumber, ref.generationNumber);
    const next = encryptNode(lib, object, key);
    if (next !== object) context.assign(ref, next);
  }

  /* The /Encrypt dictionary must stay in the clear, so it is created only
     after every other object has been encrypted. */
  const encryptDict = context.obj({
    Filter: "Standard",
    V: 2,
    R: 3,
    Length: 128,
    P: protection.P,
    O: lib.PDFHexString.of(toHex(protection.O)),
    U: lib.PDFHexString.of(toHex(protection.U))
  });
  context.trailerInfo.Encrypt = context.register(encryptDict);
  const idHex = toHex(id0);
  context.trailerInfo.ID = context.obj([
    lib.PDFHexString.of(idHex),
    lib.PDFHexString.of(idHex)
  ]);

  const saved = await doc.save({
    useObjectStreams: false,
    addDefaultPage: false,
    updateFieldAppearances: false
  });
  return blobFromBytes(saved, "application/pdf");
}
