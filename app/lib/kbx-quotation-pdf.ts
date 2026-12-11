
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";

export type KBXQuotationLine = {
  id: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  group: string;
  dimensions?: string;
  defaultPrice?: boolean;
};

export type KBXQuotationSpace = {
  id: string;
  name: string;
  projectType: string;
  lines: KBXQuotationLine[];
  mainProjectCost: number;
  markup: number;
  discount: number;
  accessoryTotal: number;
  labourTotal: number;
  transportTotal: number;
  serviceTotal: number;
  subtotal: number;
  grandTotal: number;
  notes: string;
};

export type KBXQuotationData = {
  quotationNumber: string;
  issueDate: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  projectName: string;
  projectType: string;
  projectLocation: string;
  preparedBy: string;
  lines: KBXQuotationLine[];
  spaces?: KBXQuotationSpace[];
  mainProjectCost?: number;
  accessoryTotal?: number;
  markup?: number;
  discount?: number;
  subtotal?: number;
  grandTotal: number;
  labourTotal?: number;
  transportTotal?: number;
  serviceTotal?: number;
  notes: string;
  commencement: string;
  duration: string;
};

const RED = rgb(0.569, 0.043, 0.039);
const DARK = rgb(0.10, 0.12, 0.16);
const TEXT = rgb(0.17, 0.19, 0.23);
const MUTED = rgb(0.40, 0.43, 0.48);
const LIGHT = rgb(0.96, 0.965, 0.97);
const BORDER = rgb(0.82, 0.84, 0.87);
const WHITE = rgb(1, 1, 1);

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const FOOTER_LIMIT = 54;

/* -------------------------------------------------------
   KBX LOGO
   Loads public/kbx-logo.svg and converts it to PNG
   because pdf-lib does not embed SVG files directly.
------------------------------------------------------- */

