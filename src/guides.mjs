/* ==========================================================================
   SYSUE OFFICE task guides
   A small static layer of workflow articles. Each guide answers a real task
   question in plain paragraphs and links to the tool that performs the work.
   The guides carry no scripts and no ad logic of their own: they use the
   shared page shell, so the ad slots, CSP and tool pages stay unchanged.
   ========================================================================== */

import { SITE, TOOLS } from "./tools.mjs";
import { esc, breadcrumbSchema } from "./layout.mjs";

/* Which tool page opens from the "use this tool" block of each guide. The
   first entry is the primary tool for the task. */
export const GUIDE_TOOLS = {
  "/guides/combine-word-documents/": ["merge-word", "word-to-pdf", "merge-pdf"],
  "/guides/word-tables-to-excel/": ["word-to-excel", "excel-to-csv", "excel-to-pdf"],
  "/guides/prepare-a-report-pack/": ["merge-pdf", "compress-pdf", "protect-pdf", "word-to-pdf"]
};

/* The reverse map lets a tool page point at the guide that describes the
   task in full, without a second hand kept list. */
export const GUIDE_FOR_TOOL = Object.fromEntries(
  Object.entries(GUIDE_TOOLS).flatMap(([path, ids]) => ids.map((id) => [id, path]))
);

