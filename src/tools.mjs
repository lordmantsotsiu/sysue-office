/* ==========================================================================
   SYSUE OFFICE tool registry
   Single source of truth for the 20-tool conversion matrix: hub navigation,
   SEO copy (programmatic titles, HowTo steps, FAQ schema), accepted inputs,
   output format and the contextual conversion parameters exposed in the
   workspace side panel.
   ========================================================================== */

export const SITE = {
  name: "SYSUE Office",
  domain: "sysueoffice.com",
  origin: "https://sysueoffice.com",
  tagline: "Private document tools that run in your browser",
  legalName: "Save Your Soul Uproot Evil (Pty) Ltd",
  description:
    "Free online PDF, Word, Excel and PowerPoint converters that process 100% inside your browser. Your files are never uploaded: no server storage, no bandwidth fees, no account required.",
  /* Google AdSense publisher ID, in the form "ca-pub-0000000000000000". Leave it
     empty and no ad code ships. Set it and the build adds the ad script to
     every page and checks that ads.txt names the same publisher. */
  adsense: "ca-pub-7041956902065638",
  /* Display ad unit ids, ten digits each, from AdSense > Ads > By ad unit.
     One key per slot family on the site: leaderboard, midpage, sidebar and
     download. The "default" id fills any slot that has no id of its own, so
     one responsive unit can serve the whole site. An empty id keeps that box
     as a labelled placeholder and sends no ad request. */
  adsenseUnits: {
    default: "7772529179",
    leaderboard: "7772529179",
    midpage: "7772529179",
    sidebar: "7772529179",
    download: "7772529179"
  }
};

export const HUBS = [
  {
    id: "pdf",
    name: "PDF Tools",
    short: "PDF",
    path: "/pdf-tools/",
    icon: "◧",
    blurb: "Merge, split, compress, protect, watermark and convert PDF documents entirely in local memory.",
    keywords: ["merge pdf", "split pdf", "compress pdf", "pdf to word", "protect pdf"]
  },
  {
    id: "word",
    name: "Word Tools",
    short: "Word",
    path: "/word-tools/",
    icon: "🖹",
    blurb: "Turn .docx files into PDF, Excel and PowerPoint, or merge contracts and reports into one document.",
    keywords: ["word to pdf", "docx to excel", "merge word documents", "word to powerpoint"]
  },
  {
    id: "excel",
    name: "Excel Tools",
    short: "Excel",
    path: "/excel-tools/",
    icon: "▦",
    blurb: "Convert spreadsheets to Word, PowerPoint, PDF and CSV without sending a single cell to a server.",
    keywords: ["excel to pdf", "xlsx to csv", "excel to word", "excel to powerpoint"]
  },
  {
    id: "powerpoint",
    name: "PowerPoint Tools",
    short: "PowerPoint",
    path: "/powerpoint-tools/",
    icon: "▤",
    blurb: "Extract slide content into editable Word documents, spreadsheets and print-ready PDF decks.",
    keywords: ["powerpoint to word", "pptx to excel", "powerpoint to pdf"]
  }
];

/* --------------------------------------------------------------- params ---
   type: text | password | select | checkbox | number
   scope limits which tools expose it (handled per tool below). */

