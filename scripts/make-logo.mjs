/*
   Logo pipeline.
   Reads src/assets/logo-source.png (the supplied artwork), removes the white
   field, crops to content, splits the crest from the wordmark, and writes:
     src/assets/logo-crest.png   crest only, transparent, for the header and footer
     src/assets/logo-lockup.png   crest plus wordmark, transparent
     src/assets/social-card.png   1200x630 link preview card
   No image dependencies: PNG decode and encode sit on node:zlib.
*/

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "src", "brand", "logo-source.png");

/* ---------- PNG decode ---------- */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

function decode(png) {
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
  let depth = 8;
  let interlace = 0;
  const parts = [];
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("ascii", offset + 4, offset + 8);
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === "IDAT") {
      parts.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }
  if (depth !== 8 || interlace !== 0 || ![0, 2, 4, 6].includes(colorType)) {
    throw new Error(`Unsupported PNG: depth ${depth}, color type ${colorType}, interlace ${interlace}`);
  }
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[colorType];
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const pixels = Buffer.alloc(width * height * 4);
  let previous = Buffer.alloc(stride);
  let cursor = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[cursor];
    cursor += 1;
    const line = Buffer.from(raw.subarray(cursor, cursor + stride));
    cursor += stride;
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? line[x - channels] : 0;
      const b = previous[x];
      const c = x >= channels ? previous[x - channels] : 0;
      if (filter === 1) line[x] = (line[x] + a) & 255;
      else if (filter === 2) line[x] = (line[x] + b) & 255;
      else if (filter === 3) line[x] = (line[x] + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        line[x] = (line[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
    }
    for (let x = 0; x < width; x += 1) {
      const s = x * channels;
      const d = (y * width + x) * 4;
      if (channels === 4) {
        pixels[d] = line[s];
        pixels[d + 1] = line[s + 1];
        pixels[d + 2] = line[s + 2];
        pixels[d + 3] = line[s + 3];
      } else if (channels === 3) {
        pixels[d] = line[s];
        pixels[d + 1] = line[s + 1];
        pixels[d + 2] = line[s + 2];
        pixels[d + 3] = 255;
      } else if (channels === 2) {
        pixels[d] = pixels[d + 1] = pixels[d + 2] = line[s];
        pixels[d + 3] = line[s + 1];
      } else {
        pixels[d] = pixels[d + 1] = pixels[d + 2] = line[s];
        pixels[d + 3] = 255;
      }
    }
    previous = line;
  }
  return { width, height, pixels };
}

/* ---------- PNG encode ---------- */

function encode(width, height, pixels) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

/* ---------- operations ---------- */

function keyWhite(image) {
  const { pixels } = image;
  let keyed = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const low = Math.min(r, g, b);
    const alpha = 255 - low;
    if (alpha === 0) {
      pixels[i + 3] = 0;
      continue;
    }
    if (alpha === 255) continue;
    keyed += 1;
    // Undo the compositing against white so anti-aliased edges keep the crest colour.
    pixels[i] = Math.max(0, Math.min(255, Math.round(((r - low) * 255) / alpha)));
    pixels[i + 1] = Math.max(0, Math.min(255, Math.round(((g - low) * 255) / alpha)));
    pixels[i + 2] = Math.max(0, Math.min(255, Math.round(((b - low) * 255) / alpha)));
    pixels[i + 3] = alpha;
  }
  return keyed;
}

function bounds(image) {
  const { width, height, pixels } = image;
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  const columns = new Uint32Array(width);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (pixels[(y * width + x) * 4 + 3] < 8) continue;
      columns[x] += 1;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  return { left, right, top, bottom, columns };
}

function crop(image, left, top, width, height) {
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    image.pixels.copy(pixels, y * width * 4, ((top + y) * image.width + left) * 4, ((top + y) * image.width + left + width) * 4);
  }
  return { width, height, pixels };
}

function resize(image, targetHeight) {
  if (targetHeight >= image.height) return image;
  const scale = targetHeight / image.height;
  const width = Math.max(1, Math.round(image.width * scale));
  const height = targetHeight;
  const pixels = Buffer.alloc(width * height * 4);
  const stepX = image.width / width;
  const stepY = image.height / height;
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.floor(y * stepY);
    const y1 = Math.min(image.height, Math.max(y0 + 1, Math.floor((y + 1) * stepY)));
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.floor(x * stepX);
      const x1 = Math.min(image.width, Math.max(x0 + 1, Math.floor((x + 1) * stepX)));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let sy = y0; sy < y1; sy += 1) {
        for (let sx = x0; sx < x1; sx += 1) {
          const s = (sy * image.width + sx) * 4;
          const sa = image.pixels[s + 3];
          r += image.pixels[s] * sa;
          g += image.pixels[s + 1] * sa;
          b += image.pixels[s + 2] * sa;
          a += sa;
          n += 1;
        }
      }
      const d = (y * width + x) * 4;
      pixels[d] = a ? Math.round(r / a) : 0;
      pixels[d + 1] = a ? Math.round(g / a) : 0;
      pixels[d + 2] = a ? Math.round(b / a) : 0;
      pixels[d + 3] = Math.round(a / n);
    }
  }
  return { width, height, pixels };
}