export const GUIDES = [
  {
    path: "/guides/combine-word-documents/",
    title: "How to Combine Word Documents Into One File",
    h1: "How to combine Word documents into one file",
    description:
      "A practical order of work for combining Word .docx files into one document: plan the reading order, fix headings and numbering, merge in the browser, then check the result.",
    lead:
      "Combining Word files is simple until each source carries its own numbering, headers or page setup. This guide sets the order of work, so the merged file reads as one document instead of a pile of attachments.",
    sections: [
      {
        h2: "1. Decide the reading order before you open a tool",
        paras: [
          "Write the order down first. A merge takes the files in the sequence you give it, so the queue in the tool should match the sequence a reader expects. Rename the files with a number prefix, such as 01-introduction and 02-method, if the names on disk do not already sort the right way.",
          "Decide where each part should start. If every source was written as a separate chapter, a page break between files keeps the structure visible. If the sources are short sections of one memo, a continuous merge reads better, because a page break in the middle of a paragraph looks like a mistake."
        ]
      },
      {
        h2: "2. Make the headings consistent in the source files",
        paras: [
          "The merge keeps the heading levels and list formatting that Word stores in each file. That means a file where the chapter title uses the Title style next to a file where it uses Heading 1 will produce a document with two visual levels for the same job. Fix the styles in the sources before the merge if the outline matters.",
          "A heading style is also what a table of contents and a navigation pane read. Text that is bold and large, but not marked as a heading, stays plain text after the merge. Apply the heading style in Word first, and the merged file can build a proper outline."
        ]
      },
      {
        h2: "3. Check numbering, headers and section breaks",
        paras: [
          "Automatic list numbering restarts per file. Combine three files that each start at 1 and the merged document shows 1, 2, 3 three times. Either set the numbering to continue across files before the merge, or accept the restart and renumber the merged copy by hand.",
          "Headers, footers and margins behave the same way. The merge produces one document, so decide which page setup wins before you run it. If each source needs its own header, keep the files separate and send them as a pack instead of merging them.",
          "Footnotes and endnotes travel with the paragraphs that hold them in most cases, but the numbering may not run in one sequence. Read the notes pages after the merge if the document cites sources."
        ]
      },
      {
        h2: "4. Merge the files in the browser",
        paras: [
          "Open the combine Word documents tool, then drop the .docx files onto the panel or pick them from your device. Drag the rows into reading order and choose whether each source starts on a new page. Run the merge and the combined file downloads to your device.",
          "The work happens inside the tab. There is no upload step, no account and no file size ceiling set by a server, so a contract set or a quarterly report pack stays on your machine while it is combined."
        ]
      },
      {
        h2: "5. Review the merged copy before you send it",
        paras: [
          "Open the result and look at the first page after each join. That is where a missing page break, a repeated heading or a doubled blank page shows up. Scroll the whole document once rather than only the start.",
          "If the merged file needs a table of contents, update the field in Word after the merge. A table of contents that was saved in one source file still lists only that source. Page numbers in the footer need the same check, because the merged file has a new page count.",
          "When the file leaves your control, convert the merged .docx to PDF. A PDF keeps the layout you reviewed, on any device, without a Word installation."
        ]
      },
      {
        h2: "6. When merging is the wrong move",
        paras: [
          "A merge is not a substitute for a master document. If several authors edit their own chapters and you need one file that pulls in the latest version of each, a Word master document or a shared folder is a better fit than a fresh merge every week.",
          "Very large sets are also worth splitting. A hundred-page merge opens slowly on an older laptop, while five chapter files open fast and are easier to review."
        ]
      }
    ]
  },
  {
    path: "/guides/word-tables-to-excel/",
    title: "How to Convert Word Tables to Excel",
    h1: "How to convert Word tables to an Excel workbook",
    description:
      "How to move tables from a Word .docx file into a real Excel workbook: check the table type, clean rows and merged cells, convert in the browser, then check cell types.",
    lead:
      "A table in Word looks like a spreadsheet, but it is stored as a set of paragraphs inside cells. Moving it to Excel works best when you know which tables convert cleanly and what to check afterwards.",
    sections: [
      {
        h2: "1. Check what the Word file actually holds",
        paras: [
          "There are three common shapes. A real Word table has a grid, which is what the converter reads. Text separated by tabs or spaces is a set of paragraphs and will not become a grid. A screenshot of a table is an image, and no text converter can read it without optical character recognition.",
          "Open the document, click inside the table, and use the table tools in Word. If the ribbon shows table design options, the table is real. If the click places a text cursor like any other paragraph, the content is only aligned text."
        ]
      },
      {
        h2: "2. Prepare each table in Word first",
        paras: [
          "Put the header in the first row. The converter treats the top row as the header, and a header that sits in row three becomes an ordinary data row in the workbook.",
          "Remove blank rows and blank columns between blocks. A single empty row splits what should be one range, and the workbook then carries an empty row in the middle of the data.",
          "Fill merged cells before you convert. A merged cell describes one value across several columns, and a spreadsheet needs one value per cell. Split the merge in Word or repeat the value, so the row arrives complete.",
          "Keep one logical table per table. Two side by side tables on the same page are read as separate blocks, which is fine, but a single table that mixes two datasets produces a sheet you must split by hand."
        ]
      },
      {
        h2: "3. Convert the document in the browser",
        paras: [
          "Open the convert Word to Excel tool, then drop the .docx file or pick it from your device. Run the conversion. Every table in the document becomes a worksheet with typed cells, and the header row is kept. A document with no tables is reported instead of returning an empty workbook.",
          "The .docx file is read in the tab and turned into an .xlsx workbook in device memory. Nothing is uploaded, so a price list, a staff schedule or a supplier table never leaves your machine."
        ]
      },
      {
        h2: "4. Check the workbook before you use it",
        paras: [
          "Start with the numbers. Values that arrive as numbers can be summed at once, and text that looks numeric may need a format change. Check columns that hold identifiers, because a leading zero in an account number or a postal code can be lost when the cell holds a number instead of text.",
          "Look at the widest column and the sheet name. Excel sets a default width, so a long description column may show as a row of hashes until you widen it. Rename each sheet after the table it holds, then the workbook reads on its own.",
          "Add a total row only after the data checks out. A total on top of a duplicated row is worse than no total at all."
        ]
      },
      {
        h2: "5. Move from the workbook to the next format",
        paras: [
          "Most teams need the table in one of three places. A CSV export feeds an import step in another system. A PDF shows the table to a reader without Excel. A PowerPoint slide presents one table to a meeting.",
          "The suite covers all three from the same workbook: export to CSV, convert to PDF with a repeating header row, or convert to PowerPoint where each worksheet becomes a table slide."
        ]
      },
      {
        h2: "6. When the document has no tables",
        paras: [
          "If the tool reports that the file holds no tables, the content is text, an image or a layout built from tabs. Rebuild the data as a table in Word, or copy the block into a new spreadsheet by hand. That is a five minute job for one table and worth automating only when it repeats every week."
        ]
      }
    ]
  },
  {
    path: "/guides/prepare-a-report-pack/",
    title: "How to Prepare a Report Pack for Email",
    h1: "How to prepare a report pack for email",
    description:
      "A short workflow for sending a report pack: export the Word files to PDF, place the files in order, reduce the size, protect the file, then name it clearly.",
    lead:
      "A report pack is a set of documents that a reader opens in one sitting. The work is mostly order and format, not content. This guide covers the steps that stop a pack from arriving as six loose attachments with three different layouts.",
    sections: [
      {
        h2: "1. Export each Word file to PDF",
        paras: [
          "A PDF keeps the layout you reviewed. Word files reflow on the reader's machine, and a table that fits on your screen can split across two pages on theirs. Convert each source .docx to PDF in the browser, then work from the PDFs.",
          "Do this after the last content edit. A pack assembled from an earlier draft is a support ticket waiting to happen."
        ]
      },
      {
        h2: "2. Put the pack in order",
        paras: [
          "List the documents in the order a reader needs them: cover note, summary, detail, appendices. Merge the PDFs in that order with the merge PDF tool, drag the rows into place, and add a bookmark for each source if the reader needs to jump between sections.",
          "One merged file is easier to forward and easier to archive than six attachments. It also fixes the order, so a reader cannot open the appendix first by accident."
        ]
      },
      {
        h2: "3. Reduce the size before you attach it",
        paras: [
          "Many mail systems reject attachments above a fixed size, often twenty or twenty five megabytes. A merged pack can pass that limit even when each source file was small.",
          "Compress the merged PDF in the browser. The tool rebuilds the file to remove duplicate objects and optional metadata, and it shows the original and the new size before you download. Text stays selectable, so the pack is still searchable for the reader."
        ]
      },
      {
        h2: "4. Protect the file if it leaves the company",
        paras: [
          "A pack that holds salaries, client names or unreleased figures should carry an open password. Set one in the protect PDF tool and send it through a second channel, such as a chat message or a phone call, never in the same email.",
          "Decide about printing and copying at the same time. If the reader only needs to read the pack, a permissions password that blocks editing is enough. Do not set a permissions password you cannot share, because a locked pack with no owner is a lost pack."
        ]
      },
      {
        h2: "5. Name it so it can be found again",
        paras: [
          "Use a name that carries the client, the period and the version, such as acme-report-2026-q4-v3.pdf. A reader who receives the pack in a thread of forty messages will search for that name, not for the subject line.",
          "Write two lines in the email: what the pack contains and what you want the reader to do. The file is the attachment, not the message."
        ]
      }
    ]
  }
];

