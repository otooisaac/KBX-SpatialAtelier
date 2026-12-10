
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
  notes?: string;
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

  spaces?: KBXQuotationSpace[];
  lines: KBXQuotationLine[];

  mainProjectCost: number;
  markup: number;
  discount: number;
  accessoryTotal: number;
  subtotal?: number;
  grandTotal: number;
  labourTotal: number;
  transportTotal: number;
  serviceTotal?: number;

  notes: string;
  commencement: string;
  duration: string;
};

const RED = rgb(0.57, 0.04, 0.04);
const DARK = rgb(0.10, 0.13, 0.19);
const TEXT = rgb(0.17, 0.20, 0.25);
const MUTED = rgb(0.40, 0.44, 0.50);
const LIGHT = rgb(0.96, 0.97, 0.98);
const BORDER = rgb(0.82, 0.86, 0.90);
const WHITE = rgb(1, 1, 1);

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 43;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BOTTOM_LIMIT = 65;

/**
 * Loads the KBX SVG logo from the public folder,
 * converts it to PNG in the browser, and embeds it in the PDF.
 *
 * Public asset:
 * /kbx-logo.svg
 */
async function loadKBXLogo(
  pdf: PDFDocument
): Promise<PDFImage | null> {
  let objectUrl: string | null = null;

  try {
    const response = await fetch("/kbx-logo.svg", {
      cache: "force-cache",
    });

    if (!response.ok) {
      throw new Error(
        `Logo request failed: ${response.status}`
      );
    }

    const svgText = await response.text();

    const svgBlob = new Blob(
      [svgText],
      { type: "image/svg+xml;charset=utf-8" }
    );

    objectUrl = URL.createObjectURL(svgBlob);

    const image = new Image();

    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();

      image.onerror = () =>
        reject(new Error("Could not decode KBX SVG logo."));

      image.src = objectUrl!;
    });

    const width = image.naturalWidth || 1200;
    const height = image.naturalHeight || 600;

    const scale = Math.min(
      3,
      1800 / Math.max(width, height)
    );

    const canvas = document.createElement("canvas");

    canvas.width = Math.max(
      1,
      Math.round(width * scale)
    );

    canvas.height = Math.max(
      1,
      Math.round(height * scale)
    );

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Could not create logo canvas.");
    }

    context.clearRect(
      0,
      0,
      canvas.width,
      canvas.height
    );

    context.drawImage(
      image,
      0,
      0,
      canvas.width,
      canvas.height
    );

    const pngDataUrl = canvas.toDataURL("image/png");

    const base64 = pngDataUrl.split(",")[1];

    if (!base64) {
      throw new Error("Could not convert KBX logo to PNG.");
    }

    const binary = atob(base64);
    const pngBytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i += 1) {
      pngBytes[i] = binary.charCodeAt(i);
    }

    return await pdf.embedPng(pngBytes);
  } catch (error) {
    console.error(
      "KBX logo could not be embedded in PDF:",
      error
    );

    return null;
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

const num = (value: unknown) => {
  const result = Number(value);
  return Number.isFinite(result) ? result : 0;
};

const money = (value: number) =>
  `GH₵ ${num(value).toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const safeText = (value: unknown) =>
  String(value ?? "").replace(/[^\x20-\x7E]/g, (character) => {
    const replacements: Record<string, string> = {
      "₵": "GHS",
      "–": "-",
      "—": "-",
      "×": "x",
      "•": "|",
      "’": "'",
      "“": '"',
      "”": '"',
    };

    return replacements[character] ?? "";
  });

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
) {
  const words = safeText(text).split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;

    if (font.widthOfTextAtSize(test, fontSize) <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }

  if (current) lines.push(current);

  return lines.length ? lines : [""];
}

function drawText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  font: PDFFont,
  size = 9,
  color = TEXT
) {
  page.drawText(safeText(text), {
    x,
    y,
    size,
    font,
    color,
  });
}

function drawRight(
  page: PDFPage,
  text: string,
  rightX: number,
  y: number,
  font: PDFFont,
  size = 9,
  color = TEXT
) {
  const clean = safeText(text);
  const width = font.widthOfTextAtSize(clean, size);

  drawText(
    page,
    clean,
    rightX - width,
    y,
    font,
    size,
    color
  );
}

function drawSectionHeading(
  page: PDFPage,
  heading: string,
  y: number,
  bold: PDFFont
) {
  drawText(
    page,
    heading.toUpperCase(),
    MARGIN,
    y,
    bold,
    9,
    RED
  );

  page.drawLine({
    start: { x: MARGIN, y: y - 5 },
    end: { x: PAGE_WIDTH - MARGIN, y: y - 5 },
    thickness: 0.7,
    color: BORDER,
  });

  return y - 20;
}

/**
 * Brand header with the actual KBX SVG logo.
 * If the logo cannot load, a text-based KBX header is used.
 */
function drawBrandHeader(
  page: PDFPage,
  bold: PDFFont,
  regular: PDFFont,
  subtitle: string,
  logo: PDFImage | null
) {
  if (logo) {
    const maxWidth = 165;
    const maxHeight = 67;

    const scale = Math.min(
      maxWidth / logo.width,
      maxHeight / logo.height
    );

    const logoWidth = logo.width * scale;
    const logoHeight = logo.height * scale;

    page.drawImage(logo, {
      x: (PAGE_WIDTH - logoWidth) / 2,
      y: PAGE_HEIGHT - 24 - logoHeight,
      width: logoWidth,
      height: logoHeight,
    });
  } else {
    drawText(
      page,
      "KBX",
      PAGE_WIDTH / 2 - 28,
      PAGE_HEIGHT - 49,
      bold,
      22,
      DARK
    );

    drawText(
      page,
      "SPATIAL ATELIER",
      PAGE_WIDTH / 2 - 39,
      PAGE_HEIGHT - 62,
      regular,
      7,
      RED
    );
  }

  drawText(
    page,
    subtitle.toUpperCase(),
    MARGIN,
    PAGE_HEIGHT - 105,
    bold,
    17,
    DARK
  );

  page.drawLine({
    start: { x: MARGIN, y: PAGE_HEIGHT - 115 },
    end: { x: PAGE_WIDTH - MARGIN, y: PAGE_HEIGHT - 115 },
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
    7,
    MUTED
  );

  drawRight(
    page,
    "+233 558 167 009 | +233 209 468 411",
    PAGE_WIDTH - MARGIN,
    21,
    regular,
    7,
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

function addPage(
  document: PDFDocument,
  regular: PDFFont,
  bold: PDFFont,
  subtitle: string,
  pageNumber: number,
  logo: PDFImage | null
) {
  const page = document.addPage([
    PAGE_WIDTH,
    PAGE_HEIGHT,
  ]);

  drawBrandHeader(
    page,
    bold,
    regular,
    subtitle,
    logo
  );

  drawFooter(page, regular, pageNumber);

  return page;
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
    6.5,
    MUTED
  );

  drawText(
    page,
    value || "N/A",
    x + 7,
    y - 18,
    regular,
    8,
    DARK
  );
}

function drawTableHeader(
  page: PDFPage,
  y: number,
  bold: PDFFont,
  columns: {
    x: number;
    width: number;
    label: string;
    align?: "left" | "right";
  }[]
) {
  page.drawRectangle({
    x: MARGIN,
    y: y - 20,
    width: CONTENT_WIDTH,
    height: 21,
    color: DARK,
  });

  for (const column of columns) {
    if (column.align === "right") {
      drawRight(
        page,
        column.label,
        column.x + column.width - 7,
        y - 13,
        bold,
        7,
        WHITE
      );
    } else {
      drawText(
        page,
        column.label,
        column.x + 7,
        y - 13,
        bold,
        7,
        WHITE
      );
    }
  }

  return y - 20;
}

function downloadPdf(
  bytes: Uint8Array,
  filename: string
) {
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

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFilename(value: string) {
  return value
    .trim()
    .replace(/[^a-z0-9-_ ]/gi, "")
    .replace(/\s+/g, "-")
    .slice(0, 60) || "quotation";
}

function getSpaces(
  data: KBXQuotationData
): KBXQuotationSpace[] {
  if (data.spaces?.length) return data.spaces;

  return [{
    id: "default-space",
    name: data.projectName || data.projectType,
    projectType: data.projectType,
    lines: data.lines,
    mainProjectCost: data.mainProjectCost,
    markup: data.markup,
    discount: data.discount,
    accessoryTotal: data.accessoryTotal,
    labourTotal: data.labourTotal,
    transportTotal: data.transportTotal,
    serviceTotal: data.serviceTotal ?? 0,
    subtotal: data.subtotal ?? 0,
    grandTotal: data.grandTotal,
    notes: data.notes,
  }];
}

function getContractLines(data: KBXQuotationData) {
  return getSpaces(data).flatMap(
    (space) => space.lines
  );
}

function getCustomerLines(data: KBXQuotationData) {
  return getContractLines(data).filter((line) => {
    const group = line.group.toLowerCase();

    return ![
      "labour",
      "transport",
      "internal",
      "service",
      "description",
    ].includes(group);
  });
}

function getCustomerSubtotal(data: KBXQuotationData) {
  return getCustomerLines(data).reduce(
    (sum, line) =>
      sum + num(line.quantity) * num(line.unitPrice),
    0
  );
}

function drawCostLine(
  page: PDFPage,
  line: KBXQuotationLine,
  y: number,
  regular: PDFFont,
  bold: PDFFont,
  rowNumber: number,
  customer = false
) {
  const descriptionLines = wrapText(
    line.description,
    regular,
    7.5,
    customer ? 275 : 230
  );

  const rowHeight = Math.max(
    22,
    descriptionLines.length * 10 + 8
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
    MARGIN + 6,
    y - 14,
    regular,
    7.5
  );

  descriptionLines.forEach((lineText, index) => {
    drawText(
      page,
      lineText,
      MARGIN + (customer ? 34 : 37),
      y - 14 - index * 10,
      regular,
      7.5
    );
  });

  if (customer) {
    drawRight(
      page,
      String(line.quantity),
      MARGIN + 362,
      y - 14,
      regular,
      7.5
    );

    drawRight(
      page,
      money(line.unitPrice),
      MARGIN + 445,
      y - 14,
      regular,
      7
    );

    drawRight(
      page,
      money(line.quantity * line.unitPrice),
      PAGE_WIDTH - MARGIN - 5,
      y - 14,
      bold,
      7
    );
  } else {
    drawRight(
      page,
      String(line.quantity),
      MARGIN + 325,
      y - 14,
      regular,
      7.5
    );

    drawText(
      page,
      line.unit,
      MARGIN + 337,
      y - 14,
      regular,
      7
    );

    drawRight(
      page,
      money(line.unitPrice),
      MARGIN + 460,
      y - 14,
      regular,
      7
    );

    drawRight(
      page,
      money(line.quantity * line.unitPrice),
      MARGIN + CONTENT_WIDTH - 5,
      y - 14,
      bold,
      7
    );
  }

  page.drawLine({
    start: { x: MARGIN, y: y - rowHeight },
    end: { x: PAGE_WIDTH - MARGIN, y: y - rowHeight },
    thickness: 0.35,
    color: BORDER,
  });

  return y - rowHeight;
}

/* ============================================================
   INTERNAL COSTING PDF
============================================================ */

export async function generateInternalCostingPdf(
  data: KBXQuotationData
) {
  const document = await PDFDocument.create();

  document.setTitle(
    `KBX Internal Costing - ${data.quotationNumber}`
  );

  document.setAuthor("KBX Spatial Atelier");
  document.setSubject("Internal project costing");

  const regular = await document.embedFont(
    StandardFonts.Helvetica
  );

  const bold = await document.embedFont(
    StandardFonts.HelveticaBold
  );

  // Load the KBX SVG logo once for the entire document.
  const logo = await loadKBXLogo(document);

  let pageNumber = 1;

  let page = addPage(
    document,
    regular,
    bold,
    "Internal Project Costing",
    pageNumber,
    logo
  );

  let y = PAGE_HEIGHT - 139;

  const addNewPage = () => {
    pageNumber += 1;

    page = addPage(
      document,
      regular,
      bold,
      "Internal Project Costing",
      pageNumber,
      logo
    );

    y = PAGE_HEIGHT - 140;
  };

  drawInfoBox(
    page,
    "Quotation reference",
    data.quotationNumber,
    MARGIN,
    y,
    160,
    regular,
    bold
  );

  drawInfoBox(
    page,
    "Issue date",
    data.issueDate,
    MARGIN + 170,
    y,
    110,
    regular,
    bold
  );

  drawInfoBox(
    page,
    "Spaces",
    String(getSpaces(data).length),
    MARGIN + 290,
    y,
    CONTENT_WIDTH - 290,
    regular,
    bold
  );

  y -= 48;

  y = drawSectionHeading(
    page,
    "Client and project information",
    y,
    bold
  );

  drawText(
    page,
    `Client: ${data.clientName}`,
    MARGIN,
    y,
    regular,
    9
  );

  drawText(
    page,
    `Phone: ${data.clientPhone || "N/A"}`,
    MARGIN + 260,
    y,
    regular,
    9
  );

  y -= 15;

  drawText(
    page,
    `Project: ${data.projectName || data.projectType}`,
    MARGIN,
    y,
    regular,
    9
  );

  drawText(
    page,
    `Location: ${data.projectLocation || "N/A"}`,
    MARGIN + 260,
    y,
    regular,
    9
  );

  y -= 15;

  drawText(
    page,
    `Email: ${data.clientEmail || "N/A"}`,
    MARGIN,
    y,
    regular,
    9
  );

  drawText(
    page,
    `Prepared by: ${data.preparedBy}`,
    MARGIN + 260,
    y,
    regular,
    9
  );

  y -= 27;

  y = drawSectionHeading(
    page,
    "Detailed costing breakdown by space",
    y,
    bold
  );

  const columns = [
    { x: MARGIN, width: 30, label: "NO." },
    { x: MARGIN + 30, width: 245, label: "DESCRIPTION" },
    { x: MARGIN + 275, width: 55, label: "QTY" },
    { x: MARGIN + 330, width: 65, label: "UNIT" },
    {
      x: MARGIN + 395,
      width: 70,
      label: "UNIT COST",
      align: "right" as const,
    },
    {
      x: MARGIN + 465,
      width: 44,
      label: "TOTAL",
      align: "right" as const,
    },
  ];

  const drawHeader = () => {
    y = drawTableHeader(
      page,
      y,
      bold,
      columns
    );
  };

  let rowNumber = 0;

  for (const space of getSpaces(data)) {
    if (y < 120) addNewPage();

    page.drawRectangle({
      x: MARGIN,
      y: y - 19,
      width: CONTENT_WIDTH,
      height: 21,
      color: DARK,
    });

    drawText(
      page,
      `${space.name} - ${space.projectType}`,
      MARGIN + 8,
      y - 13,
      bold,
      8,
      WHITE
    );

    y -= 25;

    drawHeader();

    for (const line of space.lines) {
      const height = Math.max(
        22,
        wrapText(
          line.description,
          regular,
          7.5,
          230
        ).length * 10 + 8
      );

      if (y - height < BOTTOM_LIMIT) {
        addNewPage();
        drawHeader();
      }

      rowNumber += 1;

      y = drawCostLine(
        page,
        line,
        y,
        regular,
        bold,
        rowNumber
      );
    }

    const totals = [
      ["Material and project costs", space.mainProjectCost],
      ["Accessories", space.accessoryTotal],
      ["Labour and installation", space.labourTotal],
      ["Transport", space.transportTotal],
      ["Other services", space.serviceTotal],
      ["Markup", space.markup],
      ["Discount", -space.discount],
      ["Space quotation value", space.grandTotal],
    ] as const;

    y -= 10;

    for (const [label, amount] of totals) {
      if (y < 85) addNewPage();

      drawText(
        page,
        label,
        MARGIN + 270,
        y,
        label === "Space quotation value" ? bold : regular,
        7.5
      );

      drawRight(
        page,
        money(num(amount)),
        PAGE_WIDTH - MARGIN,
        y,
        bold,
        7.5
      );

      y -= 13;
    }

    y -= 17;
  }

  if (y < 130) addNewPage();

  y = drawSectionHeading(
    page,
    "Consolidated contract summary",
    y,
    bold
  );

  const contractTotals = [
    ["Total project and material costs", data.mainProjectCost],
    ["Total accessories", data.accessoryTotal],
    ["Total labour and installation", data.labourTotal],
    ["Total transport", data.transportTotal],
    ["Other services", data.serviceTotal ?? 0],
    ["Total markup", data.markup],
    ["Total discount", -data.discount],
    ["FINAL CONTRACT VALUE", data.grandTotal],
  ] as const;

  for (const [label, amount] of contractTotals) {
    if (y < 85) addNewPage();

    if (label === "FINAL CONTRACT VALUE") {
      page.drawRectangle({
        x: MARGIN + 245,
        y: y - 22,
        width: CONTENT_WIDTH - 245,
        height: 27,
        color: RED,
      });

      drawText(
        page,
        label,
        MARGIN + 253,
        y - 13,
        bold,
        8,
        WHITE
      );

      drawRight(
        page,
        money(num(amount)),
        PAGE_WIDTH - MARGIN - 8,
        y - 13,
        bold,
        9,
        WHITE
      );

      y -= 37;
    } else {
      drawText(
        page,
        label,
        MARGIN + 255,
        y,
        regular,
        8
      );

      drawRight(
        page,
        money(num(amount)),
        PAGE_WIDTH - MARGIN,
        y,
        regular,
        8
      );

      y -= 15;
    }
  }

  if (y > BOTTOM_LIMIT) {
    drawText(
      page,
      "INTERNAL DOCUMENT - NOT FOR CUSTOMER DISTRIBUTION",
      MARGIN,
      y - 10,
      bold,
      7,
      RED
    );
  }

  const bytes = await document.save();

  downloadPdf(
    bytes,
    `KBX-${safeFilename(data.clientName)}-${data.quotationNumber}-Internal-Costing.pdf`
  );
}

/* ============================================================
   CUSTOMER QUOTATION PDF
============================================================ */

export async function generateCustomerQuotationPdf(
  data: KBXQuotationData
) {
  const document = await PDFDocument.create();

  document.setTitle(
    `KBX Quotation - ${data.quotationNumber}`
  );

  document.setAuthor("KBX Spatial Atelier");

  const regular = await document.embedFont(
    StandardFonts.Helvetica
  );

  const bold = await document.embedFont(
    StandardFonts.HelveticaBold
  );

  // Load the KBX SVG logo once for the entire document.
  const logo = await loadKBXLogo(document);

  let pageNumber = 1;

  let page = addPage(
    document,
    regular,
    bold,
    "Project Quotation",
    pageNumber,
    logo
  );

  let y = PAGE_HEIGHT - 139;

  const addNewPage = () => {
    pageNumber += 1;

    page = addPage(
      document,
      regular,
      bold,
      "Project Quotation",
      pageNumber,
      logo
    );

    y = PAGE_HEIGHT - 140;
  };

  drawInfoBox(
    page,
    "Quotation reference",
    data.quotationNumber,
    MARGIN,
    y,
    160,
    regular,
    bold
  );

  drawInfoBox(
    page,
    "Issue date",
    data.issueDate,
    MARGIN + 170,
    y,
    110,
    regular,
    bold
  );

  drawInfoBox(
    page,
    "Spaces",
    String(getSpaces(data).length),
    MARGIN + 290,
    y,
    CONTENT_WIDTH - 290,
    regular,
    bold
  );

  y -= 48;

  y = drawSectionHeading(
    page,
    "Client and project information",
    y,
    bold
  );

  page.drawRectangle({
    x: MARGIN,
    y: y - 52,
    width: CONTENT_WIDTH,
    height: 57,
    color: LIGHT,
    borderColor: BORDER,
    borderWidth: 0.5,
  });

  page.drawRectangle({
    x: MARGIN,
    y: y - 52,
    width: 3,
    height: 57,
    color: RED,
  });

  drawText(
    page,
    "CLIENT NAME:",
    MARGIN + 12,
    y - 13,
    bold,
    7,
    MUTED
  );

  drawText(
    page,
    data.clientName,
    MARGIN + 100,
    y - 13,
    regular,
    9
  );

  drawText(
    page,
    "PHONE NUMBER:",
    MARGIN + 12,
    y - 29,
    bold,
    7,
    MUTED
  );

  drawText(
    page,
    data.clientPhone || "N/A",
    MARGIN + 100,
    y - 29,
    regular,
    9
  );

  drawText(
    page,
    "EMAIL ADDRESS:",
    MARGIN + 12,
    y - 45,
    bold,
    7,
    MUTED
  );

  drawText(
    page,
    data.clientEmail || "N/A",
    MARGIN + 100,
    y - 45,
    regular,
    8
  );

  drawText(
    page,
    "PROJECT NAME:",
    MARGIN + 280,
    y - 13,
    bold,
    7,
    MUTED
  );

  drawText(
    page,
    data.projectName || data.projectType,
    MARGIN + 370,
    y - 13,
    regular,
    8
  );

  drawText(
    page,
    "PROJECT LOCATION:",
    MARGIN + 280,
    y - 29,
    bold,
    7,
    MUTED
  );

  drawText(
    page,
    data.projectLocation || "N/A",
    MARGIN + 370,
    y - 29,
    regular,
    8
  );

  drawText(
    page,
    "PREPARED BY:",
    MARGIN + 280,
    y - 45,
    bold,
    7,
    MUTED
  );

  drawText(
    page,
    data.preparedBy,
    MARGIN + 370,
    y - 45,
    regular,
    8
  );

  y -= 75;

  y = drawSectionHeading(
    page,
    "Scope of work and deliverables",
    y,
    bold
  );

  const scope = [
    "Consultation and design brief",
    "Site survey and measurements",
    "Concept development",
    "Spatial planning",
    "3D visualisation",
    "Technical drawings",
    "Custom joinery and fabrication",
    "Procurement and installation",
  ];

  const scopeColumnWidth = CONTENT_WIDTH / 4;

  scope.forEach((item, index) => {
    drawText(
      page,
      `- ${item}`,
      MARGIN + (index % 4) * scopeColumnWidth + 3,
      y - Math.floor(index / 4) * 14,
      regular,
      7
    );
  });

  y -= 36;

  y = drawSectionHeading(
    page,
    "Itemised contract quotation",
    y,
    bold
  );

  const columns = [
    { x: MARGIN, width: 28, label: "NO." },
    {
      x: MARGIN + 28,
      width: 290,
      label: "ITEM DESCRIPTION AND SPECIFICATION",
    },
    {
      x: MARGIN + 318,
      width: 48,
      label: "QTY",
      align: "right" as const,
    },
    {
      x: MARGIN + 366,
      width: 85,
      label: "UNIT PRICE",
      align: "right" as const,
    },
    {
      x: MARGIN + 451,
      width: 58,
      label: "TOTAL",
      align: "right" as const,
    },
  ];

  const drawHeader = () => {
    y = drawTableHeader(
      page,
      y,
      bold,
      columns
    );
  };

  drawHeader();

  const customerGroups = [
    {
      title: "WOODWORK, MATERIALS AND FABRICATION",
      groups: ["material", "hardware", "processing"],
    },
    {
      title: "GLASS AND GLASS PROFILES",
      groups: ["glass", "glass-profile"],
    },
    {
      title: "SELECTED ACCESSORIES",
      groups: ["accessory"],
    },
    {
      title: "STONE AND WORKTOP",
      groups: ["worktop", "stone"],
    },
  ];

  let rowNumber = 0;

  for (const space of getSpaces(data)) {
    if (y < 215) addNewPage();

    page.drawRectangle({
      x: MARGIN,
      y: y - 18,
      width: CONTENT_WIDTH,
      height: 20,
      color: DARK,
    });

    drawText(
      page,
      `${space.name} - ${space.projectType}`,
      MARGIN + 8,
      y - 13,
      bold,
      8,
      WHITE
    );

    y -= 25;

    for (const group of customerGroups) {
      const matchingLines = space.lines.filter((line) =>
        group.groups.includes(line.group.toLowerCase())
      );

      if (!matchingLines.length) continue;

      if (y < 105) addNewPage();

      page.drawRectangle({
        x: MARGIN,
        y: y - 15,
        width: CONTENT_WIDTH,
        height: 16,
        color: LIGHT,
      });

      drawText(
        page,
        group.title,
        MARGIN + 7,
        y - 10,
        bold,
        7,
        RED
      );

      y -= 17;

      for (const line of matchingLines) {
        const height = Math.max(
          22,
          wrapText(
            line.description,
            regular,
            7.5,
            275
          ).length * 10 + 8
        );

        if (y - height < BOTTOM_LIMIT) {
          addNewPage();
          drawHeader();
        }

        rowNumber += 1;

        y = drawCostLine(
          page,
          line,
          y,
          regular,
          bold,
          rowNumber,
          true
        );
      }
    }

    const spaceLines = space.lines.filter((line) =>
      customerGroups.some((group) =>
        group.groups.includes(line.group.toLowerCase())
      )
    );

    const spaceSubtotal = spaceLines.reduce(
      (sum, line) =>
        sum + num(line.quantity) * num(line.unitPrice),
      0
    );

    if (y < 100) addNewPage();

    drawRight(
      page,
      `${space.name} subtotal: ${money(spaceSubtotal)}`,
      PAGE_WIDTH - MARGIN,
      y - 4,
      bold,
      8
    );

    y -= 22;
  }

  const subtotal = getCustomerSubtotal(data);

  if (y < 170) addNewPage();

  y -= 8;

  drawRight(
    page,
    `SUBTOTAL: ${money(subtotal)}`,
    PAGE_WIDTH - MARGIN,
    y,
    bold,
    9
  );

  y -= 17;

  if (data.discount > 0) {
    drawRight(
      page,
      `DISCOUNT: -${money(data.discount)}`,
      PAGE_WIDTH - MARGIN,
      y,
      regular,
      8
    );

    y -= 18;
  }

  page.drawRectangle({
    x: MARGIN + 250,
    y: y - 28,
    width: CONTENT_WIDTH - 250,
    height: 34,
    color: RED,
  });

  drawText(
    page,
    "TOTAL QUOTATION AMOUNT",
    MARGIN + 260,
    y - 14,
    bold,
    8,
    WHITE
  );

  drawRight(
    page,
    money(data.grandTotal),
    PAGE_WIDTH - MARGIN - 9,
    y - 14,
    bold,
    11,
    WHITE
  );

  y -= 54;

  if (y < 145) addNewPage();

  y = drawSectionHeading(
    page,
    "Payment terms",
    y,
    bold
  );

  const boxGap = 10;
  const boxWidth = (CONTENT_WIDTH - boxGap) / 2;

  page.drawRectangle({
    x: MARGIN,
    y: y - 55,
    width: boxWidth,
    height: 55,
    color: LIGHT,
    borderColor: BORDER,
    borderWidth: 0.5,
  });

  page.drawRectangle({
    x: MARGIN + boxWidth + boxGap,
    y: y - 55,
    width: boxWidth,
    height: 55,
    color: LIGHT,
    borderColor: BORDER,
    borderWidth: 0.5,
  });

  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: MARGIN + boxWidth, y },
    thickness: 2,
    color: RED,
  });

  page.drawLine({
    start: { x: MARGIN + boxWidth + boxGap, y },
    end: { x: MARGIN + CONTENT_WIDTH, y },
    thickness: 2,
    color: RED,
  });

  drawText(
    page,
    "70% INITIAL PAYMENT",
    MARGIN + 9,
    y - 15,
    bold,
    8,
    RED
  );

  drawText(
    page,
    "A 70% deposit is required before cutting, fabrication and assembly commence.",
    MARGIN + 9,
    y - 29,
    regular,
    7
  );

  drawText(
    page,
    "30% FINAL PAYMENT",
    MARGIN + boxWidth + boxGap + 9,
    y - 15,
    bold,
    8,
    RED
  );

  drawText(
    page,
    "The remaining 30% balance is payable during installation.",
    MARGIN + boxWidth + boxGap + 9,
    y - 29,
    regular,
    7
  );

  y -= 75;

  if (y < 75) addNewPage();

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
    8,
    CONTENT_WIDTH - 10
  );

  for (const line of noteLines) {
    if (y < BOTTOM_LIMIT) addNewPage();

    drawText(
      page,
      line,
      MARGIN + 4,
      y,
      regular,
      8
    );

    y -= 12;
  }

  y -= 5;

  if (y < BOTTOM_LIMIT + 35) addNewPage();

  drawText(
    page,
    `PROJECT COMMENCEMENT: ${data.commencement || "To be agreed"}`,
    MARGIN,
    y,
    regular,
    8
  );

  y -= 14;

  drawText(
    page,
    `PROJECT DURATION: ${data.duration || "To be confirmed"}`,
    MARGIN,
    y,
    regular,
    8
  );

  y -= 32;

  if (y < 65) addNewPage();

  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: MARGIN + 220, y },
    thickness: 0.7,
    color: DARK,
  });

  page.drawLine({
    start: { x: PAGE_WIDTH - MARGIN - 220, y },
    end: { x: PAGE_WIDTH - MARGIN, y },
    thickness: 0.7,
    color: DARK,
  });

  drawText(
    page,
    "CLIENT ACCEPTANCE",
    MARGIN,
    y - 13,
    bold,
    7,
    RED
  );

  drawText(
    page,
    "KBX SPATIAL ATELIER",
    PAGE_WIDTH - MARGIN - 220,
    y - 13,
    bold,
    7,
    RED
  );

  drawText(
    page,
    "Name / Signature / Date",
    MARGIN,
    y - 25,
    regular,
    7,
    MUTED
  );

  drawText(
    page,
    "Authorised representative",
    PAGE_WIDTH - MARGIN - 220,
    y - 25,
    regular,
    7,
    MUTED
  );

  const bytes = await document.save();

  downloadPdf(
    bytes,
    `KBX-${safeFilename(data.clientName)}-${data.quotationNumber}-Quotation.pdf`
  );
}