async function embedBrandLogo(pdf: PDFDocument): Promise<PDFImage | null> {
  let objectUrl: string | null = null;

  try {
    const response = await fetch("/kbx-logo.svg", {
      cache: "force-cache",
    });

    if (!response.ok) {
      console.warn("KBX logo could not be loaded.");
      return null;
    }

    const svgText = await response.text();

    const svgBlob = new Blob([svgText], {
      type: "image/svg+xml;charset=utf-8",
    });

    objectUrl = URL.createObjectURL(svgBlob);

    const image = new Image();
    image.decoding = "async";

    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Unable to load KBX SVG logo."));
      image.src = objectUrl!;
    });

    const originalWidth = image.naturalWidth || 600;
    const originalHeight = image.naturalHeight || 300;

    const scale = 3;

    const canvas = document.createElement("canvas");
    canvas.width = originalWidth * scale;
    canvas.height = originalHeight * scale;

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Unable to create logo conversion canvas.");
    }

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Unable to convert KBX logo to PNG."));
        }
      }, "image/png");
    });

    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

    return await pdf.embedPng(pngBytes);
  } catch (error) {
    console.error("KBX logo embedding failed:", error);
    return null;
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

const GROUPS: Array<{ key: string; label: string }> = [
  { key: "materials", label: "MATERIALS AND BOARDS" },
  { key: "hardware", label: "HARDWARE AND FITTINGS" },
  { key: "processing", label: "FABRICATION AND PROCESSING" },
  { key: "worktop", label: "WORKTOPS" },
  { key: "glass", label: "GLASS" },
  { key: "glass-profile", label: "GLASS PROFILES" },
  { key: "accessory", label: "ACCESSORIES" },
];

const money = (value: number) =>
  `GH¢ ${Number(value || 0).toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const amountOf = (line: KBXQuotationLine) =>
  Number(line.quantity || 0) * Number(line.unitPrice || 0);

const safeText = (value: unknown) =>
  String(value ?? "")
    .replace(/₵/g, "GH¢")
    .replace(/[–—]/g, "-")
    .replace(/×/g, "x")
    .replace(/•/g, "|")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, "");

function wrapText(
  value: unknown,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
) {
  const words = safeText(value).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;

    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);

      if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
        let part = "";

        for (const character of word) {
          const next = part + character;

          if (
            font.widthOfTextAtSize(next, fontSize) > maxWidth &&
            part
          ) {
            lines.push(part);
            part = character;
          } else {
            part = next;
          }
        }

        current = part;
      } else {
        current = word;
      }
    }
  }

  if (current) lines.push(current);

  return lines.length ? lines : [""];
}

function drawText(
  page: PDFPage,
  value: unknown,
  x: number,
  y: number,
  font: PDFFont,
  size = 8,
  color = TEXT
) {
  page.drawText(safeText(value), {
    x,
    y,
    size,
    font,
    color,
  });
}

function drawRight(
  page: PDFPage,
  value: unknown,
  rightX: number,
  y: number,
  font: PDFFont,
  size = 8,
  color = TEXT
) {
  const clean = safeText(value);

  drawText(
    page,
    clean,
    rightX - font.widthOfTextAtSize(clean, size),
    y,
    font,
    size,
    color
  );
}

/* -------------------------------------------------------
   BRAND HEADER
------------------------------------------------------- */

function drawBrandHeader(
  page: PDFPage,
  bold: PDFFont,
  regular: PDFFont,
  title: string,
  logo: PDFImage | null
) {
  const center = PAGE_WIDTH / 2;

  if (logo) {
    const maxLogoWidth = 145;
    const maxLogoHeight = 39;

    const scale = Math.min(
      maxLogoWidth / logo.width,
      maxLogoHeight / logo.height
    );

    const logoWidth = logo.width * scale;
    const logoHeight = logo.height * scale;

    page.drawImage(logo, {
      x: center - logoWidth / 2,
      y: PAGE_HEIGHT - 48 - logoHeight,
      width: logoWidth,
      height: logoHeight,
    });
  } else {
    drawText(
      page,
      "KBX",
      center - 25,
      PAGE_HEIGHT - 44,
      bold,
      21,
      DARK
    );

    drawText(
      page,
      "SPATIAL ATELIER",
      center - 38,
      PAGE_HEIGHT - 57,
      regular,
      7,
      RED
    );
  }

  drawText(
    page,
    title.toUpperCase(),
    MARGIN,
    PAGE_HEIGHT - 96,
    bold,
    15,
    DARK
  );

  page.drawLine({
    start: { x: MARGIN, y: PAGE_HEIGHT - 106 },
    end: { x: PAGE_WIDTH - MARGIN, y: PAGE_HEIGHT - 106 },
    thickness: 1.5,
    color: RED,
  });
}

function drawFooter(
  page: PDFPage,
  regular: PDFFont,
  pageNumber: number
) {
  page.drawLine({
    start: { x: MARGIN, y: 34 },
    end: { x: PAGE_WIDTH - MARGIN, y: 34 },
    thickness: 0.6,
    color: BORDER,
  });

  drawText(
    page,
    "KBX SPATIAL ATELIER | ACCRA, GHANA",
    MARGIN,
    21,
    regular,
    6.5,
    MUTED
  );

  drawRight(
    page,
    "+233 558 167 009 | +233 209 468 411",
    PAGE_WIDTH - MARGIN,
    21,
    regular,
    6.5,
    MUTED
  );

  drawRight(
    page,
    `Page ${pageNumber}`,
    PAGE_WIDTH - MARGIN,
    9,
    regular,
    6,
    MUTED
  );
}

function createPage(
  document: PDFDocument,
  regular: PDFFont,
  bold: PDFFont,
  title: string,
  pageNumber: number,
  logo: PDFImage | null
) {
  const page = document.addPage([
    PAGE_WIDTH,
    PAGE_HEIGHT,
  ]);

  drawBrandHeader(page, bold, regular, title, logo);
  drawFooter(page, regular, pageNumber);

  return page;
}

function drawSectionHeading(
  page: PDFPage,
  label: string,
  y: number,
  bold: PDFFont
) {
  drawText(
    page,
    label.toUpperCase(),
    MARGIN,
    y,
    bold,
    8.5,
    RED
  );

  page.drawLine({
    start: { x: MARGIN, y: y - 5 },
    end: { x: PAGE_WIDTH - MARGIN, y: y - 5 },
    thickness: 0.55,
    color: BORDER,
  });

  return y - 19;
}

function drawInfoBox(
  page: PDFPage,
  label: string,
  value: string,
  x: number,
  y: number,
  width: number,
  regular: PDFFont,
  bold: PDFFont
) {
  page.drawRectangle({
    x,
    y: y - 27,
    width,
    height: 32,
    color: LIGHT,
    borderColor: BORDER,
    borderWidth: 0.5,
  });

  drawText(
    page,
    label.toUpperCase(),
    x + 7,
    y - 5,
    bold,
    6,
    MUTED
  );

  drawText(
    page,
    value || "N/A",
    x + 7,
    y - 18,
    regular,
    7.5,
    DARK
  );
}

function drawTableHeader(
  page: PDFPage,
  y: number,
  bold: PDFFont,
  columns: Array<{
    x: number;
    width: number;
    label: string;
    align?: "left" | "right";
  }>
) {
  page.drawRectangle({
    x: MARGIN,
    y: y - 19,
    width: CONTENT_WIDTH,
    height: 20,
    color: DARK,
  });

  for (const column of columns) {
    if (column.align === "right") {
      drawRight(
        page,
        column.label,
        column.x + column.width - 6,
        y - 12.5,
        bold,
        6.5,
        WHITE
      );
    } else {
      drawText(
        page,
        column.label,
        column.x + 6,
        y - 12.5,
        bold,
        6.5,
        WHITE
      );
    }
  }

  return y - 19;
}

function safeFilename(value: string) {
  return (
    value
      .trim()
      .replace(/[^a-z0-9-_ ]/gi, "")
      .replace(/\s+/g, "-")
      .slice(0, 60) || "quotation"
  );
}

function downloadPdf(bytes: Uint8Array, filename: string) {
  const blob = new Blob(
    [bytes as BlobPart],
    { type: "application/pdf" }
  );

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sumLines(lines: KBXQuotationLine[]) {
  return lines.reduce(
    (total, line) => total + amountOf(line),
    0
  );
}

function groupTotal(
  lines: KBXQuotationLine[],
  group: string
) {
  return sumLines(
    lines.filter((line) => line.group === group)
  );
}

function orderedGroups(lines: KBXQuotationLine[]) {
  const known = GROUPS.map((group) => group.key);

  const excluded = [
    "labour",
    "transport",
    "service",
    "markup",
    "discount",
  ];

  const unknown = Array.from(
    new Set(
      lines
        .map((line) => line.group)
        .filter(
          (group) =>
            group &&
            !known.includes(group) &&
            !excluded.includes(group)
        )
    )
  );

  return [
    ...GROUPS,
    ...unknown.map((key) => ({
      key,
      label: key.replace(/[-_]/g, " ").toUpperCase(),
    })),
  ];
}

function drawWrappedNote(
  page: PDFPage,
  label: string,
  value: string,
  y: number,
  regular: PDFFont,
  bold: PDFFont
) {
  const lines = wrapText(
    value,
    regular,
    6.8,
    CONTENT_WIDTH - 12
  ).slice(0, 8);

  const height = 22 + lines.length * 9;

  page.drawRectangle({
    x: MARGIN,
    y: y - height + 4,
    width: CONTENT_WIDTH,
    height,
    color: LIGHT,
    borderColor: BORDER,
    borderWidth: 0.4,
  });

  drawText(
    page,
    label.toUpperCase(),
    MARGIN + 6,
    y - 8,
    bold,
    6.3,
    RED
  );

  lines.forEach((line, index) =>
    drawText(
      page,
      line,
      MARGIN + 6,
      y - 19 - index * 9,
      regular,
      6.8
    )
  );

  return y - height - 7;
}

function drawLineRow(
  page: PDFPage,
  line: KBXQuotationLine,
  rowNumber: number,
  y: number,
  regular: PDFFont,
  bold: PDFFont,
  options: { customer?: boolean } = {}
) {
  const description = [
    line.description,
    line.dimensions,
  ]
    .filter(Boolean)
    .join(" | ");

  const descriptionLines = wrapText(
    description,
    regular,
    7,
    options.customer ? 245 : 205
  );

  const rowHeight = Math.max(
    21,
    descriptionLines.length * 9 + 7
  );

  if (rowNumber % 2 === 0) {
    page.drawRectangle({
      x: MARGIN,
      y: y - rowHeight,
      width: CONTENT_WIDTH,
      height: rowHeight,
      color: LIGHT,
    });
  }

  drawText(
    page,
    String(rowNumber).padStart(2, "0"),
    MARGIN + 5,
    y - 13,
    regular,
    6.8
  );

  descriptionLines.forEach((lineText, index) => {
    drawText(
      page,
      lineText,
      MARGIN + 29,
      y - 13 - index * 9,
      regular,
      7
    );
  });

  if (options.customer) {
    drawRight(
      page,
      String(line.quantity),
      MARGIN + 323,
      y - 13,
      regular,
      7
    );

    drawRight(
      page,
      money(line.unitPrice),
      MARGIN + 423,
      y - 13,
      regular,
      6.8
    );

    drawRight(
      page,
      money(amountOf(line)),
      PAGE_WIDTH - MARGIN - 5,
      y - 13,
      bold,
      6.8
    );
  } else {
    drawRight(
      page,
      String(line.quantity),
      MARGIN + 280,
      y - 13,
      regular,
      7
    );

    drawText(
      page,
      line.unit,
      MARGIN + 290,
      y - 13,
      regular,
      6.5
    );

    drawRight(
      page,
      money(line.unitPrice),
      MARGIN + 430,
      y - 13,
      regular,
      6.5
    );

    drawRight(
      page,
      money(amountOf(line)),
      PAGE_WIDTH - MARGIN - 5,
      y - 13,
      bold,
      6.5
    );
  }

  page.drawLine({
    start: { x: MARGIN, y: y - rowHeight },
    end: {
      x: PAGE_WIDTH - MARGIN,
      y: y - rowHeight,
    },
    thickness: 0.3,
    color: BORDER,
  });

  return y - rowHeight;
}

function drawGroupHeading(
  page: PDFPage,
  label: string,
  y: number,
  bold: PDFFont
) {
  page.drawRectangle({
    x: MARGIN,
    y: y - 14,
    width: CONTENT_WIDTH,
    height: 15,
    color: LIGHT,
  });

  drawText(
    page,
    label,
    MARGIN + 6,
    y - 10,
    bold,
    6.8,
    RED
  );

  return y - 16;
}

function drawTotalsRow(
  page: PDFPage,
  label: string,
  amount: number,
  y: number,
  regular: PDFFont,
  bold: PDFFont,
  options: {
    strong?: boolean;
    negative?: boolean;
  } = {}
) {
  const font = options.strong ? bold : regular;

  drawText(
    page,
    label,
    MARGIN + 255,
    y,
    font,
    options.strong ? 8 : 7.5,
    options.strong ? DARK : TEXT
  );

  drawRight(
    page,
    `${options.negative ? "-" : ""}${money(
      Math.abs(amount)
    )}`,
    PAGE_WIDTH - MARGIN,
    y,
    font,
    options.strong ? 8.5 : 7.5,
    options.strong ? DARK : TEXT
  );

  return y - (options.strong ? 18 : 14);
}

function drawFinalTotal(
  page: PDFPage,
  amount: number,
  y: number,
  bold: PDFFont
) {
  page.drawRectangle({
    x: MARGIN + 235,
    y: y - 24,
    width: CONTENT_WIDTH - 235,
    height: 29,
    color: RED,
  });

  drawText(
    page,
    "TOTAL QUOTATION AMOUNT",
    MARGIN + 244,
    y - 13,
    bold,
    7.5,
    WHITE
  );

  drawRight(
    page,
    money(amount),
    PAGE_WIDTH - MARGIN - 8,
    y - 13,
    bold,
    9,
    WHITE
  );

  return y - 38;
}

function drawClientDetails(
  page: PDFPage,
  data: KBXQuotationData,
  y: number,
  regular: PDFFont,
  bold: PDFFont
) {
  page.drawRectangle({
    x: MARGIN,
    y: y - 51,
    width: CONTENT_WIDTH,
    height: 56,
    color: LIGHT,
    borderColor: BORDER,
    borderWidth: 0.5,
  });

  page.drawRectangle({
    x: MARGIN,
    y: y - 51,
    width: 3,
    height: 56,
    color: RED,
  });

  const leftX = MARGIN + 11;
  const rightX = MARGIN + 278;
  const leftValue = MARGIN + 95;
  const rightValue = MARGIN + 370;

  const rows = [
    [
      "CLIENT:",
      data.clientName,
      "PROJECT:",
      data.projectName || data.projectType,
    ],
    [
      "PHONE:",
      data.clientPhone || "N/A",
      "LOCATION:",
      data.projectLocation || "N/A",
    ],
    [
      "EMAIL:",
      data.clientEmail || "N/A",
      "PREPARED BY:",
      data.preparedBy || "KBX Spatial Atelier",
    ],
  ];

  rows.forEach((row, index) => {
    const lineY = y - 13 - index * 16;

    drawText(page, row[0], leftX, lineY, bold, 6.2, MUTED);
    drawText(page, row[1], leftValue, lineY, regular, 7.2);

    drawText(page, row[2], rightX, lineY, bold, 6.2, MUTED);
    drawText(page, row[3], rightValue, lineY, regular, 7.0);
  });

  return y - 66;
}

function drawPaymentTerms(
  page: PDFPage,
  y: number,
  regular: PDFFont,
  bold: PDFFont
) {
  y = drawSectionHeading(
    page,
    "Payment terms",
    y,
    bold
  );

  const gap = 10;
  const width = (CONTENT_WIDTH - gap) / 2;
  const height = 48;

  [MARGIN, MARGIN + width + gap].forEach((x) => {
    page.drawRectangle({
      x,
      y: y - height,
      width,
      height,
      color: LIGHT,
      borderColor: BORDER,
      borderWidth: 0.5,
    });

    page.drawLine({
      start: { x, y },
      end: { x: x + width, y },
      thickness: 2,
      color: RED,
    });
  });

  drawText(
    page,
    "70% INITIAL PAYMENT",
    MARGIN + 8,
    y - 14,
    bold,
    7.2,
    RED
  );

  wrapText(
    "A 70% deposit is required before cutting, fabrication and assembly commence.",
    regular,
    6.7,
    width - 16
  )
    .slice(0, 2)
    .forEach((line, index) =>
      drawText(
        page,
        line,
        MARGIN + 8,
        y - 27 - index * 9,
        regular,
        6.7
      )
    );

  drawText(
    page,
    "30% FINAL PAYMENT",
    MARGIN + width + gap + 8,
    y - 14,
    bold,
    7.2,
    RED
  );

  wrapText(
    "The remaining 30% balance is payable during installation.",
    regular,
    6.7,
    width - 16
  )
    .slice(0, 2)
    .forEach((line, index) =>
      drawText(
        page,
        line,
        MARGIN + width + gap + 8,
        y - 27 - index * 9,
        regular,
        6.7
      )
    );

  return y - height - 13;
}

/* -------------------------------------------------------
   INTERNAL COSTING PDF
------------------------------------------------------- */

export async function generateInternalCostingPdf(
  data: KBXQuotationData
) {
  const pdf = await PDFDocument.create();

  pdf.setTitle(
    `KBX Internal Costing - ${data.quotationNumber}`
  );

  pdf.setAuthor("KBX Spatial Atelier");
  pdf.setSubject("Confidential internal project costing");

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  // Load the actual KBX SVG logo once for this PDF.
  const logo = await embedBrandLogo(pdf);

  let pageNumber = 1;

  let page = createPage(
    pdf,
    regular,
    bold,
    "Internal Project Costing",
    pageNumber,
    logo
  );

  let y = PAGE_HEIGHT - 121;

  drawInfoBox(
    page,
    "Quotation reference",
    data.quotationNumber,
    MARGIN,
    y,
    155,
    regular,
    bold
  );

  drawInfoBox(
    page,
    "Issue date",
    data.issueDate,
    MARGIN + 165,
    y,
    105,
    regular,
    bold
  );

  drawInfoBox(
    page,
    "Project type",
    data.projectType,
    MARGIN + 280,
    y,
    CONTENT_WIDTH - 280,
    regular,
    bold
  );

  y -= 46;

  y = drawSectionHeading(
    page,
    "Client and project information",
    y,
    bold
  );

  y = drawClientDetails(
    page,
    data,
    y,
    regular,
    bold
  );

  const columns = [
    {
      x: MARGIN,
      width: 24,
      label: "NO.",
    },
    {
      x: MARGIN + 24,
      width: 220,
      label: "ITEM DESCRIPTION / SPECIFICATION",
    },
    {
      x: MARGIN + 244,
      width: 38,
      label: "QTY",
      align: "right" as const,
    },
    {
      x: MARGIN + 282,
      width: 65,
      label: "UNIT",
    },
    {
      x: MARGIN + 347,
      width: 82,
      label: "UNIT COST",
      align: "right" as const,
    },
    {
      x: MARGIN + 429,
      width: CONTENT_WIDTH - 429,
      label: "TOTAL",
      align: "right" as const,
    },
  ];

  const drawHeader = () => {
    y = drawTableHeader(page, y, bold, columns);
  };

  y = drawSectionHeading(
    page,
    "Full item-by-item costing breakdown",
    y,
    bold
  );

  drawHeader();

  let rowNumber = 0;

  const ensureRoom = (height: number) => {
    if (y - height < FOOTER_LIMIT) {
      pageNumber += 1;

      page = createPage(
        pdf,
        regular,
        bold,
        "Internal Project Costing",
        pageNumber,
        logo
      );

      y = PAGE_HEIGHT - 125;
      drawHeader();
    }
  };

  const drawInternalLines = (
    linesToDraw: KBXQuotationLine[]
  ) => {
    for (const group of orderedGroups(linesToDraw)) {
      const grouped = linesToDraw.filter(
        (line) => line.group === group.key
      );

      if (!grouped.length) continue;

      ensureRoom(38);

      y = drawGroupHeading(
        page,
        group.label,
        y,
        bold
      );

      for (const line of grouped) {
        const wrapped = wrapText(
          [
            line.description,
            line.dimensions,
          ]
            .filter(Boolean)
            .join(" | "),
          regular,
          7,
          205
        );

        const rowHeight = Math.max(
          21,
          wrapped.length * 9 + 7
        );

        ensureRoom(rowHeight);

        rowNumber += 1;

        y = drawLineRow(
          page,
          line,
          rowNumber,
          y,
          regular,
          bold
        );
      }
    }
  };

  // Keep every room or space separately itemised.
  if (data.spaces?.length) {
    for (const space of data.spaces) {
      ensureRoom(58);

      y = drawGroupHeading(
        page,
        `${space.name} - ${space.projectType}`,
        y,
        bold
      );

      drawInternalLines(space.lines);

      if (space.notes) {
        const noteHeight =
          22 +
          Math.min(
            8,
            wrapText(
              space.notes,
              regular,
              6.8,
              CONTENT_WIDTH - 12
            ).length
          ) *
            9;

        ensureRoom(noteHeight);

        y = drawWrappedNote(
          page,
          `${space.name} layout and cabinet specifications`,
          space.notes,
          y,
          regular,
          bold
        );
      }
    }
  } else {
    drawInternalLines(
      data.lines.filter(
        (line) =>
          ![
            "labour",
            "transport",
            "service",
            "markup",
            "discount",
          ].includes(line.group)
      )
    );
  }

  const commercialGroups = [
    "labour",
    "transport",
    "service",
    "markup",
    "discount",
  ];

  const commercialLines = data.lines.filter(
    (line) => commercialGroups.includes(line.group)
  );

  if (commercialLines.length) {
    ensureRoom(38);

    y = drawGroupHeading(
      page,
      "COMMERCIAL ADJUSTMENTS",
      y,
      bold
    );

    for (const line of commercialLines) {
      const wrapped = wrapText(
        line.description,
        regular,
        7,
        205
      );

      const rowHeight = Math.max(
        21,
        wrapped.length * 9 + 7
      );

      ensureRoom(rowHeight);

      rowNumber += 1;

      y = drawLineRow(
        page,
        line,
        rowNumber,
        y,
        regular,
        bold
      );
    }
  }

  const detailedCostLines = data.spaces?.length
    ? data.spaces.flatMap((space) => space.lines)
    : data.lines.filter(
        (line) => !commercialGroups.includes(line.group)
      );

  const itemSubtotal = sumLines(
    detailedCostLines.filter(
      (line) => line.group !== "accessory"
    )
  );

  const accessoryTotal =
    data.accessoryTotal ??
    groupTotal(data.lines, "accessory");

  const labourTotal =
    data.labourTotal ??
    groupTotal(data.lines, "labour");

  const transportTotal =
    data.transportTotal ??
    groupTotal(data.lines, "transport");

  const serviceTotal =
    data.serviceTotal ??
    groupTotal(data.lines, "service");

  const markup =
    data.markup ??
    groupTotal(data.lines, "markup");

  const discount =
    data.discount ??
    Math.abs(groupTotal(data.lines, "discount"));

  const subtotal =
    data.subtotal ??
    (
      itemSubtotal +
      accessoryTotal +
      markup +
      labourTotal +
      transportTotal +
      serviceTotal
    );

  const grandTotal = Number(
    data.grandTotal ?? subtotal - discount
  );

  ensureRoom(170);

  y -= 8;

  y = drawSectionHeading(
    page,
    "Cost and quotation summary",
    y,
    bold
  );

  y = drawTotalsRow(
    page,
    "Materials, hardware, processing, worktops and glass",
    itemSubtotal,
    y,
    regular,
    bold
  );

  if (accessoryTotal) {
    y = drawTotalsRow(
      page,
      "Accessories",
      accessoryTotal,
      y,
      regular,
      bold
    );
  }

  if (markup) {
    y = drawTotalsRow(
      page,
      "Markup",
      markup,
      y,
      regular,
      bold
    );
  }

  if (labourTotal) {
    y = drawTotalsRow(
      page,
      "Labour and installation",
      labourTotal,
      y,
      regular,
      bold
    );
  }

  if (transportTotal) {
    y = drawTotalsRow(
      page,
      "Transport",
      transportTotal,
      y,
      regular,
      bold
    );
  }

  if (serviceTotal) {
    y = drawTotalsRow(
      page,
      "Other services",
      serviceTotal,
      y,
      regular,
      bold
    );
  }

  y = drawTotalsRow(
    page,
    "Subtotal before discount",
    subtotal,
    y,
    regular,
    bold,
    { strong: true }
  );

  if (discount) {
    y = drawTotalsRow(
      page,
      "Discount",
      discount,
      y,
      regular,
      bold,
      { negative: true }
    );
  }

  y = drawFinalTotal(
    page,
    grandTotal,
    y,
    bold
  );

  if (y < 95) {
    pageNumber += 1;

    page = createPage(
      pdf,
      regular,
      bold,
      "Internal Project Costing",
      pageNumber,
      logo
    );

    y = PAGE_HEIGHT - 125;
  }

  drawText(
    page,
    "CONFIDENTIAL INTERNAL DOCUMENT - NOT FOR CUSTOMER DISTRIBUTION",
    MARGIN,
    y - 3,
    bold,
    6.8,
    RED
  );

  const bytes = await pdf.save();

  downloadPdf(
    bytes,
    `KBX-${safeFilename(data.clientName)}-${data.quotationNumber}-Internal-Costing.pdf`
  );
}

/* -------------------------------------------------------
   CUSTOMER QUOTATION PDF
------------------------------------------------------- */

export async function generateCustomerQuotationPdf(
  data: KBXQuotationData
) {
  const pdf = await PDFDocument.create();

  pdf.setTitle(
    `KBX Quotation - ${data.quotationNumber}`
  );

  pdf.setAuthor("KBX Spatial Atelier");
  pdf.setSubject("Customer project quotation");

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  // Load the actual KBX SVG logo once for this PDF.
  const logo = await embedBrandLogo(pdf);

  let pageNumber = 1;

  let page = createPage(
    pdf,
    regular,
    bold,
    "Project Quotation",
    pageNumber,
    logo
  );

  let y = PAGE_HEIGHT - 121;

  drawInfoBox(
    page,
    "Quotation reference",
    data.quotationNumber,
    MARGIN,
    y,
    155,
    regular,
    bold
  );

  drawInfoBox(
    page,
    "Issue date",
    data.issueDate,
    MARGIN + 165,
    y,
    105,
    regular,
    bold
  );

  drawInfoBox(
    page,
    "Project type",
    data.projectType,
    MARGIN + 280,
    y,
    CONTENT_WIDTH - 280,
    regular,
    bold
  );

  y -= 46;

  y = drawSectionHeading(
    page,
    "Client and project information",
    y,
    bold
  );

  y = drawClientDetails(
    page,
    data,
    y,
    regular,
    bold
  );

  y = drawSectionHeading(
    page,
    "Scope of work and deliverables",
    y,
    bold
  );

  const scope = [
    "Consultation and design brief",
    "Site survey and measurements",
    "Concept development and spatial planning",
    "3D visualisation and technical drawings",
    "Custom joinery and fabrication",
    "Procurement and installation",
  ];

  const scopeWidth = CONTENT_WIDTH / 3;

  scope.forEach((item, index) => {
    const column = index % 3;
    const row = Math.floor(index / 3);

    drawText(
      page,
      `- ${item}`,
      MARGIN + column * scopeWidth + 3,
      y - row * 12,
      regular,
      6.5
    );
  });

  y -= 29;

  y = drawSectionHeading(
    page,
    "Itemised quotation",
    y,
    bold
  );

  const columns = [
    {
      x: MARGIN,
      width: 24,
      label: "NO.",
    },
    {
      x: MARGIN + 24,
      width: 267,
      label: "ITEM DESCRIPTION AND SPECIFICATION",
    },
    {
      x: MARGIN + 291,
      width: 39,
      label: "QTY",
      align: "right" as const,
    },
    {
      x: MARGIN + 330,
      width: 88,
      label: "UNIT PRICE",
      align: "right" as const,
    },
    {
      x: MARGIN + 418,
      width: CONTENT_WIDTH - 418,
      label: "TOTAL",
      align: "right" as const,
    },
  ];

  const drawHeader = () => {
    y = drawTableHeader(page, y, bold, columns);
  };

  drawHeader();

  let rowNumber = 0;

  const drawCustomerRow = (line: KBXQuotationLine) => {
    const description = [
      line.description,
      line.dimensions,
    ]
      .filter(Boolean)
      .join(" | ");

    const wrapped = wrapText(
      description,
      regular,
      7,
      245
    );

    const rowHeight = Math.max(
      21,
      wrapped.length * 9 + 7
    );

    if (y - rowHeight < FOOTER_LIMIT) {
      pageNumber += 1;

      page = createPage(
        pdf,
        regular,
        bold,
        "Project Quotation",
        pageNumber,
        logo
      );

      y = PAGE_HEIGHT - 125;
      drawHeader();
    }

    rowNumber += 1;

    y = drawLineRow(
      page,
      line,
      rowNumber,
      y,
      regular,
      bold,
      { customer: true }
    );
  };

  const drawCustomerGroups = (
    linesToDraw: KBXQuotationLine[]
  ) => {
    for (const group of orderedGroups(linesToDraw)) {
      const grouped = linesToDraw.filter(
        (line) => line.group === group.key
      );

      if (!grouped.length) continue;

      if (y < 100) {
        pageNumber += 1;

        page = createPage(
          pdf,
          regular,
          bold,
          "Project Quotation",
          pageNumber,
          logo
        );

        y = PAGE_HEIGHT - 125;
        drawHeader();
      }

      y = drawGroupHeading(
        page,
        group.label,
        y,
        bold
      );

      grouped.forEach(drawCustomerRow);
    }
  };

  // Keep itemised lines grouped by category and by room.
  if (data.spaces?.length) {
    for (const space of data.spaces) {
      if (y < 100) {
        pageNumber += 1;

        page = createPage(
          pdf,
          regular,
          bold,
          "Project Quotation",
          pageNumber,
          logo
        );

        y = PAGE_HEIGHT - 125;
        drawHeader();
      }

      y = drawGroupHeading(
        page,
        `${space.name} - ${space.projectType}`,
        y,
        bold
      );

      drawCustomerGroups(space.lines);

      if (space.notes) {
        const noteHeight =
          22 +
          Math.min(
            8,
            wrapText(
              space.notes,
              regular,
              6.8,
              CONTENT_WIDTH - 12
            ).length
          ) *
            9;

        if (y - noteHeight < FOOTER_LIMIT) {
          pageNumber += 1;

          page = createPage(
            pdf,
            regular,
            bold,
            "Project Quotation",
            pageNumber,
            logo
          );

          y = PAGE_HEIGHT - 125;
          drawHeader();
        }

        y = drawWrappedNote(
          page,
          `${space.name} layout and cabinet specifications`,
          space.notes,
          y,
          regular,
          bold
        );
      }
    }
  } else {
    drawCustomerGroups(data.lines);
  }

  const labourTotal =
    data.labourTotal ??
    groupTotal(data.lines, "labour");

  const transportTotal =
    data.transportTotal ??
    groupTotal(data.lines, "transport");

  const serviceTotal =
    data.serviceTotal ??
    groupTotal(data.lines, "service");

  const markup =
    data.markup ??
    groupTotal(data.lines, "markup");

  const discount =
    data.discount ??
    Math.abs(groupTotal(data.lines, "discount"));

  const itemSubtotal = data.spaces?.length
    ? sumLines(
        data.spaces.flatMap((space) => space.lines)
      )
    : sumLines(
        data.lines.filter((line) =>
          orderedGroups(data.lines).some(
            (group) => group.key === line.group
          )
        )
      );

  const subtotal =
    data.subtotal ??
    (
      itemSubtotal +
      labourTotal +
      transportTotal +
      serviceTotal +
      markup
    );

  const grandTotal = Number(
    data.grandTotal ?? subtotal - discount
  );

  const summaryRows: Array<
    [string, number, boolean?]
  > = [
    [
      "Itemised materials, hardware, fabrication and accessories",
      itemSubtotal,
    ],
    ...(labourTotal
      ? [["Labour and installation", labourTotal] as [string, number]]
      : []),
    ...(transportTotal
      ? [["Transport", transportTotal] as [string, number]]
      : []),
    ...(serviceTotal
      ? [["Other services", serviceTotal] as [string, number]]
      : []),
    ...(markup
      ? [["Markup", markup] as [string, number]]
      : []),
    ["Subtotal before discount", subtotal, true],
    ...(discount
      ? [["Discount", discount, false] as [string, number, boolean]]
      : []),
  ];

  const summaryHeight =
    summaryRows.length * 14 + 45;

  if (y - summaryHeight < FOOTER_LIMIT) {
    pageNumber += 1;

    page = createPage(
      pdf,
      regular,
      bold,
      "Project Quotation",
      pageNumber,
      logo
    );

    y = PAGE_HEIGHT - 125;
  }

  y -= 8;

  y = drawSectionHeading(
    page,
    "Quotation summary",
    y,
    bold
  );

  for (const [label, amount, strong] of summaryRows) {
    y = drawTotalsRow(
      page,
      label,
      amount,
      y,
      regular,
      bold,
      { strong }
    );
  }

  y = drawFinalTotal(
    page,
    grandTotal,
    y - 2,
    bold
  );

  if (y < 175) {
    pageNumber += 1;

    page = createPage(
      pdf,
      regular,
      bold,
      "Project Quotation",
      pageNumber,
      logo
    );

    y = PAGE_HEIGHT - 125;
  }

  y -= 2;

  y = drawPaymentTerms(
    page,
    y,
    regular,
    bold
  );

  if (y < 90) {
    pageNumber += 1;

    page = createPage(
      pdf,
      regular,
      bold,
      "Project Quotation",
      pageNumber,
      logo
    );

    y = PAGE_HEIGHT - 125;
  }

  y = drawSectionHeading(
    page,
    "Project notes and schedule",
    y,
    bold
  );

  const noteText =
    data.notes ||
    "All dimensions and material specifications are subject to final site verification.";

  const noteLines = wrapText(
    noteText,
    regular,
    7.2,
    CONTENT_WIDTH - 8
  ).slice(0, 9);

  noteLines.forEach((line, index) =>
    drawText(
      page,
      line,
      MARGIN + 4,
      y - index * 10,
      regular,
      7.2
    )
  );

  y -= noteLines.length * 10 + 13;

  drawText(
    page,
    `PROJECT COMMENCEMENT: ${data.commencement || "To be agreed"}`,
    MARGIN,
    y,
    regular,
    7.2
  );

  y -= 13;

  drawText(
    page,
    `PROJECT DURATION: ${data.duration || "To be confirmed"}`,
    MARGIN,
    y,
    regular,
    7.2
  );

  y -= 29;

  if (y < 75) {
    pageNumber += 1;

    page = createPage(
      pdf,
      regular,
      bold,
      "Project Quotation",
      pageNumber,
      logo
    );

    y = PAGE_HEIGHT - 125;
  }

  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: MARGIN + 220, y },
    thickness: 0.7,
    color: DARK,
  });

  page.drawLine({
    start: {
      x: PAGE_WIDTH - MARGIN - 220,
      y,
    },
    end: {
      x: PAGE_WIDTH - MARGIN,
      y,
    },
    thickness: 0.7,
    color: DARK,
  });

  drawText(
    page,
    "CLIENT ACCEPTANCE",
    MARGIN,
    y - 12,
    bold,
    6.8,
    RED
  );

  drawText(
    page,
    "KBX SPATIAL ATELIER",
    PAGE_WIDTH - MARGIN - 220,
    y - 12,
    bold,
    6.8,
    RED
  );

  drawText(
    page,
    "Name / Signature / Date",
    MARGIN,
    y - 24,
    regular,
    6.5,
    MUTED
  );

  drawText(
    page,
    "Authorised representative",
    PAGE_WIDTH - MARGIN - 220,
    y - 24,
    regular,
    6.5,
    MUTED
  );

  const bytes = await pdf.save();

  downloadPdf(
    bytes,
    `KBX-${safeFilename(data.clientName)}-${data.quotationNumber}-Quotation.pdf`
  );
}