export const GUIDE_BY_PATH = Object.fromEntries(GUIDES.map((guide) => [guide.path, guide]));

/* --------------------------------------------------------------- rendering */
const guideLinks = (guide) => {
  const ids = GUIDE_TOOLS[guide.path] || [];
  const items = ids
    .map((id) => {
      const tool = requireTool(id);
      return `<a class="card" href="${tool.path}">
  <span class="ico">${esc(tool.from)} / ${esc(tool.to)}</span>
  <h3>${esc(tool.title)}</h3>
  <p>${esc(tool.summary.split(". ")[0])}${/\.$/.test(tool.summary.split(". ")[0]) ? "" : "."}</p>
  <span class="go">Open tool</span>
</a>`;
    })
    .join("\n");
  return `<div class="card-grid">${items}</div>`;
};

/* The registry is imported lazily through a small lookup, so this module keeps
   one import and the guide text stays free of tool objects. */
let toolIndex = null;
function requireTool(id) {
  if (!toolIndex) toolIndex = new Map(TOOLS.map((tool) => [tool.id, tool]));
  const tool = toolIndex.get(id);
  if (!tool) throw new Error(`guide names unknown tool: ${id}`);
  return tool;
}

const crumb = (items) => `<nav class="breadcrumb" aria-label="Breadcrumb">
  ${items
    .map((it, i) =>
      i === items.length - 1
        ? `<span class="crumb-current" aria-current="page">${esc(it.name)}</span>`
        : `<a class="crumb" href="${it.path}">${esc(it.name)}</a><span class="crumb-sep" aria-hidden="true">/</span>`
    )
    .join(" ")}
</nav>`;

