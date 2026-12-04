/* Shared helpers for the local conversion engines. */

export function formatBytes(n) {
  if (!Number.isFinite(n)) return "";
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + " MB";
  return (n / 1024 / 1024 / 1024).toFixed(2) + " GB";
}

export function baseName(name) {
  return String(name || "file").replace(/\.[^.]+$/, "");
}

export function extOf(name) {
  const m = /\.([^.]+)$/.exec(String(name || ""));
  return m ? m[1].toLowerCase() : "";
}

export function safeName(name) {
  return String(name || "file")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "file";
}

export function withExt(base, ext) {
  const clean = safeName(base);
  return clean.toLowerCase().endsWith("." + ext.toLowerCase()) ? clean : `${clean}.${ext}`;
}

export function uniqueNames(names) {
  const seen = new Map();
  return names.map((n) => {
    const count = seen.get(n) || 0;
    seen.set(n, count + 1);
    if (count === 0) return n;
    const dot = n.lastIndexOf(".");
    return dot > 0 ? `${n.slice(0, dot)} (${count + 1})${n.slice(dot)}` : `${n} (${count + 1})`;
  });
}

export function extToType(ext) {
  return (
    {
      pdf: "application/pdf",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      csv: "text/csv;charset=utf-8",
      txt: "text/plain;charset=utf-8"
    }[ext] || "application/octet-stream"
  );
}

export function blobFromBytes(bytes, type) {
  return new Blob([bytes], { type });
}

export function blobFromText(text, type) {
  return new Blob([text], { type: type || "text/plain;charset=utf-8" });
}

export const sleep = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/* A slide table cell is normally a string. A deck that merged cells gives
   { text, colspan, rowspan, covered } instead. PowerPoint marks each column a
   horizontal merge covers with an empty hMerge cell, which becomes colspan 0 so
   it takes no width, and each row a vertical merge covers with a vMerge cell,
   which keeps its column width but draws nothing because the cell above owns
   the text. */
export function cellOf(cell) {
  if (Array.isArray(cell)) {
    return { text: cell.map((run) => (run && run.text) || "").join(""), colspan: 1, rowspan: 1, covered: false };
  }
  if (cell && typeof cell === "object") {
    const span = Number(cell.colspan);
    const rows = Number(cell.rowspan);
    /* a block table cell carries its runs rather than a flat string, so the
       .docx writer can keep the formatting inside it */
    const text = Array.isArray(cell.runs)
      ? cell.runs.map((run) => (run && run.text) || "").join("")
      : String(cell.text == null ? "" : cell.text);
    return {
      text,
      colspan: Number.isFinite(span) ? Math.max(0, span) : 1,
      rowspan: Number.isFinite(rows) ? Math.max(1, rows) : 1,
      covered: Boolean(cell.covered)
    };
  }
  return { text: String(cell == null ? "" : cell), colspan: 1, rowspan: 1, covered: false };
}

export class ToolError extends Error {}

export function fail(message, detail) {
  throw new ToolError(detail ? `${message} ${detail}` : message);
}

/* Numbers typed into spreadsheets: keep numeric text as numbers where the
   caller wants real cell types. */
export function coerceCell(value) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (trimmed === "") return "";
  const numeric = trimmed.replace(/[\s ]/g, "");
  if (/^-?\(?\d+(\.\d+)?\)?%?$/.test(numeric)) {
    const negative = /^\(.*\)$/.test(numeric);
    const bare = numeric.replace(/[()%]/g, "");
    const n = Number(bare);
    if (Number.isFinite(n)) return negative ? -n : n;
  }
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(numeric)) {
    const n = Number(numeric.replace(/,/g, ""));
    if (Number.isFinite(n)) return n;
  }
  return value;
}

/* One sheet can hold several tables, separated by blank rows. Splitting on
   those boundaries gives each table its own grid instead of letting it bleed
   into the table below it. */
export function splitTableRegions(rows) {
  const regions = [];
  let current = [];
  const flush = () => {
    if (!current.length) return;
    /* Each table keeps only the columns it actually fills, so a two column
       table next to a four column one does not inherit its width. */
    let width = 1;
    current.forEach((cells) => {
      cells.forEach((cell, i) => {
        if (String(cell == null ? "" : cell).trim() !== "" && i + 1 > width) width = i + 1;
      });
    });
    regions.push(current.map((cells) => cells.slice(0, width)));
    current = [];
  };
  (rows || []).forEach((row) => {
    const cells = Array.isArray(row) ? row : [row];
    if (cells.every((cell) => String(cell == null ? "" : cell).trim() === "")) flush();
    else current.push(cells);
  });
  flush();
  return regions;
}