export const TOOLS = [
  /* ------------------------------------------------------------------ PDF */
  {
    id: "merge-pdf",
    hub: "pdf",
    path: "/pdf-tools/merge-pdf/",
    title: "Merge PDF Files Online",
    h1: "Merge PDF Files Online: Free, Private, No Upload",
    from: "PDF",
    to: "PDF",
    multiple: true,
    inputs: ["application/pdf"],
    output: { ext: "pdf", mime: "application/pdf", name: "merged-document.pdf" },
    summary:
      "Combine two or more PDFs into a single document. Reorder the files in the workspace, then merge them locally. The combined file is assembled in RAM and downloaded straight to your machine.",
    bullets: [
      "Unlimited files, merged in a single pass",
      "Drag rows to control the final page order",
      "Bookmarks and page numbering preserved with pdf-lib"
    ],
    params: [
      { key: "bookmarks", type: "checkbox", label: "Add a bookmark for each source file", default: true }
    ],
    steps: [
      "Drop your PDF files into the workspace below.",
      "Drag the rows into the reading order you want the merged file to follow.",
      "Click Merge PDF and download the combined document."
    ],
    faqs: [
      { q: "Is there a limit on how many PDFs I can merge?", a: "No fixed limit. Merging runs in your browser's RAM, so the practical ceiling is your device's memory. Files are processed one at a time and written into a single output stream." },
      { q: "Does merging reduce PDF quality?", a: "No. Pages are copied as page objects with pdf-lib, so text stays selectable and images keep their original resolution." },
      { q: "Are my PDFs uploaded to a server?", a: "Never. SYSUE Office has no upload endpoint. The merge happens in local browser memory and the result is handed to you through a download link." }
    ]
  },
  {
    id: "split-pdf",
    hub: "pdf",
    path: "/pdf-tools/split-pdf/",
    title: "Split PDF Files Online",
    h1: "Split a PDF Online: Extract Pages Instantly, Free",
    from: "PDF",
    to: "PDF",
    multiple: false,
    inputs: ["application/pdf"],
    output: { ext: "pdf", mime: "application/pdf", name: "split-pages" },
    summary:
      "Break a PDF into separate files or extract a page range. Choose every-page mode for one file per page, or enter a custom range such as 1-3, 7, 11-14.",
    bullets: [
      "Split every page into its own PDF",
      "Custom ranges with page reordering",
      "Original page size and content untouched"
    ],
    params: [
      {
        key: "mode",
        type: "select",
        label: "Split mode",
        default: "range",
        options: [
          { value: "range", label: "Custom range" },
          { value: "every", label: "One file per page" },
          { value: "extract", label: "Extract a range to one file" }
        ]
      },
      { key: "ranges", type: "text", label: "Pages", default: "1-3", showIf: { mode: ["range", "extract"] }, hint: "1-based page numbers, comma separated." }
    ],
    steps: [
      "Upload the PDF you want to split.",
      "Pick split mode and enter the page numbers or ranges.",
      "Download each extracted PDF, or the single extracted document."
    ],
    faqs: [
      { q: "How do I split a PDF into individual pages?", a: "Choose 'Every page as a separate PDF'. Each page is written to its own file and downloaded with a numbered file name." },
      { q: "Can I extract only the pages I need?", a: "Yes. Use 'Extract one range' and enter the pages you want, for example 5-12, to receive a single PDF containing only those pages." },
      { q: "Does splitting change the file?", a: "The selected pages are copied verbatim. Nothing is re-rendered, so text quality and page geometry are identical to the original." }
    ]
  },
  {
    id: "compress-pdf",
    hub: "pdf",
    path: "/pdf-tools/compress-pdf/",
    title: "Compress PDF Online Free",
    h1: "Compress PDF Online Free: Smaller Files, Fully Local",
    from: "PDF",
    to: "PDF",
    multiple: true,
    inputs: ["application/pdf"],
    output: { ext: "pdf", mime: "application/pdf", name: "compressed" },
    summary:
      "Rebuild and optimise PDF structure to strip redundant objects, duplicate fonts and metadata overhead. Compression runs on-device, so confidential documents are never exposed to a third party.",
    bullets: [
      "Object stream optimisation removes padding and duplicates",
      "Optional metadata scrub for author, title and software tags",
      "Side-by-side original vs optimised size before you download"
    ],
    params: [
      { key: "stripMeta", type: "checkbox", label: "Remove document metadata (author, title, producer)", default: true },
      { key: "objectStreams", type: "checkbox", label: "Pack objects into compressed object streams", default: true }
    ],
    steps: [
      "Drop one or more PDF files into the workspace.",
      "Choose whether to strip metadata and enable object stream packing.",
      "Click Compress PDF and download the optimised files."
    ],
    faqs: [
      { q: "How much smaller will my PDF get?", a: "It depends on the source. Already-optimised files shrink modestly (typically 1-8%), while files exported from word processors or scanners often lose considerably more because duplicate font programs and metadata are removed." },
      { q: "Is the compressed PDF still searchable?", a: "Yes. Text is left intact and is not rasterised, so the output remains fully selectable and searchable." },
      { q: "Why not upload to a compression service?", a: "Uploads mean somebody else stores your document. SYSUE Office rebuilds the file inside browser memory instead: zero server storage, zero bandwidth cost for the publisher." }
    ]
  },
  {
    id: "watermark-pdf",
    hub: "pdf",
    path: "/pdf-tools/watermark-pdf/",
    title: "Add a Watermark to a PDF",
    h1: "Watermark PDF Online Free: Stamp Text Across Every Page",
    from: "PDF",
    to: "PDF",
    multiple: true,
    inputs: ["application/pdf"],
    output: { ext: "pdf", mime: "application/pdf", name: "watermarked.pdf" },
    summary:
      "Stamp a diagonal, horizontal or centred text watermark onto every page of a PDF, whether that is DRAFT, CONFIDENTIAL, sample copy or custom wording, before you send it onward.",
    bullets: [
      "Diagonal, horizontal or centred placement",
      "Opacity control from subtle to full strength",
      "Every page stamped in a single local pass"
    ],
    params: [
      { key: "text", type: "text", label: "Watermark text", default: "CONFIDENTIAL", hint: "Keep it short: one or two words read best." },
      {
        key: "position",
        type: "select",
        label: "Position",
        default: "diagonal",
        options: [
          { value: "diagonal", label: "Diagonal across the page" },
          { value: "center", label: "Centred" },
          { value: "bottom", label: "Bottom of page" }
        ]
      },
      { key: "opacity", type: "select", label: "Opacity", default: "0.18", options: [
        { value: "0.10", label: "Subtle (10%)" },
        { value: "0.18", label: "Light (18%)" },
        { value: "0.35", label: "Medium (35%)" },
        { value: "0.60", label: "Strong (60%)" }
      ] },
      { key: "size", type: "select", label: "Font size", default: "48", options: [
        { value: "28", label: "Small" },
        { value: "48", label: "Medium" },
        { value: "72", label: "Large" },
        { value: "110", label: "Extra large" }
      ] }
    ],
    steps: [
      "Upload the PDF you want to stamp.",
      "Type the watermark wording and choose position, opacity and size.",
      "Click Watermark PDF and download the stamped copy."
    ],
    faqs: [
      { q: "Does the watermark appear on every page?", a: "Yes. The stamp is applied to all pages in one pass, including pages added by a merge or split operation." },
      { q: "Can I make the watermark faint?", a: "Choose 10% or 18% opacity for a light stamp that keeps the document readable, or 60% for a clear DRAFT marking." },
      { q: "Is the watermark permanent?", a: "It is drawn into the page content stream, so it survives copying, printing and re-opening in any PDF reader." }
    ]
  },
  {
    id: "protect-pdf",
    hub: "pdf",
    path: "/pdf-tools/protect-pdf/",
    title: "Protect PDF With a Password",
    h1: "Protect PDF With a Password Online: Free and Private",
    from: "PDF",
    to: "PDF",
    multiple: true,
    inputs: ["application/pdf"],
    output: { ext: "pdf", mime: "application/pdf", name: "protected.pdf" },
    summary:
      "Encrypt a PDF with 128-bit standard security. Set a password to open the file and control whether recipients may print or copy the content. Encryption happens entirely on your device.",
    bullets: [
      "128-bit RC4 standard security (Adobe compatible)",
      "Separate open password and permissions password",
      "Nothing is decrypted or stored anywhere but your browser"
    ],
    params: [
      { key: "userPassword", type: "password", label: "Password to open the file", default: "", required: true, hint: "Recipients must enter this to view the document." },
      { key: "ownerPassword", type: "password", label: "Permissions password (optional)", default: "", hint: "Protects the restriction settings themselves." },
      { key: "allowPrint", type: "checkbox", label: "Allow printing", default: true },
      { key: "allowCopy", type: "checkbox", label: "Allow copying text and images", default: true }
    ],
    steps: [
      "Drop in the PDF you want to lock.",
      "Choose an open password and decide what recipients may print or copy.",
      "Click Protect PDF and download the encrypted file."
    ],
    faqs: [
      { q: "What encryption is used?", a: "The PDF standard security handler with 128-bit RC4 keys, written directly into the file. Adobe Acrobat, Preview, Chrome and every mainstream reader open it without conversion." },
      { q: "Can I recover a lost password?", a: "No, and neither can we. There is no server copy and no recovery key. Keep the password with the file you send." },
      { q: "Do permission settings stop determined attackers?", a: "They stop routine copying and printing, which is what the PDF permissions flag is designed for. Treat them as policy, not as cryptography. Use a strong open password for real secrecy." }
    ]
  },
  {
    id: "unlock-pdf",
    hub: "pdf",
    path: "/pdf-tools/unlock-pdf/",
    title: "Unlock PDF Files",
    h1: "Unlock PDF Online Free: Remove Passwords and Restrictions",
    from: "PDF",
    to: "PDF",
    multiple: true,
    inputs: ["application/pdf"],
    output: { ext: "pdf", mime: "application/pdf", name: "unlocked.pdf" },
    summary:
      "Produce an unprotected copy of a restricted PDF. Files locked only by permissions are unlocked immediately; password-opened files are decrypted in memory with the password you supply.",
    bullets: [
      "Removes print / copy restrictions instantly",
      "Accepts the open password when one is required",
      "Decryption runs locally, so the password never leaves the tab"
    ],
    params: [
      { key: "password", type: "password", label: "Password (leave blank if unknown)", default: "", hint: "Only needed when the document asks for a password to open." },
      { key: "mode", type: "select", label: "Rebuild mode", default: "text", options: [
        { value: "text", label: "Selectable text" },
        { value: "image", label: "Page images" }
      ] }
    ],
    steps: [
      "Drop in the restricted PDF.",
      "Enter the open password if the document asks for one, then start the unlock.",
      "Download the unprotected copy."
    ],
    faqs: [
      { q: "Why does the unlocked file look rebuilt?", a: "PDF readers decrypt content on the fly; writing it back out without encryption means re-drawing the page. Choose selectable text for documents, or page images when exact appearance matters most." },
      { q: "What if I do not know the password?", a: "The file cannot be opened without it. The password is never sent anywhere, so there is nothing for us (or anyone else) to recover it from." },
      { q: "Is unlocking legal?", a: "Only remove restrictions you are entitled to lift. The tool is intended for documents you own or are authorised to access." }
    ]
  },
  {
    id: "pdf-to-word",
    hub: "pdf",
    path: "/pdf-tools/pdf-to-word/",
    title: "Convert PDF to Word Online Free",
    h1: "Convert PDF to Word Online Free: Fully Private, No Upload",
    from: "PDF",
    to: "DOCX",
    multiple: true,
    inputs: ["application/pdf"],
    output: { ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", name: "converted" },
    summary:
      "Extract the text of a PDF and rebuild it as an editable .docx document. Paragraphs, headings and page breaks are reconstructed locally with pdf.js and the docx writer: no upload, no queue, no watermark.",
    bullets: [
      "Editable Word output with real paragraph structure",
      "Flow or page-accurate layout modes",
      "Scanned pages fall back to a clear report instead of guessing"
    ],
    params: [
      { key: "layout", type: "select", label: "Layout mode", default: "flow", options: [
        { value: "flow", label: "Reflowed text (best for editing)" },
        { value: "pages", label: "Page-accurate breaks (keeps page count)" }
      ] },
      { key: "fontSize", type: "select", label: "Body font size", default: "11", options: [
        { value: "10", label: "10 pt" },
        { value: "11", label: "11 pt" },
        { value: "12", label: "12 pt" }
      ] }
    ],
    steps: [
      "Drop the PDF you want to edit into the workspace.",
      "Choose reflowed or page-accurate layout.",
      "Click Convert to Word and download the .docx file."
    ],
    faqs: [
      { q: "Will I be able to edit the result in Word?", a: "Yes. The output is a genuine .docx package with paragraphs and headings. Open it in Word, Pages, Google Docs or LibreOffice and type away." },
      { q: "What happens to scanned PDFs?", a: "A page with no selectable text has no OCR in it to recover, so the converter reports that clearly instead of inventing content. Add an OCR pass upstream for scans." },
      { q: "Why is my file not uploaded?", a: "Conversion uses pdf.js to read pages inside the tab and a local docx writer to package the result. The document never crosses the network. That is the SYSUE Office privacy guarantee." }
    ]
  },
  {
    id: "pdf-to-excel",
    hub: "pdf",
    path: "/pdf-tools/pdf-to-excel/",
    title: "Convert PDF Table to Excel Online",
    h1: "Convert PDF Table to Excel Online Free: Fully Private",
    from: "PDF",
    to: "XLSX",
    multiple: true,
    inputs: ["application/pdf"],
    output: { ext: "xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name: "converted" },
    summary:
      "Pull tabular rows out of a PDF and land them in a spreadsheet. Position-aware text extraction groups items by their x-coordinate into columns, then SheetJS writes a real .xlsx workbook.",
    bullets: [
      "Column detection from the PDF text geometry",
      "Rows-to-cells or raw-lines extraction modes",
      "Numeric columns typed as numbers for instant formulas"
    ],
    params: [
      { key: "mode", type: "select", label: "Table extraction mode", default: "columns", options: [
        { value: "columns", label: "Detect columns from spacing" },
        { value: "lines", label: "One row per line of text" }
      ] },
      { key: "header", type: "checkbox", label: "Treat the first row as column headers", default: true },
      { key: "perSheet", type: "checkbox", label: "One worksheet per PDF page", default: false }
    ],
    steps: [
      "Upload the PDF containing your table or report.",
      "Choose how columns should be detected.",
      "Click Convert to Excel and open the .xlsx in your spreadsheet app."
    ],
    faqs: [
      { q: "Does it work on financial statements?", a: "Yes, as long as the PDF contains a text layer. Rows are grouped by position, so aligned numeric columns land in the right cells." },
      { q: "What about scanned tables?", a: "Scans have no text layer to read, so the converter flags the page rather than guessing at numbers. Wrong figures are worse than an empty sheet." },
      { q: "Is my data used for training or storage?", a: "No. There is no backend: pdf.js reads the file and SheetJS writes the workbook, both inside the browser tab." }
    ]
  },
  {
    id: "pdf-to-powerpoint",
    hub: "pdf",
    path: "/pdf-tools/pdf-to-powerpoint/",
    title: "Convert PDF to PowerPoint Online",
    h1: "Convert PDF to PowerPoint Online Free: Fully Private",
    from: "PDF",
    to: "PPTX",
    multiple: true,
    inputs: ["application/pdf"],
    output: { ext: "pptx", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", name: "converted" },
    summary:
      "Turn each page of a PDF into an editable PowerPoint slide. Headings become slide titles, remaining lines become bullets, assembled locally with pdf.js and PptxGenJS.",
    bullets: [
      "One slide per page, or grouped by heading",
      "Title and body layout with theme colour options",
      "Editable text, not screenshots of the page"
    ],
    params: [
      { key: "structure", type: "select", label: "Slide structure", default: "page", options: [
        { value: "page", label: "One slide per PDF page" },
        { value: "heading", label: "New slide at every heading" }
      ] },
      { key: "bulletsPerSlide", type: "number", label: "Maximum bullets per slide", default: "7", min: 3, max: 16 },
      { key: "theme", type: "select", label: "Deck theme", default: "crimson", options: [
        { value: "crimson", label: "SYSUE Crimson" },
        { value: "slate", label: "Neutral slate" },
        { value: "plain", label: "Plain white" }
      ] }
    ],
    steps: [
      "Upload the PDF you want to present.",
      "Pick slide structure, bullet budget and theme.",
      "Click Convert to PowerPoint and download the .pptx deck."
    ],
    faqs: [
      { q: "Can I edit the slides afterwards?", a: "Yes. Text lands in real PowerPoint placeholders, so you can restyle, reorder and animate it in PowerPoint, Keynote or Google Slides." },
      { q: "Are images copied across?", a: "This converter rebuilds the text structure of each page. For visual-heavy decks, keep the original PDF and place pages as slide backgrounds." },
      { q: "Is the conversion private?", a: "Entirely. Parsing and deck generation both happen in browser memory, which is why there is no upload step and no queue." }
    ]
  },

  /* ----------------------------------------------------------------- WORD */
  {
    id: "word-to-pdf",
    hub: "word",
    path: "/word-tools/word-to-pdf/",
    title: "Convert Word to PDF Online Free",
    h1: "Convert Word to PDF Online Free: No Upload, No Watermark",
    from: "DOCX",
    to: "PDF",
    multiple: true,
    inputs: [".docx"],
    output: { ext: "pdf", mime: "application/pdf", name: "converted" },
    summary:
      "Render a .docx as a print-ready PDF straight from the browser. Mammoth reads the document, the local layout engine paints it to pages, and jsPDF writes the file. Formatting stays intact and nothing is uploaded.",
    bullets: [
      "Paragraphs, lists, tables and inline images preserved",
      "A4 or US Letter page output",
      "Ideal for contracts, CVs and reports that must not shift"
    ],
    params: [
      { key: "pageSize", type: "select", label: "Page size", default: "a4", options: [
        { value: "a4", label: "A4 (210 × 297 mm)" },
        { value: "letter", label: "US Letter (8.5 × 11 in)" }
      ] },
      { key: "margin", type: "select", label: "Margins", default: "18", options: [
        { value: "12", label: "Narrow (12 mm)" },
        { value: "18", label: "Normal (18 mm)" },
        { value: "25", label: "Wide (25 mm)" }
      ] }
    ],
    steps: [
      "Drop in one or more .docx files.",
      "Choose page size and margins.",
      "Click Convert to PDF and download the print-ready file."
    ],
    faqs: [
      { q: "Will tables and images survive?", a: "Yes. The document is rendered from its real HTML representation, so tables keep their structure and embedded images are carried along as data URIs." },
      { q: "Is a Word or Office licence needed?", a: "No. The converter reads the Open XML package directly: no Office installation, no macro risk, no sign-in." },
      { q: "Does the file leave my computer?", a: "Never. Extraction and rendering happen inside the tab; the PDF is delivered through a local object URL." }
    ]
  },
  {
    id: "word-to-excel",
    hub: "word",
    path: "/word-tools/word-to-excel/",
    title: "Convert Word Table to Excel Online Free",
    h1: "Convert Word to Excel Online Free: Tables to Spreadsheet",
    meta:
      "Convert Word to Excel online free. Pull every table from a .docx into a real .xlsx workbook with typed cells. No upload, no account, files stay on your device.",
    from: "DOCX",
    to: "XLSX",
    multiple: true,
    inputs: [".docx"],
    output: { ext: "xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name: "converted" },
    summary:
      "Lift every table out of a Word document into a spreadsheet. Mammoth converts the .docx to semantic HTML, tables become worksheets, and SheetJS writes an .xlsx with typed cells.",
    bullets: [
      "One worksheet per table (or one merged sheet)",
      "Header rows detected from the first table row",
      "Numbers and dates written as real cell types"
    ],
    params: [
      { key: "sheets", type: "select", label: "Worksheet layout", default: "each", options: [
        { value: "each", label: "One worksheet per table" },
        { value: "all", label: "All tables on one worksheet" }
      ] },
      { key: "header", type: "checkbox", label: "First row of each table is a header", default: true },
      { key: "paragraphs", type: "checkbox", label: "Include surrounding paragraphs as rows", default: false }
    ],
    steps: [
      "Upload the Word document that holds your tables.",
      "Choose how the tables map onto worksheets.",
      "Click Convert to Excel and open the workbook."
    ],
    faqs: [
      { q: "What if my document has no tables?", a: "The converter reports that rather than producing an empty file. Paragraphs alone are better served by a PDF or plain text conversion." },
      { q: "Are merged cells handled?", a: "Merged cells keep the content of the originating cell; the spanned cells are left blank, which is the usual spreadsheet convention." },
      { q: "Why is this private by default?", a: "There is no server-side converter to trust. Mammoth and SheetJS both run in the page, so document content never leaves the device." }
    ]
  },
  {
    id: "word-to-powerpoint",
    hub: "word",
    path: "/word-tools/word-to-powerpoint/",
    title: "Convert Word to PowerPoint Online",
    h1: "Convert Word to PowerPoint Online Free: Fully Private",
    from: "DOCX",
    to: "PPTX",
    multiple: true,
    inputs: [".docx"],
    output: { ext: "pptx", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", name: "converted" },
    summary:
      "Turn headings and paragraphs into a slide deck. Heading level 1 becomes a title slide or section slide, level 2 becomes a new slide, and the body text becomes bullets.",
    bullets: [
      "Heading structure drives the slide structure",
      "Body text wrapped into readable bullet counts",
      "Deck theme and title master selectable up front"
    ],
    params: [
      { key: "split", type: "select", label: "Slide breaks", default: "h1", options: [
        { value: "h1", label: "New slide per Heading 1" },
        { value: "h2", label: "New slide per Heading 2" }
      ] },
      { key: "bulletsPerSlide", type: "number", label: "Maximum bullets per slide", default: "6", min: 3, max: 16 },
      { key: "theme", type: "select", label: "Deck theme", default: "crimson", options: [
        { value: "crimson", label: "SYSUE Crimson" },
        { value: "slate", label: "Neutral slate" },
        { value: "plain", label: "Plain white" }
      ] }
    ],
    steps: [
      "Upload the Word document you want to present.",
      "Choose where slides break and how dense each one is.",
      "Click Convert to PowerPoint and download the deck."
    ],
    faqs: [
      { q: "How do I control where slides break?", a: "Choose the heading level that starts a new slide. Headings become slide titles; the paragraphs beneath become the body bullets." },
      { q: "Are images carried over?", a: "Inline images are placed on the slide they belong to when they are embedded in the document; floating shapes are skipped in favour of clean text." },
      { q: "Can I restyle the result?", a: "Yes. The deck uses standard PowerPoint placeholders, so applying your own theme afterwards is a one-click operation." }
    ]
  },
  {
    id: "merge-word",
    hub: "word",
    path: "/word-tools/merge-word/",
    title: "Merge Word Documents Online",
    h1: "Combine Word Documents Online: Free .docx Merge",
    meta:
      "Combine Word documents online free. Merge several .docx files into one in the order you choose. Runs in your browser: no upload, no account, no watermark.",
    from: "DOCX",
    to: "DOCX",
    multiple: true,
    inputs: [".docx"],
    output: { ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", name: "merged-document.docx" },
    summary:
      "Combine several .docx files into a single document in the order you choose. Content is unpacked locally and stitched into one package, which suits contract packs, chapters and report sections.",
    bullets: [
      "Drag to reorder before merging",
      "Optional page break between source files",
      "Keep the original heading hierarchy"
    ],
    params: [
      { key: "pageBreak", type: "checkbox", label: "Start each source document on a new page", default: true },
      { key: "spacer", type: "checkbox", label: "Insert an empty paragraph between documents", default: true }
    ],
    steps: [
      "Drop the Word files you want to combine.",
      "Arrange them in the reading order you need.",
      "Click Merge Word and download the single document."
    ],
    faqs: [
      { q: "Which content is preserved?", a: "Paragraphs, headings, lists and tables survive the merge in document order. Section-level features such as headers, footers and page orientation follow the first source file." },
      { q: "Can I merge ten files at once?", a: "Yes. The files are processed sequentially in memory, so the practical limit is device memory rather than a server quota." },
      { q: "Does the order in the list matter?", a: "Exactly: the merged document follows the row order shown in the workspace, top to bottom." }
    ]
  },

  /* ---------------------------------------------------------------- EXCEL */
  {
    id: "excel-to-word",
    hub: "excel",
    path: "/excel-tools/excel-to-word/",
    title: "Convert Excel to Word Online",
    h1: "Convert Excel to Word Online Free: Fully Private",
    from: "XLSX",
    to: "DOCX",
    multiple: true,
    inputs: [".xlsx"],
    output: { ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", name: "converted" },
    summary:
      "Place a spreadsheet into a Word document as a properly formatted table. SheetJS reads the workbook, the table is written into a .docx, and the file downloads without touching a server.",
    bullets: [
      "One table per worksheet, captioned with the sheet name",
      "Optional column headers and column widths",
      "Numeric cells kept as numbers"
    ],
    params: [
      { key: "sheet", type: "select", label: "Source worksheet", default: "__first__", options: [
        { value: "__first__", label: "First worksheet" },
        { value: "__all__", label: "Every worksheet" }
      ] },
      { key: "headers", type: "checkbox", label: "Promote the first row to a table header", default: true },
      { key: "title", type: "text", label: "Document title", default: "" , hint: "Optional heading placed above the table." }
    ],
    steps: [
      "Upload the workbook you want in Word format.",
      "Choose the worksheet and whether the first row is a header.",
      "Click Convert to Word and download the .docx."
    ],
    faqs: [
      { q: "Do formulas come across as values?", a: "SheetJS returns the computed value of each cell, so the Word table shows results rather than formula strings." },
      { q: "Will a very wide sheet fit?", a: "The table is written at Word's natural width and shrinks to the page margin; for best results export the range you actually need." },
      { q: "Is anything uploaded?", a: "No. Workbook parsing and document generation both run in the browser tab." }
    ]
  },
  {
    id: "excel-to-powerpoint",
    hub: "excel",
    path: "/excel-tools/excel-to-powerpoint/",
    title: "Convert Excel to PowerPoint Online",
    h1: "Convert Excel to PowerPoint Online Free: Fully Private",
    from: "XLSX",
    to: "PPTX",
    multiple: true,
    inputs: [".xlsx"],
    output: { ext: "pptx", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", name: "converted" },
    summary:
      "Turn a spreadsheet into a presentation: each worksheet becomes a slide with its table laid out cleanly, or the first numeric column becomes a bar chart on a single slide.",
    bullets: [
      "Table slides or chart slides from the same workbook",
      "Worksheet names become slide titles",
      "Numbers typed correctly so charts read them as data"
    ],
    params: [
      { key: "mode", type: "select", label: "Slide content", default: "table", options: [
        { value: "table", label: "Table slide per worksheet" },
        { value: "chart", label: "Bar chart from numeric columns" }
      ] },
      { key: "sheet", type: "select", label: "Source worksheet", default: "__all__", options: [
        { value: "__all__", label: "Every worksheet" },
        { value: "__first__", label: "First worksheet only" }
      ] },
      { key: "maxRows", type: "number", label: "Maximum rows per slide", default: "12", min: 3, max: 30 }
    ],
    steps: [
      "Upload the spreadsheet you want to present.",
      "Choose table slides or a chart, and which worksheets to include.",
      "Click Convert to PowerPoint and download the deck."
    ],
    faqs: [
      { q: "How do charts choose their data?", a: "In chart mode the first column becomes the category axis and the first numeric column becomes the series, using the sheet name as the chart title." },
      { q: "What if my sheet has 200 rows?", a: "Rows are capped by the maximum rows setting so slides stay legible. Raise the limit if you need a dense reference slide." },
      { q: "Does this need Excel installed?", a: "No. The workbook is parsed by SheetJS in the browser and the deck is written by PptxGenJS, also in the browser." }
    ]
  },
  {
    id: "excel-to-pdf",
    hub: "excel",
    path: "/excel-tools/excel-to-pdf/",
    title: "Convert Excel to PDF Online Free",
    h1: "Convert Excel to PDF Online Free: Fully Private",
    from: "XLSX",
    to: "PDF",
    multiple: true,
    inputs: [".xlsx"],
    output: { ext: "pdf", mime: "application/pdf", name: "converted" },
    summary:
      "Export a spreadsheet to a paginated PDF. Tables are laid out on A4 or Letter pages with repeating headers, then written locally, which suits figures that must not be edited.",
    bullets: [
      "Column widths derived from the sheet's own widths",
      "Portrait or landscape paging",
      "Header row repeated on every printed page"
    ],
    params: [
      { key: "orientation", type: "select", label: "Orientation", default: "landscape", options: [
        { value: "landscape", label: "Landscape" },
        { value: "portrait", label: "Portrait" }
      ] },
      { key: "pageSize", type: "select", label: "Page size", default: "a4", options: [
        { value: "a4", label: "A4" },
        { value: "letter", label: "US Letter" }
      ] },
      { key: "repeatHeader", type: "checkbox", label: "Repeat header row on each page", default: true }
    ],
    steps: [
      "Drop in the workbook you want to export.",
      "Choose orientation and page size.",
      "Click Convert to PDF and download the paginated file."
    ],
    faqs: [
      { q: "Do charts appear in the PDF?", a: "Cells and their values are exported. Start from a worksheet containing the figures you want printed for predictable results." },
      { q: "How are column widths decided?", a: "The sheet's own column widths are used when present, with a sensible default otherwise, so the layout tracks how the workbook already looks." },
      { q: "Is my financial data uploaded?", a: "No upload exists in the application. Rendering happens on-device and only the finished PDF is downloaded." }
    ]
  },
  {
    id: "excel-to-csv",
    hub: "excel",
    path: "/excel-tools/excel-to-csv/",
    title: "Convert Excel to CSV Online",
    h1: "Convert Excel to CSV Online Free: Fast, Private, No Limits",
    from: "XLSX",
    to: "CSV",
    multiple: true,
    inputs: [".xlsx"],
    output: { ext: "csv", mime: "text/csv", name: "converted" },
    summary:
      "Export a workbook to plain CSV for imports, migrations and databases. Choose the worksheet, the delimiter and how formulas are written. Everything is parsed in browser memory.",
    bullets: [
      "Any worksheet, not just the active one",
      "Comma, semicolon, tab or pipe delimiters",
      "Raw values or displayed values"
    ],
    params: [
      { key: "delimiter", type: "select", label: "Delimiter", default: ",", options: [
        { value: ",", label: "Comma (,)" },
        { value: ";", label: "Semicolon (;)" },
        { value: "\t", label: "Tab" },
        { value: "|", label: "Pipe (|)" }
      ] },
      { key: "sheet", type: "select", label: "Worksheet", default: "__first__", options: [
        { value: "__first__", label: "First worksheet" },
        { value: "__all__", label: "Every worksheet" }
      ] },
      { key: "formulas", type: "checkbox", label: "Write formulas instead of values", default: false },
      { key: "bom", type: "checkbox", label: "Add UTF-8 BOM (opens correctly in Excel)", default: true }
    ],
    steps: [
      "Upload the .xlsx or .xls file.",
      "Pick the worksheet and delimiter.",
      "Click Convert to CSV and download the file."
    ],
    faqs: [
      { q: "Why does Excel show garbled characters?", a: "Leave the UTF-8 BOM option on. It tells desktop Excel the file is UTF-8 instead of the system code page." },
      { q: "Can I convert several sheets?", a: "Yes. Choose 'Every worksheet' and each sheet is written to its own CSV file, named after the sheet." },
      { q: "Are formulas converted correctly?", a: "By default CSV carries the computed values, which is what importers expect. Enable formula mode if your target system reads formula strings." }
    ]
  },

  /* ----------------------------------------------------------- POWERPOINT */
  {
    id: "powerpoint-to-word",
    hub: "powerpoint",
    path: "/powerpoint-tools/powerpoint-to-word/",
    title: "Convert PowerPoint to Word Online",
    h1: "Convert PowerPoint to Word Online Free: Fully Private",
    from: "PPTX",
    to: "DOCX",
    multiple: true,
    inputs: [".pptx"],
    output: { ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", name: "converted" },
    summary:
      "Turn a slide deck into an editable handout. Slide titles become headings, bullet text becomes paragraphs, and speaker notes can be carried across, all unpacked locally from the .pptx package.",
    bullets: [
      "Slide title becomes a Heading 1 with the slide number",
      "Bullet hierarchy maps to Word list levels",
      "Optional inclusion of speaker notes"
    ],
    params: [
      { key: "notes", type: "checkbox", label: "Include speaker notes", default: true },
      { key: "numbers", type: "checkbox", label: "Prefix each section with the slide number", default: true },
      {
        key: "detail",
        type: "select",
        label: "Content detail",
        default: "outline",
        options: [
          { value: "outline", label: "Outline (titles and bullets)" },
          { value: "full", label: "Full text (every text frame)" }
        ]
      }
    ],
    steps: [
      "Upload the .pptx deck you want as a document.",
      "Choose outline or full text, and whether notes are included.",
      "Click Convert to Word and download the handout."
    ],
    faqs: [
      { q: "Does it work with .ppt files?", a: "Save the legacy file as .pptx in PowerPoint first. The local reader unpacks the modern Open XML package only." },
      { q: "Are pictures included?", a: "The text outline is the focus of this converter; images are skipped so the handout stays clean and editable." },
      { q: "Why convert at all?", a: "Handouts, agendas and minutes are easier to edit in Word than to lift out of a deck, and this way the deck never leaves your machine." }
    ]
  },
  {
    id: "powerpoint-to-excel",
    hub: "powerpoint",
    path: "/powerpoint-tools/powerpoint-to-excel/",
    title: "Convert PowerPoint to Excel Online",
    h1: "Convert PowerPoint to Excel Online Free: Fully Private",
    from: "PPTX",
    to: "XLSX",
    multiple: true,
    inputs: [".pptx"],
    output: { ext: "xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name: "converted" },
    summary:
      "Land slide content in a spreadsheet: one row per slide with slide number, title, body text and notes. It is built for reviewing or translating a whole deck at once.",
    bullets: [
      "Slide number, title, body and notes columns",
      "Optional worksheet holding every text frame as rows",
      "Values typed so counts and sorting work immediately"
    ],
    params: [
      { key: "structure", type: "select", label: "Row layout", default: "slide", options: [
        { value: "slide", label: "One row per slide" },
        { value: "textframe", label: "One row per text frame" }
      ] },
      { key: "notes", type: "checkbox", label: "Add a notes column", default: true }
    ],
    steps: [
      "Upload the presentation you want to analyse.",
      "Choose one row per slide or one row per text frame.",
      "Click Convert to Excel and open the spreadsheet."
    ],
    faqs: [
      { q: "Can I use this to review or translate a deck?", a: "That is exactly the workflow: the spreadsheet gives you one row per slide to annotate, translate or check, then you can import it back into your tooling." },
      { q: "What about tables inside slides?", a: "Slide tables are flattened into their cell text so nothing is lost from the row." },
      { q: "Does it read .ppt files?", a: "Convert to .pptx in PowerPoint or Google Slides first; the local reader unpacks the Open XML format only." }
    ]
  },
  {
    id: "powerpoint-to-pdf",
    hub: "powerpoint",
    path: "/powerpoint-tools/powerpoint-to-pdf/",
    title: "Convert PowerPoint to PDF Online",
    h1: "Convert PowerPoint to PDF Online Free: Fully Private",
    from: "PPTX",
    to: "PDF",
    multiple: true,
    inputs: [".pptx"],
    output: { ext: "pdf", mime: "application/pdf", name: "converted" },
    summary:
      "Export a deck to a PDF handout with one 16:9 page per slide. Titles, bullets and speaker note callouts are typeset locally so the file opens anywhere, unchanged.",
    bullets: [
      "One slide per landscape page",
      "Slide number and deck title in the footer",
      "Identical output on every machine that opens it"
    ],
    params: [
      { key: "pageSize", type: "select", label: "Page size", default: "a4-landscape", options: [
        { value: "a4-landscape", label: "A4 landscape" },
        { value: "letter-landscape", label: "US Letter landscape" },
        { value: "slide", label: "Exact 16:9 slide size" }
      ] },
      { key: "notes", type: "checkbox", label: "Append speaker notes under each slide", default: false },
      { key: "numbers", type: "checkbox", label: "Show slide numbers", default: true }
    ],
    steps: [
      "Upload the .pptx presentation.",
      "Choose the page size and whether notes are appended.",
      "Click Convert to PDF and download the deck."
    ],
    faqs: [
      { q: "Will animations and transitions be included?", a: "No. PDFs are static by nature. This exports the final state of each slide, which is what recipients need for reading and printing." },
      { q: "Is the layout identical to PowerPoint?", a: "Text, hierarchy and order are preserved exactly; the converter typesets each slide rather than screenshotting it, so the file stays sharp at any zoom." },
      { q: "Does this require an Office licence?", a: "No. The deck is unpacked and rendered in the browser, with no Office installation, login or upload involved." }
    ]
  }
];

export const TOOLS_BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t]));
export const HUB_BY_ID = Object.fromEntries(HUBS.map((h) => [h.id, h]));

export function toolsForHub(hubId) {
  return TOOLS.filter((t) => t.hub === hubId);
}

export function relatedTools(tool, limit = 6) {
  const sameHub = toolsForHub(tool.hub).filter((t) => t.id !== tool.id);
  const others = TOOLS.filter((t) => t.hub !== tool.hub).slice(0, limit);
  return sameHub.concat(others).slice(0, limit);
}