export function guideBody(guide) {
  const others = GUIDES.filter((entry) => entry.path !== guide.path);
  return `<main>
<div class="container crumb-bar">${crumb([
    { name: "Home", path: "/" },
    { name: "Guides", path: "/guides/" },
    { name: guide.title }
  ])}</div>

<section class="section" style="padding-top:6px">
  <div class="container">
    <div class="tool-head">
      <span class="eyebrow">Task guide</span>
      <h1>${esc(guide.h1)}</h1>
      <p>${esc(guide.lead)}</p>
      <div class="tool-tags">
        <span class="tag local">Files stay on this device</span>
        <span class="tag">No account</span>
      </div>
    </div>

    <div class="legal-doc">
      ${guide.sections
        .map((section) => `<h2>${esc(section.h2)}</h2>\n${section.paras.map((p) => `<p>${esc(p)}</p>`).join("\n")}`)
        .join("\n")}
    </div>

    <section class="section" style="padding:36px 0 0">
      <div class="section-head">
        <span class="kicker section-kicker">Tools for this task</span>
        <h2>Do the work in your browser</h2>
        <p>Each tool below opens in its own page and processes the file in the tab. No upload, no account, no watermark.</p>
      </div>
      ${guideLinks(guide)}
    </section>

    <section class="section" style="padding:36px 0 0">
      <div class="section-head">
        <h2>More task guides</h2>
      </div>
      <div class="related">
        ${others.map((entry) => `<a href="${entry.path}">${esc(entry.title)}</a>`).join("\n        ")}
      </div>
      <p class="small" style="margin-top:18px">A step in this guide did not match what you saw? <a href="/contact/">Send feedback</a> with the tool name and browser version.</p>
    </section>
  </div>
</section>
</main>`;
}

export function guideIndexBody() {
  return `<main>
<div class="container crumb-bar">${crumb([{ name: "Home", path: "/" }, { name: "Guides" }])}</div>

<section class="section" style="padding-top:6px">
  <div class="container">
    <div class="tool-head">
      <span class="eyebrow">Guides</span>
      <h1>Task guides for document work</h1>
      <p>Short, practical guides for the jobs that bring people to the suite: combining Word documents, moving Word tables into a workbook and preparing a report pack to send. Each guide ends at the tool that performs the work.</p>
    </div>

    <div class="card-grid">
      ${GUIDES.map(
        (guide) => `<a class="card" href="${guide.path}">
  <span class="ico">Guide</span>
  <h3>${esc(guide.title)}</h3>
  <p>${esc(guide.description)}</p>
  <span class="go">Read guide</span>
</a>`
      ).join("\n")}
    </div>
  </div>
</section>
</main>`;
}

/* ---------------------------------------------------------------- schema */
const GUIDE_DATE = "2026-12-24";

export function guideSchema(guide) {
  const canonical = SITE.origin + guide.path;
  return [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      "@id": canonical + "#article",
      headline: guide.title,
      description: guide.description,
      url: canonical,
      inLanguage: "en",
      datePublished: GUIDE_DATE,
      dateModified: GUIDE_DATE,
      author: { "@id": SITE.origin + "/#organization" },
      publisher: { "@id": SITE.origin + "/#organization" },
      isPartOf: { "@id": SITE.origin + "/#website" },
      mainEntityOfPage: canonical
    },
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": canonical + "#webpage",
      name: guide.title,
      url: canonical,
      description: guide.description,
      inLanguage: "en",
      isPartOf: { "@id": SITE.origin + "/#website" },
      about: { "@id": SITE.origin + "/#organization" }
    },
    breadcrumbSchema(
      [
        { name: "Home", path: "/" },
        { name: "Guides", path: "/guides/" },
        { name: guide.title, path: guide.path }
      ],
      canonical
    )
  ];
}

export function guideIndexSchema() {
  const canonical = SITE.origin + "/guides/";
  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "@id": canonical + "#webpage",
      name: "Task guides for document work",
      url: canonical,
      description:
        "Short, practical guides for combining Word documents, moving Word tables into Excel and preparing a report pack to send.",
      inLanguage: "en",
      isPartOf: { "@id": SITE.origin + "/#website" },
      about: { "@id": SITE.origin + "/#organization" },
      mainEntity: {
        "@type": "ItemList",
        itemListElement: GUIDES.map((guide, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: guide.title,
          url: SITE.origin + guide.path
        }))
      }
    },
    breadcrumbSchema([{ name: "Home", path: "/" }, { name: "Guides", path: "/guides/" }], canonical)
  ];
}