/* Text that is a quantity rather than a label: integers and decimals, a sign,
   accounting parentheses, thousands groups marked with a comma, dot, apostrophe
   or space (1,234.56, 1.234,56, 1'234.50, 1 234,56), a currency shown as a
   symbol (R, $, EUR sign) or as a three letter code on either side (USD 1,234.50,
   12 EUR, CHF1 234.50), a trailing percent and a trailing decimal point with no
   digits after it (5.). Every letter has to be part of a recognised code, so
   "Q1", "12 units" and "NET 12" stay text. */
const CURRENCY_SYMBOL = /[R$\u20ac\u00a3]/g;
const CURRENCY_CODE = /^(?:AED|ARS|AUD|BRL|CAD|CHF|CLP|CNY|COP|CZK|DKK|EGP|EUR|GBP|HKD|HUF|IDR|ILS|INR|JPY|KES|KRW|MXN|MYR|NGN|NOK|NZD|PEN|PHP|PLN|RON|RUB|SAR|SEK|SGD|THB|TRY|UAH|USD|VND|ZAR)$/i;
/* what a workbook may put between thousands groups, and the marks it may use as
   the decimal point; a group count of exactly three is enforced below */
const GROUPED = /^([-+]?\d{1,3}(?:[.,' \u2019]\d{3})+)(?:([.,])(\d+))?$/;
/* the fraction may be empty, because a workbook format such as "0." prints a
   number as "5." and that is still the quantity 5 */
const PLAIN = /^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/;
/* A grouping format still prints its separator for a figure with no groups, so
   SheetJS turns 5.5 under #\'##0.00 into "'5.50", and a trailing one can appear
   too. One stray apostrophe at either end is dropped before the figure is read.
   A leading or trailing dot or comma is left alone, because that can be the
   decimal mark itself (".50", "1."), and the classifier reads "1." as a
   figure rather than as a numbered list marker. */
const STRAY_GROUP = /^['\u2019]+(?=[-+]?\d)|(?<=\d)['\u2019]+$/g;

/* Dropping that same stray separator off the display string a workbook reader
   hands back (see sheetRows) is what stops "'5.50" being drawn as typed. */
export function cleanCellText(value) {
  return String(value == null ? "" : value).replace(STRAY_GROUP, "");
}

/* A code is only removed when it stands as its own token next to the figure, so
   the "DESK" in "DESK 2" is not mistaken for one. The single letter symbols are
   handled separately, after the codes, or the R in "RON 5" would eat the code. */
function stripCurrencyCode(text) {
  for (const pattern of [/^([A-Za-z]{3})(?=[-+]?[\d(])/, /^([A-Za-z]{3})\s+(?=[-+]?[\d(])/]) {
    const match = pattern.exec(text);
    if (match && CURRENCY_CODE.test(match[1])) return text.slice(match[0].length).trim();
  }
  for (const pattern of [/\s+([A-Za-z]{3})$/, /(?<=[\d)])([A-Za-z]{3})$/, /\s*\(([A-Za-z]{3})\)$/]) {
    const match = pattern.exec(text);
    if (match && CURRENCY_CODE.test(match[1])) return text.slice(0, match.index).trim();
  }
  return text;
}

export function isNumericCell(value) {
  let text = String(value == null ? "" : value).replace(/\u00a0/g, " ").trim();
  if (!text) return false;
  /* (123) is minus 123 in an accounting column */
  if (text.length > 2 && text.startsWith("(") && text.endsWith(")")) {
    text = text.slice(1, -1).trim();
  }
  text = stripCurrencyCode(text);
  /* "USD (1,234.50)" only shows its brackets once the code is gone */
  if (text.length > 2 && text.startsWith("(") && text.endsWith(")")) {
    text = text.slice(1, -1).trim();
  }
  /* a symbol and a percent sign carry no digits of their own, so they are
     dropped: a lone "R" or "%" must not read as a number */
  text = text.replace(CURRENCY_SYMBOL, " ").replace(/%/g, " ").replace(/\u2212/g, "-");
  text = text.replace(/\s+/g, " ").trim().replace(/^([-+]) +/, "$1");
  text = text.replace(STRAY_GROUP, "");
  if (!text) return false;
  const grouped = GROUPED.exec(text);
  if (grouped) {
    const [, whole, mark, cents] = grouped;
    const marks = new Set(whole.replace(/[\d+-]/g, ""));
    /* one mark cannot be both the group separator and the decimal point, and a
       figure does not mix separators: 1,234,567 and 1'234.50 are fine, 1,23 and
       1,234'567 are not figures we can trust */
    if (marks.size !== 1) return false;
    const sep = [...marks][0];
    if (mark && mark === sep) return false;
    return PLAIN.test(whole.split(sep).join("") + (mark ? mark + cents : ""));
  }
  return PLAIN.test(text);
}

/* A date or a time is a number to Excel: the cell holds a serial and the column
   aligns right, but the sheet reader hands back the string the cell shows, so
   "04/12/2026" arrives looking like text. The shape is recognised here, beside
   the numeric classifier, because every writer sees only that display string
   and cellAlignment is the one point they share. */
const MONTH_NAME = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
/* a clock time, and a duration written the same way: under [h]:mm Excel prints
   26:30 for twenty six and a half hours */
const TIME = "\\d{1,3}:[0-5]\\d(?::[0-5]\\d(?:\\.\\d+)?)?(?:\\s*[ap]\\.?m\\.?)?";
const TIME_ONLY = new RegExp(`^${TIME}$`, "i");
/* 04/12/2026, 4-12-26, 2026-12-04, and the same with dots when the year is
   four digits: 1.2.3 is a version number, not a date, and stays text */
const DATE_DIGITS = /^(\d{1,4})([/-])(\d{1,2})\2(\d{2,4})$|^(\d{1,4})\.(\d{1,2})\.(\d{4})$/;
const DATE_DAY_MONTH = new RegExp(`^(\\d{1,2})[\\s./-]?(${MONTH_NAME})[a-z]*[\\s./-]?(\\d{2,4})?$`, "i");
const DATE_MONTH_DAY = new RegExp(`^(${MONTH_NAME})[a-z]*[\\s./-]?(\\d{1,2})(?:st|nd|rd|th)?,?[\\s./-]?(\\d{2,4})?$`, "i");
const DATE_MONTH_YEAR = new RegExp(`^(${MONTH_NAME})[a-z]*[\\s./-](\\d{2,4})$`, "i");

const isYear = (text) => text.length === 2 || (text.length === 4 && Number(text) >= 1000);

/* Both parts have to be a day or a month number, and one of them has to fit a
   month, so 25/12 and 12/25 are dates while 31/31 is not. */
const dayAndMonth = (first, second) => {
  const a = Number(first);
  const b = Number(second);
  return a >= 1 && a <= 31 && b >= 1 && b <= 31 && (a <= 12 || b <= 12);
};

function calendarShape(text) {
  const digits = DATE_DIGITS.exec(text);
  if (digits) {
    if (digits[1]) {
      /* a four digit leading group is an ISO year, otherwise the year is last */
      if (digits[1].length === 4) {
        return isYear(digits[1]) && Number(digits[3]) >= 1 && Number(digits[3]) <= 12 && Number(digits[4]) >= 1 && Number(digits[4]) <= 31;
      }
      return isYear(digits[4]) && dayAndMonth(digits[1], digits[3]);
    }
    return isYear(digits[7]) && dayAndMonth(digits[5], digits[6]);
  }
  const dayMonth = DATE_DAY_MONTH.exec(text);
  if (dayMonth) {
    const day = Number(dayMonth[1]);
    return day >= 1 && day <= 31 && (!dayMonth[3] || isYear(dayMonth[3]));
  }
  const monthDay = DATE_MONTH_DAY.exec(text);
  if (monthDay) {
    const day = Number(monthDay[2]);
    return day >= 1 && day <= 31 && (!monthDay[3] || isYear(monthDay[3]));
  }
  const monthYear = DATE_MONTH_YEAR.exec(text);
  return !!monthYear && isYear(monthYear[2]);
}

/* A date can carry a clock time after it, which keeps the same alignment. */
export function isDateCell(value) {
  const text = String(value == null ? "" : value).replace(/\u00a0/g, " ").trim();
  if (!text) return false;
  if (TIME_ONLY.test(text)) return true;
  const cut = /^(.+?)[\sT]+\d{1,2}:\d{2}.*$/.exec(text);
  return calendarShape(cut ? cut[1].trim() : text);
}

/* Excel aligns by cell type by default: numbers and dates right, booleans
   centred, text left. Applied per cell so a converted table still reads like
   the sheet. */
export function cellAlignment(value) {
  const text = String(value == null ? "" : value).trim();
  if (!text) return "left";
  if (/^(true|false)$/i.test(text)) return "center";
  if (isDateCell(text) || isNumericCell(text)) return "right";
  return "left";
}

/* ---------------------------------------------------------------- tables -- */
/* Advance widths of Arial and Helvetica, which share one table, as fractions of
   an em. A column has to hold its widest cell, so this is what tells a writer
   how much room each column asks for. */
const EM_WIDTH = {
  " ": 0.278, "!": 0.278, '"': 0.355, "#": 0.556, "$": 0.556, "%": 0.889, "&": 0.667, "'": 0.191,
  "(": 0.333, ")": 0.333, "*": 0.389, "+": 0.584, ",": 0.278, "-": 0.333, ".": 0.278, "/": 0.278,
  "0": 0.556, "1": 0.556, "2": 0.556, "3": 0.556, "4": 0.556, "5": 0.556, "6": 0.556, "7": 0.556,
  "8": 0.556, "9": 0.556, ":": 0.278, ";": 0.278, "<": 0.584, "=": 0.584, ">": 0.584, "?": 0.556,
  "@": 1.015, "A": 0.667, "B": 0.667, "C": 0.722, "D": 0.722, "E": 0.667, "F": 0.611, "G": 0.778,
  "H": 0.722, "I": 0.278, "J": 0.5, "K": 0.667, "L": 0.556, "M": 0.833, "N": 0.722, "O": 0.778,
  "P": 0.667, "Q": 0.778, "R": 0.722, "S": 0.667, "T": 0.611, "U": 0.722, "V": 0.667, "W": 0.944,
  "X": 0.667, "Y": 0.667, "Z": 0.611, "[": 0.278, "\\": 0.278, "]": 0.278, "^": 0.469, "_": 0.556,
  "`": 0.333, "a": 0.556, "b": 0.556, "c": 0.5, "d": 0.556, "e": 0.556, "f": 0.278, "g": 0.556,
  "h": 0.556, "i": 0.222, "j": 0.222, "k": 0.5, "l": 0.222, "m": 0.833, "n": 0.556, "o": 0.556,
  "p": 0.556, "q": 0.556, "r": 0.333, "s": 0.5, "t": 0.278, "u": 0.556, "v": 0.5, "w": 0.722,
  "x": 0.5, "y": 0.5, "z": 0.5, "{": 0.334, "|": 0.26, "}": 0.334, "~": 0.584
};

/* Width of one line of text in em. A letter outside the table (an accented
   vowel, a currency sign) is counted as an average lowercase letter. */
export function textWidthEm(value) {
  let total = 0;
  for (const ch of String(value == null ? "" : value)) total += EM_WIDTH[ch] || 0.556;
  return total;
}

/* The one table geometry, stated in millimetres because that is the unit the
   PDF draws in and every writer converts from it rather than copying numbers:
   8.5 pt text, 1.7 mm of side padding, 1.3 mm above and below the first and
   last line, and a line pitch of 0.45 em. Word takes twips, so it converts.
   A row is therefore the same height in a sheet's .docx and its PDF. */
export const TABLE_GEOMETRY = {
  size: 8.5,      /* pt */
  padX: 1.7,      /* mm */
  padY: 1.3,      /* mm */
  leading: 0.45   /* line pitch as a fraction of the size */
};

/* 1440 twips to the inch, which is 25.4 mm. */
export const twipsFromMm = (mm) => Math.round((mm / 25.4) * 1440);

/* How a table splits its width between its columns: the share of the whole
   measure each column asks for, from the widest first line it has to hold, plus
   the cell's left and right inset. The share is linear in that width, because a
   column has to fit its longest cell: weighting by the square root of the
   length gave a wide note column less than it needed while a caption column got
   wider than its text, and the Word and PDF copies of one sheet disagreed.

   Both writers read their widths from here and multiply the shares by their own
   measure, so the same sheet splits its columns the same way in either file.
   Widths are in em, so the shares do not depend on a font size or a page size.
   A merged cell votes once, in the column it starts in, so a span is not
   counted twice. */
export function tableColumnShares(rows, columns, opts = {}) {
  const floor = opts.floor || 0.9;
  const cap = opts.cap || 7.8;
  const pad = opts.pad || 0.38;
  const count = Math.max(1, columns || 1);
  const weights = new Array(count).fill(floor);
  (rows || []).forEach((cells) => {
    let slot = 0;
    (cells || []).forEach((cell) => {
      const span = Number.isFinite(cell && cell.colspan) ? cell.colspan : 1;
      if (span > 0) {
        const at = Math.min(slot, count - 1);
        const first = String((cell && cell.text) == null ? "" : cell.text).split("\n")[0];
        weights[at] = Math.max(weights[at], Math.min(cap, textWidthEm(first) + pad));
      }
      slot += Math.max(0, span);
    });
  });
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  return weights.map((w) => w / total);
}
