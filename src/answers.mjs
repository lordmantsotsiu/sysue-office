/* ==========================================================================
   SYSUE OFFICE direct answers
   One 40 to 60 word answer per tool for answer engines. Each answer states
   what the tool does, where processing happens and that no file is uploaded.
   Keyed by tool id; scripts/build.mjs checks the word count and key coverage.
   ========================================================================== */

export const TOOL_ANSWERS = {
  "merge-pdf":
    "SYSUE Office merges PDF files inside your browser tab. Drop two or more PDFs, drag the rows into reading order, and the tool joins them into one document in device memory. Each source file can become a bookmark. No file is uploaded, stored or sent to a server, and the merged PDF downloads straight to your device.",
  "split-pdf":
    "SYSUE Office splits a PDF inside your browser tab. Choose one file per page, a custom page range such as 1-3, 7, or extract a range into a single document. Pages are copied without re-rendering. No file is uploaded, stored or sent to a server, and each result downloads straight to your device.",
  "compress-pdf":
    "SYSUE Office compresses PDF files inside your browser tab. It rebuilds the file to remove duplicate objects and, optionally, author and software metadata. Text stays selectable and searchable. No file is uploaded, stored or sent to a server, and you see the original and optimised sizes before you download the result to your device.",
  "watermark-pdf":
    "SYSUE Office stamps a text watermark on every page of a PDF inside your browser tab. Type words such as DRAFT or CONFIDENTIAL, then choose diagonal, centred or bottom placement, opacity and font size. No file is uploaded, stored or sent to a server, and the stamped copy downloads straight to your device.",
  "protect-pdf":
    "SYSUE Office encrypts a PDF with a password inside your browser tab. It applies 128-bit standard PDF security, lets you set an open password and a permissions password, and controls printing and copying. No file, password or key is uploaded, stored or sent to a server. The protected PDF downloads straight to your device.",
  "unlock-pdf":
    "SYSUE Office removes password and permission restrictions from a PDF inside your browser tab. Permission-locked files unlock at once. For password-locked files, enter the open password you already have. Decryption happens in device memory only. No file or password is uploaded, stored or sent to a server, and the unlocked copy downloads to your device.",
  "pdf-to-word":
    "SYSUE Office converts a PDF to an editable Word .docx file inside your browser tab. pdf.js reads the text and a local docx writer rebuilds paragraphs and headings. You can keep page breaks or reflow the text. No file is uploaded, stored or sent to a server, and scanned pages are reported instead of guessed.",
  "pdf-to-excel":
    "SYSUE Office converts PDF tables to an Excel .xlsx workbook inside your browser tab. It groups text by position to detect columns, then writes rows and typed numbers with SheetJS. Scanned pages with no text layer are reported. No file is uploaded, stored or sent to a server, and the workbook downloads to your device.",
  "pdf-to-powerpoint":
    "SYSUE Office converts a PDF into an editable PowerPoint .pptx deck inside your browser tab. Each PDF page becomes a slide, or a new slide starts at every heading. Titles and bullets stay as real text you can edit. No file is uploaded, stored or sent to a server, and the deck downloads to your device.",
  "word-to-pdf":
    "SYSUE Office converts a Word .docx file to a print-ready PDF inside your browser tab. Mammoth reads the document, a local layout engine paints pages, and jsPDF writes the file. Tables, lists and inline images are kept. No file is uploaded, stored or sent to a server, and no Office licence is needed.",
  "word-to-excel":
    "SYSUE Office converts tables from a Word .docx file to an Excel .xlsx workbook inside your browser tab. Mammoth turns the document into structured HTML, tables become worksheets, and SheetJS writes typed cells. Documents with no tables are reported. No file is uploaded, stored or sent to a server, and the workbook downloads to your device.",
  "word-to-powerpoint":
    "SYSUE Office converts a Word .docx file to a PowerPoint .pptx deck inside your browser tab. Heading levels decide where slides break, headings become slide titles and paragraphs become bullets. You choose the theme and bullet limit. No file is uploaded, stored or sent to a server, and the deck downloads to your device.",
  "merge-word":
    "SYSUE Office merges Word .docx files into one document inside your browser tab. Drop the files, drag them into reading order, and choose whether each source starts on a new page. Paragraphs, headings, lists and tables are kept in order. No file is uploaded, stored or sent to a server, and the merged document downloads to your device.",
  "excel-to-word":
    "SYSUE Office converts an Excel .xlsx workbook to a Word .docx document inside your browser tab. Each worksheet becomes a formatted table with the sheet name as caption, and cell values are written as results, not formulas. No file is uploaded, stored or sent to a server, and the document downloads straight to your device.",
  "excel-to-powerpoint":
    "SYSUE Office converts an Excel .xlsx workbook to a PowerPoint .pptx deck inside your browser tab. Each worksheet becomes a table slide, or numeric columns become a bar chart. Worksheet names become slide titles, and you set the row limit. No file is uploaded, stored or sent to a server, and the deck downloads to your device.",
  "excel-to-pdf":
    "SYSUE Office converts an Excel .xlsx workbook to a paginated PDF inside your browser tab. Choose A4 or Letter, portrait or landscape, and repeat the header row on every page. Column widths follow the sheet. No file is uploaded, stored or sent to a server, and the PDF downloads straight to your device.",
  "excel-to-csv":
    "SYSUE Office converts an Excel .xlsx or .xls workbook to CSV inside your browser tab. Pick one worksheet or every worksheet, choose comma, semicolon, tab or pipe, and decide whether cells carry values or formula strings. No file is uploaded, stored or sent to a server, and the CSV files download to your device.",
  "powerpoint-to-word":
    "SYSUE Office converts a PowerPoint .pptx deck to a Word .docx handout inside your browser tab. Slide titles become headings, bullets become list paragraphs, and speaker notes are optional. Choose outline or full text. No file is uploaded, stored or sent to a server, and the handout downloads straight to your device.",
  "powerpoint-to-excel":
    "SYSUE Office converts a PowerPoint .pptx deck to an Excel .xlsx spreadsheet inside your browser tab. Each slide becomes one row with slide number, title, body text and optional notes, or each text frame becomes a row. No file is uploaded, stored or sent to a server, and the spreadsheet downloads to your device.",
  "powerpoint-to-pdf":
    "SYSUE Office converts a PowerPoint .pptx deck to a PDF handout inside your browser tab. Each slide becomes one landscape page on A4, US Letter or exact 16:9 size, with optional slide numbers and speaker notes. Text is typeset, not screenshotted. No file is uploaded, stored or sent to a server."
};