const image = decode(fs.readFileSync(source));
const corner = image.pixels[3];
console.log(`source ${image.width}x${image.height}, corner alpha ${corner}`);

if (corner > 8) {
  const keyed = keyWhite(image);
  console.log(`white field keyed out, ${keyed} soft edge pixels unpremultiplied`);
}

const box = bounds(image);
if (box.right < 0) throw new Error("No visible pixels found");
const pad = 6;
const contentLeft = Math.max(0, box.left - pad);
const contentTop = Math.max(0, box.top - pad);
const contentWidth = Math.min(image.width - contentLeft, box.right - box.left + 1 + pad * 2);
const contentHeight = Math.min(image.height - contentTop, box.bottom - box.top + 1 + pad * 2);
const content = crop(image, contentLeft, contentTop, contentWidth, contentHeight);
console.log(`content box ${contentWidth}x${contentHeight} at ${contentLeft},${contentTop}`);

// Split crest from wordmark at the widest quiet column in the middle third.
const profile = box.columns;
const scanFrom = box.left + Math.floor((box.right - box.left) * 0.25);
const scanTo = box.left + Math.floor((box.right - box.left) * 0.75);
let gapStart = -1;
let gapEnd = -1;
let bestStart = -1;
let bestEnd = -1;
for (let x = scanFrom; x <= scanTo; x += 1) {
  if (profile[x] === 0) {
    if (gapStart < 0) gapStart = x;
    gapEnd = x;
    if (bestStart < 0 || gapEnd - gapStart > bestEnd - bestStart) {
      bestStart = gapStart;
      bestEnd = gapEnd;
    }
  } else {
    gapStart = -1;
  }
}
const split = bestStart >= 0 ? Math.round((bestStart + bestEnd) / 2) : Math.round(box.left + (box.right - box.left) * 0.42);
console.log(`crest and wordmark split at x=${split} (gap ${bestStart} to ${bestEnd})`);

const crestWidth = split - contentLeft;
const crest = crop(image, contentLeft, contentTop, Math.max(1, crestWidth), contentHeight);
const crestBox = bounds(crest);
const crestTight = crop(
  crest,
  crestBox.left,
  crestBox.top,
  crestBox.right - crestBox.left + 1,
  crestBox.bottom - crestBox.top + 1
);

const crestOut = resize(crestTight, 180);
const lockupOut = resize(content, 240);

fs.writeFileSync(path.join(root, "src", "assets", "logo-crest.png"), encode(crestOut.width, crestOut.height, crestOut.pixels));
fs.writeFileSync(path.join(root, "src", "assets", "logo-lockup.png"), encode(lockupOut.width, lockupOut.height, lockupOut.pixels));

console.log(`logo-crest.png ${crestOut.width}x${crestOut.height} (aspect ${(crestOut.width / crestOut.height).toFixed(4)})`);
console.log(`logo-lockup.png ${lockupOut.width}x${lockupOut.height} (aspect ${(lockupOut.width / lockupOut.height).toFixed(4)})`);

/* ---------- link preview card ---------- */

const CARD_WIDTH = 1200;
const CARD_HEIGHT = 630;
const cardWidth = 960;
const cardMark = resize(content, Math.round(cardWidth / (content.width / content.height)));
const left = Math.round((CARD_WIDTH - cardMark.width) / 2);
const top = Math.round((CARD_HEIGHT - cardMark.height) / 2);
const cardPixels = Buffer.alloc(CARD_WIDTH * CARD_HEIGHT * 4, 255);
for (let y = 0; y < cardMark.height; y += 1) {
  for (let x = 0; x < cardMark.width; x += 1) {
    const s = (y * cardMark.width + x) * 4;
    const d = ((top + y) * CARD_WIDTH + left + x) * 4;
    const alpha = cardMark.pixels[s + 3] / 255;
    for (let c = 0; c < 3; c += 1) {
      cardPixels[d + c] = Math.round(cardMark.pixels[s + c] * alpha + 255 * (1 - alpha));
    }
  }
}
fs.writeFileSync(path.join(root, "src", "assets", "social-card.png"), encode(CARD_WIDTH, CARD_HEIGHT, cardPixels));
console.log(`social-card.png ${CARD_WIDTH}x${CARD_HEIGHT} with the lockup ${cardMark.width}x${cardMark.height}`);
