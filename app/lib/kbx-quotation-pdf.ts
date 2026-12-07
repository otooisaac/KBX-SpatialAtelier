import {
    PDFDocument,
    StandardFonts,
    rgb,
    type PDFFont,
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
  
    mainProjectCost: number;
    markup: number;
    discount: number;
    accessoryTotal: number;
    grandTotal: number;
  
    labourTotal: number;
    transportTotal: number;
  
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
  
  const money = (value: number) =>
    `GH\u20B5 ${Number(value || 0).toLocaleString("en-GH", {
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
  
    drawText(page, clean, rightX - width, y, font, size, color);
  }
  
  function drawSectionHeading(
    page: PDFPage,
    heading: string,
    y: number,
    bold: PDFFont
  ) {
    drawText(page, heading.toUpperCase(), MARGIN, y, bold, 9, RED);
  
    page.drawLine({
      start: { x: MARGIN, y: y - 5 },
      end: { x: PAGE_WIDTH - MARGIN, y: y - 5 },
      thickness: 0.7,
      color: BORDER,
    });
  
    return y - 20;
  }
  
  function drawBrandHeader(
    page: PDFPage,
    bold: PDFFont,
    regular: PDFFont,
    subtitle: string
  ) {
    const center = PAGE_WIDTH / 2;
  
    drawText(
      page,
      "KBX",
      center - 28,
      PAGE_HEIGHT - 49,
      bold,
      22,
      DARK
    );
  
    drawText(
      page,
      "SPATIAL ATELIER",
      center - 39,
      PAGE_HEIGHT - 62,
      regular,
      7,
      RED
    );
  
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
    pageNumber: number
  ) {
    const page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  
    drawBrandHeader(page, bold, regular, subtitle);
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
  
    drawText(page, label.toUpperCase(), x + 7, y - 5, bold, 6.5, MUTED);
  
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
    columns: { x: number; width: number; label: string; align?: "left" | "right" }[]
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
  
  function downloadPdf(bytes: Uint8Array, filename: string) {
    const blob = new Blob([bytes as BlobPart], {
      type: "application/pdf",
    });
  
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
  
  /* =========================================================
     INTERNAL COSTING PDF
     Includes every costing line, labour, transport and markup.
  ========================================================= */
  
  export async function generateInternalCostingPdf(
    data: KBXQuotationData
  ) {
    const document = await PDFDocument.create();
  
    document.setTitle(
      `KBX Internal Costing - ${data.quotationNumber}`
    );
  
    document.setAuthor("KBX Spatial Atelier");
    document.setSubject("Internal project costing");
  
    const regular = await document.embedFont(StandardFonts.Helvetica);
    const bold = await document.embedFont(StandardFonts.HelveticaBold);
  
    let pageNumber = 1;
    let page = addPage(
      document,
      regular,
      bold,
      "Internal Project Costing",
      pageNumber
    );
  
    let y = PAGE_HEIGHT - 139;
  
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
      "Project type",
      data.projectType,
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
  
    drawText(page, `Client: ${data.clientName}`, MARGIN, y, regular, 9);
    drawText(page, `Phone: ${data.clientPhone || "N/A"}`, MARGIN + 260, y, regular, 9);
    y -= 15;
  
    drawText(page, `Project: ${data.projectName || data.projectType}`, MARGIN, y, regular, 9);
    drawText(page, `Location: ${data.projectLocation || "N/A"}`, MARGIN + 260, y, regular, 9);
    y -= 15;
  
    drawText(page, `Email: ${data.clientEmail || "N/A"}`, MARGIN, y, regular, 9);
    drawText(page, `Prepared by: ${data.preparedBy}`, MARGIN + 260, y, regular, 9);
  
    y -= 27;
  
    y = drawSectionHeading(page, "Detailed costing breakdown", y, bold);
  
    const columns = [
      { x: MARGIN, width: 30, label: "NO." },
      { x: MARGIN + 30, width: 245, label: "DESCRIPTION" },
      { x: MARGIN + 275, width: 55, label: "QTY" },
      { x: MARGIN + 330, width: 65, label: "UNIT" },
      { x: MARGIN + 395, width: 70, label: "UNIT COST", align: "right" as const },
      { x: MARGIN + 465, width: 44, label: "TOTAL", align: "right" as const },
    ];
  
    const drawHeader = () => {
      y = drawTableHeader(page, y, bold, columns);
    };
  
    drawHeader();
  
    let rowNumber = 0;
  
    const drawCostLine = (line: KBXQuotationLine) => {
      const descriptionLines = wrapText(
        line.description,
        regular,
        7.5,
        230
      );
  
      const rowHeight = Math.max(22, descriptionLines.length * 10 + 8);
  
      if (y - rowHeight < 65) {
        pageNumber += 1;
        page = addPage(
          document,
          regular,
          bold,
          "Internal Project Costing",
          pageNumber
        );
  
        y = PAGE_HEIGHT - 140;
        drawHeader();
      }
  
      rowNumber += 1;
  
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
        MARGIN + 7,
        y - 14,
        regular,
        7.5
      );
  
      descriptionLines.forEach((lineText, index) => {
        drawText(
          page,
          lineText,
          MARGIN + 37,
          y - 14 - index * 10,
          regular,
          7.5
        );
      });
  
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
  
      page.drawLine({
        start: { x: MARGIN, y: y - rowHeight },
        end: { x: PAGE_WIDTH - MARGIN, y: y - rowHeight },
        thickness: 0.35,
        color: BORDER,
      });
  
      y -= rowHeight;
    };
  
    data.lines.forEach(drawCostLine);
  
    y -= 20;
  
    const totals = [
      ["Material and project costs", data.mainProjectCost],
      ["Accessories", data.accessoryTotal],
      ["Labour and installation", data.labourTotal],
      ["Transport", data.transportTotal],
      ["Markup", data.markup],
      ["Discount", -data.discount],
      ["Final quotation value", data.grandTotal],
    ];
  
    for (const [label, amount] of totals) {
      const value = Number(amount);
  
      if (y < 80) {
        pageNumber += 1;
        page = addPage(
          document,
          regular,
          bold,
          "Internal Project Costing",
          pageNumber
        );
        y = PAGE_HEIGHT - 145;
      }
  
      if (label === "Final quotation value") {
        page.drawRectangle({
          x: MARGIN + 245,
          y: y - 22,
          width: CONTENT_WIDTH - 245,
          height: 27,
          color: RED,
        });
  
        drawText(page, String(label), MARGIN + 253, y - 13, bold, 8, WHITE);
  
        drawRight(
          page,
          money(value),
          PAGE_WIDTH - MARGIN - 8,
          y - 13,
          bold,
          9,
          WHITE
        );
  
        y -= 37;
      } else {
        drawText(page, String(label), MARGIN + 255, y, regular, 8);
  
        drawRight(
          page,
          money(value),
          PAGE_WIDTH - MARGIN,
          y,
          regular,
          8
        );
  
        y -= 15;
      }
    }
  
    y -= 10;
  
    if (y > 65) {
      drawText(
        page,
        "INTERNAL DOCUMENT - NOT FOR CUSTOMER DISTRIBUTION",
        MARGIN,
        y,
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
  
  /* =========================================================
     CUSTOMER QUOTATION PDF
     Excludes separate labour, transport and markup charges.
  ========================================================= */
  
  export async function generateCustomerQuotationPdf(
    data: KBXQuotationData
  ) {
    const document = await PDFDocument.create();
  
    document.setTitle(
      `KBX Quotation - ${data.quotationNumber}`
    );
  
    document.setAuthor("KBX Spatial Atelier");
  
    const regular = await document.embedFont(StandardFonts.Helvetica);
    const bold = await document.embedFont(StandardFonts.HelveticaBold);
  
    let pageNumber = 1;
    let page = addPage(
      document,
      regular,
      bold,
      "Project Quotation",
      pageNumber
    );
  
    let y = PAGE_HEIGHT - 139;
  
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
      "Project type",
      data.projectType,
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
  
    drawText(page, "CLIENT NAME:", MARGIN + 12, y - 13, bold, 7, MUTED);
    drawText(page, data.clientName, MARGIN + 100, y - 13, regular, 9);
  
    drawText(page, "PHONE NUMBER:", MARGIN + 12, y - 29, bold, 7, MUTED);
    drawText(page, data.clientPhone || "N/A", MARGIN + 100, y - 29, regular, 9);
  
    drawText(page, "EMAIL ADDRESS:", MARGIN + 12, y - 45, bold, 7, MUTED);
    drawText(page, data.clientEmail || "N/A", MARGIN + 100, y - 45, regular, 8);
  
    drawText(page, "PROJECT NAME:", MARGIN + 280, y - 13, bold, 7, MUTED);
    drawText(page, data.projectName || data.projectType, MARGIN + 370, y - 13, regular, 8);
  
    drawText(page, "PROJECT LOCATION:", MARGIN + 280, y - 29, bold, 7, MUTED);
    drawText(page, data.projectLocation || "N/A", MARGIN + 370, y - 29, regular, 8);
  
    drawText(page, "PREPARED BY:", MARGIN + 280, y - 45, bold, 7, MUTED);
    drawText(page, data.preparedBy, MARGIN + 370, y - 45, regular, 8);
  
    y -= 75;
  
    y = drawSectionHeading(page, "Scope of work and deliverables", y, bold);
  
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
      const column = index % 4;
      const row = Math.floor(index / 4);
  
      drawText(
        page,
        `- ${item}`,
        MARGIN + column * scopeColumnWidth + 3,
        y - row * 14,
        regular,
        7
      );
    });
  
    y -= 36;
  
    y = drawSectionHeading(page, "Itemised cost breakdown", y, bold);
  
    const columns = [
      { x: MARGIN, width: 28, label: "NO." },
      { x: MARGIN + 28, width: 290, label: "ITEM DESCRIPTION AND SPECIFICATION" },
      { x: MARGIN + 318, width: 48, label: "QTY", align: "right" as const },
      { x: MARGIN + 366, width: 85, label: "UNIT PRICE", align: "right" as const },
      { x: MARGIN + 451, width: 58, label: "TOTAL", align: "right" as const },
    ];
  
    const drawHeader = () => {
      y = drawTableHeader(page, y, bold, columns);
    };
  
    drawHeader();
  
    const customerLines = data.lines.filter((line) => {
      const group = line.group.toLowerCase();
  
      return (
        group !== "labour" &&
        group !== "transport" &&
        group !== "internal" &&
        group !== "service"
      );
    });
  
    const sections: { title: string; groups: string[] }[] = [
      {
        title: "PROJECT DESCRIPTION",
        groups: ["description"],
      },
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
        groups: ["worktop"],
      },
    ];
  
    let rowNumber = 0;
  
    const drawCustomerLine = (line: KBXQuotationLine) => {
      const descriptionLines = wrapText(
        line.description,
        regular,
        7.5,
        275
      );
  
      const rowHeight = Math.max(22, descriptionLines.length * 10 + 8);
  
      if (y - rowHeight < 190) {
        pageNumber += 1;
        page = addPage(
          document,
          regular,
          bold,
          "Project Quotation",
          pageNumber
        );
  
        y = PAGE_HEIGHT - 140;
        drawHeader();
      }
  
      rowNumber += 1;
  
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
          MARGIN + 34,
          y - 14 - index * 10,
          regular,
          7.5
        );
      });
  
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
  
      page.drawLine({
        start: { x: MARGIN, y: y - rowHeight },
        end: { x: PAGE_WIDTH - MARGIN, y: y - rowHeight },
        thickness: 0.35,
        color: BORDER,
      });
  
      y -= rowHeight;
    };
  
    for (const section of sections) {
      const matchingLines = customerLines.filter((line) =>
        section.groups.includes(line.group.toLowerCase())
      );
  
      if (!matchingLines.length) continue;
  
      if (y < 220) {
        pageNumber += 1;
        page = addPage(
          document,
          regular,
          bold,
          "Project Quotation",
          pageNumber
        );
  
        y = PAGE_HEIGHT - 140;
        drawHeader();
      }
  
      page.drawRectangle({
        x: MARGIN,
        y: y - 15,
        width: CONTENT_WIDTH,
        height: 16,
        color: LIGHT,
      });
  
      drawText(
        page,
        section.title,
        MARGIN + 7,
        y - 10,
        bold,
        7,
        RED
      );
  
      y -= 17;
  
      matchingLines.forEach(drawCustomerLine);
    }
  
    const subtotal = customerLines.reduce(
      (sum, line) => sum + line.quantity * line.unitPrice,
      0
    );
  
    if (y < 170) {
      pageNumber += 1;
      page = addPage(
        document,
        regular,
        bold,
        "Project Quotation",
        pageNumber
      );
  
      y = PAGE_HEIGHT - 145;
    }
  
    y -= 14;
  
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
  
    if (y < 145) {
      pageNumber += 1;
      page = addPage(
        document,
        regular,
        bold,
        "Project Quotation",
        pageNumber
      );
  
      y = PAGE_HEIGHT - 145;
    }
  
    y = drawSectionHeading(page, "Payment terms", y, bold);
  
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
  
    drawText(page, "70% INITIAL PAYMENT", MARGIN + 9, y - 15, bold, 8, RED);
  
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
  
    if (y < 75) {
      pageNumber += 1;
      page = addPage(
        document,
        regular,
        bold,
        "Project Quotation",
        pageNumber
      );
  
      y = PAGE_HEIGHT - 145;
    }
  
    y = drawSectionHeading(page, "Project notes and schedule", y, bold);
  
    const noteLines = wrapText(
      data.notes || "All dimensions and material specifications are subject to final site verification.",
      regular,
      8,
      CONTENT_WIDTH - 10
    );
  
    noteLines.forEach((line, index) => {
      drawText(page, line, MARGIN + 4, y - index * 12, regular, 8);
    });
  
    y -= noteLines.length * 12 + 14;
  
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
  
    if (y < 65) {
      pageNumber += 1;
      page = addPage(
        document,
        regular,
        bold,
        "Project Quotation",
        pageNumber
      );
  
      y = PAGE_HEIGHT - 145;
    }
  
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
  
    drawText(page, "CLIENT ACCEPTANCE", MARGIN, y - 13, bold, 7, RED);
  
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