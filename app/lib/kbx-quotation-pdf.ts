import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
  type PDFImage,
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
  internalLines?: KBXQuotationLine[];
  cutList?: Array<{
    component: string;
    material: string;
    thickness?: string;
    dimensions: string;
    quantity: number;
    colour?: string;
  }>;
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
  internalLines?: KBXQuotationLine[];
  spaces?: KBXQuotationSpace[];
  mainProjectCost?: number;
  internalSubtotal?: number;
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

const GROUPS: Array<{ key: string; label: string }> = [
  { key: "production", label: "PRODUCTION PACKAGE" },
  { key: "materials", label: "MATERIALS AND BOARDS" },
  { key: "hardware", label: "HARDWARE AND FITTINGS" },
  { key: "accessory", label: "ACCESSORIES" },
  { key: "processing", label: "FABRICATION AND PROCESSING" },
  { key: "worktop", label: "WORKTOPS" },
  { key: "glass", label: "GLASS" },
  { key: "glass-profile", label: "GLASS PROFILES" },
];

const money = (value: number) =>
  `GHS ${Number(value || 0).toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const amountOf = (line: KBXQuotationLine) =>
  Number(line.quantity || 0) * Number(line.unitPrice || 0);

const safeText = (value: unknown) =>
  String(value ?? "")
    .replace(/₵/g, "GHS ")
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

          if (font.widthOfTextAtSize(next, fontSize) > maxWidth && part) {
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
  page.drawText(safeText(value), { x, y, size, font, color });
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

async function embedBrandLogo(
  pdf: PDFDocument
): Promise<PDFImage | undefined> {
  try {
    const controller = new AbortController();
    const fetchTimeout = window.setTimeout(
      () => controller.abort(),
      2500
    );

    let response: Response;

    try {
      response = await fetch("/kbx-logo.svg", {
        cache: "force-cache",
        signal: controller.signal,
      });
    } finally {
      window.clearTimeout(fetchTimeout);
    }

    if (!response.ok) return undefined;

    const svgText = await response.text();
    const svgBlob = new Blob([svgText], {
      type: "image/svg+xml;charset=utf-8",
    });

    const objectUrl = URL.createObjectURL(svgBlob);

    try {
      const imageElement = new Image();
      imageElement.decoding = "async";

      const imageLoaded = new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(
          () => reject(new Error("KBX logo decode timed out.")),
          2500
        );

        imageElement.onload = () => {
          window.clearTimeout(timeout);
          resolve();
        };

        imageElement.onerror = () => {
          window.clearTimeout(timeout);
          reject(new Error("Unable to decode KBX logo."));
        };
      });

      imageElement.src = objectUrl;
      await imageLoaded;

      const canvas = document.createElement("canvas");
      const scale = 3;

      canvas.width = Math.max(
        1,
        imageElement.naturalWidth || 600
      ) * scale;

      canvas.height = Math.max(
        1,
        imageElement.naturalHeight || 240
      ) * scale;

      const context = canvas.getContext("2d");

      if (!context) return undefined;

      context.drawImage(
        imageElement,
        0,
        0,
        canvas.width,
        canvas.height
      );

      const pngData = canvas.toDataURL("image/png");

      return await pdf.embedPng(pngData);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch (error) {
    console.warn(
      "KBX logo could not be embedded in the quotation PDF:",
      error
    );

    return undefined;
  }
}

function drawBrandHeader(
  page: PDFPage,
  bold: PDFFont,
  regular: PDFFont,
  title: string,
  logo?: PDFImage
) {
  if (logo) {
    const maxWidth = 112;
    const maxHeight = 42;

    const scale = Math.min(
      maxWidth / logo.width,
      maxHeight / logo.height
    );

    const width = logo.width * scale;
    const height = logo.height * scale;

    page.drawImage(logo, {
      x: (PAGE_WIDTH - width) / 2,
      y: PAGE_HEIGHT - 76,
      width,
      height,
    });
  } else {
    const center = PAGE_WIDTH / 2;

    drawText(page, "KBX", center - 25, PAGE_HEIGHT - 44, bold, 21, DARK);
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
  logo?: PDFImage
) {
  const page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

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
  drawText(page, label.toUpperCase(), MARGIN, y, bold, 8.5, RED);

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

  drawText(page, label.toUpperCase(), x + 7, y - 5, bold, 6, MUTED);
  drawText(page, value || "N/A", x + 7, y - 18, regular, 7.5, DARK);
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

function sumLines(lines: KBXQuotationLine[]) {
  return lines.reduce((total, line) => total + amountOf(line), 0);
}

function groupTotal(lines: KBXQuotationLine[], group: string) {
  return sumLines(lines.filter(line => line.group === group));
}

function orderedGroups(lines: KBXQuotationLine[]) {
  const excluded = new Set([
    "labour",
    "transport",
    "service",
    "markup",
    "discount",
  ]);

  const groups = new Map(
    GROUPS.map(group => [group.key, group])
  );

  for (const line of lines) {
    const key = line.group?.trim();

    if (!key || excluded.has(key.toLowerCase()) || groups.has(key)) {
      continue;
    }

    groups.set(key, {
      key,
      label: key.replace(/[-_]/g, " ").toUpperCase(),
    });
  }

  return Array.from(groups.values());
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
  options: { customer?: boolean; pageBreak?: () => void } = {}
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

  descriptionLines.forEach((text, index) => {
    drawText(
      page,
      text,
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
    end: { x: PAGE_WIDTH - MARGIN, y: y - rowHeight },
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
  options: { strong?: boolean; negative?: boolean } = {}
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
    `${options.negative ? "-" : ""}${money(Math.abs(amount))}`,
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
  y = drawSectionHeading(page, "Payment terms", y, bold);

  const gap = 10;
  const width = (CONTENT_WIDTH - gap) / 2;
  const height = 48;

  [MARGIN, MARGIN + width + gap].forEach(x => {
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

/* ============================================================
   INTERNAL COSTING PDF
   ============================================================ */

export async function generateInternalCostingPdf(
  data: KBXQuotationData
): Promise<{ bytes: Uint8Array; filename: string }> {
  const pdf = await PDFDocument.create();

  pdf.setTitle(`KBX Internal Costing - ${data.quotationNumber}`);
  pdf.setAuthor("KBX Spatial Atelier");
  pdf.setSubject("Confidential internal project costing");

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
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

  y = drawClientDetails(page, data, y, regular, bold);

  const columns = [
    { x: MARGIN, width: 24, label: "NO." },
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
        line => line.group === group.key
      );

      if (!grouped.length) continue;

      ensureRoom(38);

      y = drawGroupHeading(page, group.label, y, bold);

      for (const line of grouped) {
        const wrapped = wrapText(
          [line.description, line.dimensions]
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

  if (data.spaces?.length) {
    for (const space of data.spaces) {
      ensureRoom(58);

      y = drawGroupHeading(
        page,
        `${space.name} - ${space.projectType}`,
        y,
        bold
      );

      const spaceInternalLines =
        space.internalLines ?? space.lines;

      drawInternalLines(spaceInternalLines);

      if (
        ["Wardrobe", "TV Unit", "Bed", "Door"].includes(
          space.projectType
        ) &&
        !space.cutList?.length
      ) {
        ensureRoom(48);

        y = drawWrappedNote(
          page,
          `${space.name} board schedule not generated`,
          "No automatic panel list or board-sheet purchase line was supplied. Check the required carcass, door/front, back-panel or bed-frame board selections in the estimator.",
          y,
          regular,
          bold
        );
      }

      const totalForGroups = (groups: string[]) =>
        spaceInternalLines
          .filter(line => groups.includes(line.group))
          .reduce(
            (sum, line) =>
              sum +
              Number(line.quantity || 0) *
                Number(line.unitPrice || 0),
            0
          );

      const spaceMaterials = totalForGroups([
        "materials",
        "worktop",
        "glass",
        "glass-profile",
      ]);

      const spaceFabrication = totalForGroups([
        "hardware",
        "processing",
      ]);

      const spaceAccessories = totalForGroups(["accessory"]);

      ensureRoom(88);

      y -= 3;

      y = drawTotalsRow(
        page,
        `${space.name} - materials and boards`,
        spaceMaterials,
        y,
        regular,
        bold
      );

      y = drawTotalsRow(
        page,
        `${space.name} - fabrication and hardware`,
        spaceFabrication,
        y,
        regular,
        bold
      );

      if (spaceAccessories > 0) {
        y = drawTotalsRow(
          page,
          `${space.name} - individual accessories`,
          spaceAccessories,
          y,
          regular,
          bold
        );
      }

      y = drawTotalsRow(
        page,
        `${space.name} - space cost before commercial adjustments`,
        spaceMaterials + spaceFabrication + spaceAccessories,
        y,
        regular,
        bold,
        { strong: true }
      );

      // Panel cutting schedule intentionally omitted from the internal PDF.
      // The estimator website cut list and sheet nesting remain unchanged.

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
        line =>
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

  const internalLines = data.internalLines ?? data.lines;

  const commercialGroups = [
    "labour",
    "transport",
    "service",
    "markup",
    "discount",
  ];

  const commercialLines = internalLines.filter(
    line => commercialGroups.includes(line.group)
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
    ? data.spaces.flatMap(
        space => space.internalLines ?? space.lines
      )
    : data.lines.filter(
        line => !commercialGroups.includes(line.group)
      );

  const itemSubtotal = sumLines(
    detailedCostLines.filter(
      line => line.group !== "accessory"
    )
  );

  const accessoryTotal =
    data.accessoryTotal ??
    groupTotal(internalLines, "accessory");

  const labourTotal =
    data.labourTotal ??
    groupTotal(internalLines, "labour");

  const transportTotal =
    data.transportTotal ??
    groupTotal(internalLines, "transport");

  const serviceTotal =
    data.serviceTotal ??
    groupTotal(internalLines, "service");

  const markup =
    data.markup ??
    groupTotal(internalLines, "markup");

  const discount =
    data.discount ??
    Math.abs(groupTotal(internalLines, "discount"));

  const subtotal =
    data.internalSubtotal ??
    (
      itemSubtotal +
      markup +
      labourTotal +
      transportTotal +
      serviceTotal
    );

  const grandTotal = Number(
    data.grandTotal ?? (subtotal - discount + accessoryTotal)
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

  if (markup) {
    y = drawTotalsRow(
      page,
      "Markup on project work",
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
    "Project subtotal before discount",
    subtotal,
    y,
    regular,
    bold,
    { strong: true }
  );

  if (discount) {
    y = drawTotalsRow(
      page,
      "Discount on project work",
      discount,
      y,
      regular,
      bold,
      { negative: true }
    );
  }

  if (accessoryTotal) {
    y = drawTotalsRow(
      page,
      "Fixed-price accessories (after discount)",
      accessoryTotal,
      y,
      regular,
      bold
    );
  }

  y = drawFinalTotal(page, grandTotal, y, bold);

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

  return {
    bytes,
    filename: `KBX-${safeFilename(data.clientName)}-${data.quotationNumber}-Internal-Costing.pdf`,
  };
}

/* ============================================================
   CUSTOMER QUOTATION PDF
   ============================================================ */

export async function generateCustomerQuotationPdf(
  data: KBXQuotationData
): Promise<{ bytes: Uint8Array; filename: string }> {
  const pdf = await PDFDocument.create();

  pdf.setTitle(`KBX Quotation - ${data.quotationNumber}`);
  pdf.setAuthor("KBX Spatial Atelier");
  pdf.setSubject("Customer project quotation");

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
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

  // Client and project information.
  const infoGap = 8;
  const infoWidth = (CONTENT_WIDTH - infoGap * 2) / 3;

  const infoCards = [
    ["PREPARED FOR", data.clientName || "Client"],
    ["QUOTATION NO.", data.quotationNumber],
    ["DATE", data.issueDate],
    ["PROJECT", data.projectName || data.projectType],
    ["LOCATION", data.projectLocation || "To be confirmed"],
    ["CONTACT", data.clientPhone || data.clientEmail || "-"],
  ];

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const [label, value] = infoCards[row * 3 + col];

      const x = MARGIN + col * (infoWidth + infoGap);

      page.drawRectangle({
        x,
        y: y - 34,
        width: infoWidth,
        height: 34,
        color: LIGHT,
        borderColor: BORDER,
        borderWidth: 0.45,
      });

      drawText(
        page,
        label,
        x + 7,
        y - 11,
        bold,
        5.8,
        MUTED
      );

      const clipped = wrapText(
        value,
        regular,
        7.2,
        infoWidth - 14
      ).slice(0, 1)[0];

      drawText(
        page,
        clipped,
        x + 7,
        y - 25,
        regular,
        7.2,
        DARK
      );
    }

    y -= 41;
  }

  y -= 5;

  // Customer-facing project and fixed-price items.
  const quotationLines = data.lines.filter(
    line => !["markup", "discount"].includes(line.group)
  );

  const fixedGroups = new Set([
    "accessory",
    "glass",
    "glass-profile",
    "worktop",
  ]);

  const commercialGroups = new Set([
    "labour",
    "transport",
    "service",
    "markup",
    "discount",
  ]);

  const spaces = data.spaces || [];

  const fixedLines: KBXQuotationLine[] = [];
  const projectBases = new Map<string, number>();
  const projectSpaces = new Map<string, KBXQuotationSpace[]>();

  for (const space of spaces) {
    const existingSpaces =
      projectSpaces.get(space.projectType) || [];

    existingSpaces.push(space);
    projectSpaces.set(space.projectType, existingSpaces);

    const lines = space.lines || [];

    for (const line of lines) {
      if (fixedGroups.has(line.group)) {
        fixedLines.push(line);
      }
    }

    const base = lines
      .filter(
        line =>
          !fixedGroups.has(line.group) &&
          !commercialGroups.has(line.group)
      )
      .reduce(
        (sum, line) => sum + amountOf(line),
        0
      );

    projectBases.set(
      space.projectType,
      (projectBases.get(space.projectType) || 0) + base
    );
  }

  // Fallback for fixed-price items stored globally.
  if (!fixedLines.length) {
    fixedLines.push(
      ...quotationLines.filter(
        line => fixedGroups.has(line.group)
      )
    );
  }

  // Fallback for quotations without separate space records.
  if (!projectBases.size) {
    const fallback = quotationLines
      .filter(
        line =>
          !fixedGroups.has(line.group) &&
          !commercialGroups.has(line.group)
      )
      .reduce(
        (sum, line) => sum + amountOf(line),
        0
      );

    if (fallback > 0) {
      projectBases.set(
        data.projectType || "Project",
        fallback
      );
    }
  }

  const baseProjectWork = Array.from(
    projectBases.values()
  ).reduce(
    (sum, value) => sum + value,
    0
  );

  const globalCommercial = [
    "labour",
    "transport",
    "service",
  ].reduce(
    (sum, group) =>
      sum + groupTotal(quotationLines, group),
    0
  );

  const projectMarkup = Math.max(
    0,
    Number(
      data.markup ??
        groupTotal(
          data.internalLines ?? data.lines,
          "markup"
        )
    )
  );

  const projectDiscount = Math.max(
    0,
    Number(
      data.discount ??
        Math.abs(
          groupTotal(
            data.internalLines ?? data.lines,
            "discount"
          )
        )
    )
  );

  const fixedTotal =
    fixedLines.reduce(
      (sum, line) => sum + amountOf(line),
      0
    ) || Number(data.accessoryTotal || 0);

  const combinedProjectWork =
    baseProjectWork +
    globalCommercial +
    projectMarkup;

  const subtotalAfterDiscount = Math.max(
    0,
    combinedProjectWork - projectDiscount
  );

  const grandTotal =
    subtotalAfterDiscount + fixedTotal;

  y = drawSectionHeading(
    page,
    "Quotation",
    y,
    bold
  );

  const colX = [
    MARGIN,
    MARGIN + 292,
    MARGIN + 352,
    MARGIN + 421,
  ];

  const colRight = [
    MARGIN + 292,
    MARGIN + 352,
    MARGIN + 421,
    PAGE_WIDTH - MARGIN,
  ];

  const drawGridHeader = () => {
    page.drawRectangle({
      x: MARGIN,
      y: y - 21,
      width: CONTENT_WIDTH,
      height: 21,
      color: DARK,
    });

    drawText(
      page,
      "DESCRIPTION",
      colX[0] + 9,
      y - 13.5,
      bold,
      6.5,
      WHITE
    );

    drawRight(
      page,
      "QTY",
      colRight[1] - 8,
      y - 13.5,
      bold,
      6.5,
      WHITE
    );

    drawRight(
      page,
      "UNIT PRICE",
      colRight[2] - 8,
      y - 13.5,
      bold,
      6.5,
      WHITE
    );

    drawRight(
      page,
      "TOTAL",
      colRight[3] - 8,
      y - 13.5,
      bold,
      6.5,
      WHITE
    );

    y -= 21;
  };

  drawGridHeader();

  let rowIndex = 0;

  const drawCompactRow = (
    description: string,
    quantity: number,
    unitPrice: number,
    total: number,
    strong = false,
    projectType?: string
  ) => {
    const lines = wrapText(
      description,
      regular,
      7.2,
      270
    ).slice(0, 1);

    const height = 27;

    if (y - height < FOOTER_LIMIT + 35) {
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
      drawGridHeader();
    }

    if (rowIndex % 2 === 0) {
      page.drawRectangle({
        x: MARGIN,
        y: y - height,
        width: CONTENT_WIDTH,
        height,
        color: LIGHT,
      });
    }

    if (projectType) {
      const prefix = `[${projectType.toUpperCase()}]`;

      drawText(
        page,
        prefix,
        colX[0] + 9,
        y - 13,
        bold,
        7.2,
        RED
      );

      const prefixWidth =
        bold.widthOfTextAtSize(
          safeText(prefix),
          7.2
        ) + 5;

      drawText(
        page,
        "Materials, hardware, production, installation and delivery",
        colX[0] + 9 + prefixWidth,
        y - 13,
        bold,
        7.0,
        DARK
      );
    } else {
      lines.forEach(line => {
        drawText(
          page,
          line,
          colX[0] + 9,
          y - 13,
          strong ? bold : regular,
          7.2,
          strong ? DARK : TEXT
        );
      });
    }

    drawRight(
      page,
      String(quantity),
      colRight[1] - 8,
      y - 13,
      regular,
      7.2
    );

    drawRight(
      page,
      money(unitPrice),
      colRight[2] - 8,
      y - 13,
      regular,
      7.0
    );

    drawRight(
      page,
      money(total),
      colRight[3] - 8,
      y - 13,
      strong ? bold : regular,
      7.0
    );

    page.drawLine({
      start: { x: MARGIN, y: y - height },
      end: { x: PAGE_WIDTH - MARGIN, y: y - height },
      thickness: 0.35,
      color: BORDER,
    });

    y -= height;
    rowIndex++;
  };

  // One combined project-work row per project type.
  for (const type of Array.from(projectBases.keys())) {
    const base = projectBases.get(type) || 0;

    const share =
      baseProjectWork > 0
        ? base / baseProjectWork
        : 1 / Math.max(1, projectBases.size);

    const amount =
      base + (globalCommercial + projectMarkup) * share;

    drawCompactRow(
      "",
      1,
      amount,
      amount,
      true,
      type
    );

    // Show fixed-price items directly below their project type.
    const matchingSpaces =
      projectSpaces.get(type) || [];

    const projectFixedLines = matchingSpaces.flatMap(
      space =>
        (space.lines || []).filter(
          line => fixedGroups.has(line.group)
        )
    );

    for (const line of projectFixedLines) {
      drawCompactRow(
        line.description,
        line.quantity,
        line.unitPrice,
        amountOf(line)
      );
    }
  }

  // Show global fixed-price items once when they are not assigned to spaces.
  const spacesContainFixedLines = spaces.some(
    space =>
      (space.lines || []).some(
        line => fixedGroups.has(line.group)
      )
  );

  if (!spacesContainFixedLines) {
    const globalFixedLines =
      spaces.length === 0
        ? fixedLines
        : fixedLines.filter(
            line =>
              !spaces.some(space =>
                (space.lines || []).some(
                  spaceLine => spaceLine.id === line.id
                )
              )
          );

    for (const line of globalFixedLines) {
      drawCompactRow(
        line.description,
        line.quantity,
        line.unitPrice,
        amountOf(line)
      );
    }
  }

  // Customer-facing totals.
  const summaryRows: Array<[string, number, boolean]> = [
    ["PROJECT WORK", combinedProjectWork, false],
    ["DISCOUNT", projectDiscount, false],
    ["SUBTOTAL", subtotalAfterDiscount, false],
    ["FIXED ITEMS", fixedTotal, false],
  ];

  const summaryHeight = 4 * 27 + 12;

  if (y - summaryHeight - 44 < FOOTER_LIMIT) {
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

  y -= 18;

  const summaryX = MARGIN + 220;
  const summaryW = CONTENT_WIDTH - 220;

  summaryRows.forEach(([label, amount], index) => {
    const rowY = y - index * 25;

    page.drawRectangle({
      x: summaryX,
      y: rowY - 18,
      width: summaryW,
      height: 23,
      color: index % 2 === 0 ? LIGHT : WHITE,
      borderColor: BORDER,
      borderWidth: 0.35,
    });

    drawText(
      page,
      label,
      summaryX + 8,
      rowY - 9,
      bold,
      6.5,
      MUTED
    );

    drawRight(
      page,
      money(amount),
      summaryX + summaryW - 8,
      rowY - 9,
      regular,
      7.2,
      DARK
    );
  });

  const totalY =
    y - summaryRows.length * 25 - 5;

  page.drawRectangle({
    x: summaryX,
    y: totalY - 27,
    width: summaryW,
    height: 30,
    color: RED,
  });

  drawText(
    page,
    "GRAND TOTAL",
    summaryX + 8,
    totalY - 16,
    bold,
    7.5,
    WHITE
  );

  drawRight(
    page,
    money(grandTotal),
    summaryX + summaryW - 8,
    totalY - 16,
    bold,
    9,
    WHITE
  );

  y = totalY - 43;

  // Payment terms and acceptance.
  if (y < 105) {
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

  const terms =
    "Payment: 70% deposit to commence | 30% balance during installation.";

  drawText(
    page,
    terms,
    MARGIN,
    y,
    regular,
    7,
    MUTED
  );

  y -= 28;

  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: MARGIN + 205, y },
    thickness: 0.7,
    color: BORDER,
  });

  page.drawLine({
    start: {
      x: PAGE_WIDTH - MARGIN - 205,
      y,
    },
    end: {
      x: PAGE_WIDTH - MARGIN,
      y,
    },
    thickness: 0.7,
    color: BORDER,
  });

  drawText(
    page,
    "CLIENT ACCEPTANCE",
    MARGIN,
    y - 12,
    bold,
    6.5,
    RED
  );

  drawText(
    page,
    "KBX SPATIAL ATELIER",
    PAGE_WIDTH - MARGIN - 205,
    y - 12,
    bold,
    6.5,
    RED
  );

  drawText(
    page,
    "Name / Signature / Date",
    MARGIN,
    y - 24,
    regular,
    6.2,
    MUTED
  );

  drawText(
    page,
    "Authorised representative",
    PAGE_WIDTH - MARGIN - 205,
    y - 24,
    regular,
    6.2,
    MUTED
  );

  const bytes = await pdf.save();

  return {
    bytes,
    filename: `KBX-${safeFilename(data.clientName)}-${data.quotationNumber}-Quotation.pdf`,
  };
}