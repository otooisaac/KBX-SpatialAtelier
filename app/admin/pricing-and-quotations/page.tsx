
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  generateCustomerQuotationPdf,
  generateInternalCostingPdf,
  type KBXQuotationData,
  type KBXQuotationLine,
  type KBXQuotationSpace,
} from "@/app/lib/kbx-quotation-pdf";

type ProjectType = "Kitchen" | "Wardrobe" | "TV Unit" | "Bed" | "Full Interior";
type CabinetBaseType = "BC" | "DC" | "WC" | "TC" | "Loft";
type CabinetType =
  | CabinetBaseType
  | "IslandBC"
  | "IslandDC"
  | "IslandWC"
  | "IslandTC"
  | "IslandLoft";

type CatalogueItem = {
  id: string;
  material_name?: string;
  name?: string;
  category?: string;
  thickness?: string | number;
  dimensions?: string;
  colour?: string;
  unit?: string;
  unit_price?: number | string;
  price?: number | string;
  is_active?: boolean;
};

type Wall = {
  id: string;
  name: string;
  length: number;
  height: number;
};

type DrawerRail = "undermount" | "push" | "standard";

type Cabinet = {
  id: string;
  name: string;
  type: CabinetType;
  wallId: string;
  width: number;
  height: number;
  depth: number;
  quantity: number;
  doors: number;
  glassDoors: number;
  drawers: number;
  shelves: number;
  materialId: string;
  doorMaterialId: string;
  backMaterialId: string;
  drawerRail: DrawerRail;
  aluminiumCorners: number;
  colour: string;
  isRemaining?: boolean;
};

type Space = {
  id: string;
  name: string;
  projectType: ProjectType;
  walls: Wall[];
  cabinets: Cabinet[];
  accessories: Record<string, number>;
  notes: string;
  includeWorktop: boolean;
  carcassMaterialId: string;
  doorMaterialId: string;
  backMaterialId: string;
};

type CostLine = KBXQuotationLine & { group: string };

type SavedQuotation = {
  id: string;
  quotation_number: string;
  client_name: string;
  project_name: string;
  grand_total: number;
  current_version: number;
  status: string;
  updated_at: string;
};

type QuotationEditorSnapshot = {
  spaces: Space[];
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  projectName: string;
  projectLocation: string;
  preparedBy: string;
  quotationNumber: string;
  issueDate: string;
  commencement: string;
  duration: string;
  notes: string;
  labour: number;
  transport: number;
  otherService: number;
  markupPercent: number;
  discountPercent: number;
  includeStone: boolean;
  ledLength: number;
  ledStrip: boolean;
  ledCase: boolean;
  ledCable: boolean;
};

type SpaceCalculation = {
  space: Space;
  lines: CostLine[];
  mainProjectCost: number;
  accessoryTotal: number;
  layoutWarnings: string[];
};

const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const money = (value: number) =>
  `GH₵ ${Number(value || 0).toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const num = (value: string | number | undefined, fallback = 0) => {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
};

const itemName = (item: CatalogueItem) =>
  item.material_name || item.name || "Unnamed item";

const itemPrice = (item: CatalogueItem) =>
  num(item.unit_price ?? item.price);

const findItem = (items: CatalogueItem[], terms: string[]) =>
  items.find((item) =>
    terms.every((term) =>
      itemName(item).toLowerCase().includes(term.toLowerCase())
    )
  );

const findByIdOrName = (
  items: CatalogueItem[],
  id: string,
  terms: string[]
) => items.find((item) => item.id === id) || findItem(items, terms);

const isIsland = (type: CabinetType) => type.startsWith("Island");

const baseType = (type: CabinetType): CabinetBaseType =>
  type.replace("Island", "") as CabinetBaseType;

const isFloorType = (type: CabinetType) =>
  ["BC", "DC", "TC"].includes(baseType(type));

const isUpperType = (type: CabinetType) =>
  ["WC", "Loft"].includes(baseType(type));

const defaultWall = (): Wall => ({
  id: uid(),
  name: "Wall 1",
  length: 300,
  height: 270,
});

const defaultCabinet = (
  type: CabinetType = "BC",
  space?: Space,
  wallId?: string
): Cabinet => {
  const base = baseType(type);

  const defaultHeights: Record<CabinetBaseType, number> = {
    BC: 76,
    DC: 76,
    WC: 90,
    Loft: 40,
    TC: 240,
  };

  const floorCabinet = ["BC", "DC", "TC"].includes(base);

  return {
    id: uid(),
    name: `${type} Cabinet`,
    type,
    wallId: wallId || space?.walls[0]?.id || "",
    width: 60,
    height: defaultHeights[base],
    depth: floorCabinet ? 60 : 35,
    quantity: 1,
    doors: base === "DC" ? 0 : 2,
    glassDoors: 0,
    drawers: base === "DC" ? 3 : 0,
    shelves: 1,
    materialId: space?.carcassMaterialId || "",
    doorMaterialId: space?.doorMaterialId || "",
    backMaterialId: space?.backMaterialId || "",
    drawerRail: "undermount",
    aluminiumCorners: 4,
    colour: "",
    isRemaining: false,
  };
};

const defaultSpace = (name = "Kitchen"): Space => {
  const wall = defaultWall();

  const space: Space = {
    id: uid(),
    name,
    projectType: "Kitchen",
    walls: [wall],
    cabinets: [],
    accessories: {},
    notes: "",
    includeWorktop: true,
    carcassMaterialId: "",
    doorMaterialId: "",
    backMaterialId: "",
  };

  space.cabinets = [defaultCabinet("BC", space, wall.id)];
  return space;
};

function getRemainingWidth(
  space: Space,
  wallId: string,
  level: "floor" | "upper" | "loft"
) {
  const wall = space.walls.find((item) => item.id === wallId);
  if (!wall) return 0;

  const assigned = space.cabinets.filter(
    (cabinet) =>
      cabinet.wallId === wallId &&
      !isIsland(cabinet.type) &&
      !cabinet.isRemaining
  );

  if (level === "floor") {
    const used = assigned
      .filter((cabinet) => isFloorType(cabinet.type))
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    return Math.max(0, wall.length - used);
  }

  const tcRun = assigned
    .filter((cabinet) => baseType(cabinet.type) === "TC")
    .reduce(
      (total, cabinet) => total + cabinet.width * cabinet.quantity,
      0
    );

  // WC and Loft are separate vertical runs. A Loft can sit directly above
  // a WC cabinet without consuming the WC cabinet's horizontal allocation.
  const allocatedRun = assigned
    .filter((cabinet) =>
      level === "loft"
        ? baseType(cabinet.type) === "Loft"
        : baseType(cabinet.type) === "WC"
    )
    .reduce(
      (total, cabinet) => total + cabinet.width * cabinet.quantity,
      0
    );

  return Math.max(0, wall.length - tcRun - allocatedRun);
}

function effectiveCabinetWidth(space: Space, cabinet: Cabinet) {
  if (!cabinet.isRemaining) return cabinet.width;

  return getRemainingWidth(
    space,
    cabinet.wallId,
    baseType(cabinet.type) === "Loft"
      ? "loft"
      : isUpperType(cabinet.type)
        ? "upper"
        : "floor"
  );
}

const parseBoardDimensions = (raw?: string) => {
  if (!raw) return { width: 244, height: 122 };

  const value = raw.toLowerCase().replace(/×/g, "x");
  const match = value.match(
    /([\d.]+)\s*(ft|feet)?\s*x\s*([\d.]+)\s*(ft|feet)?/
  );

  if (match) {
    const first = Number(match[1]);
    const second = Number(match[3]);
    const feet = Boolean(
      match[2] || match[4] || (first <= 10 && second <= 10)
    );

    return {
      width: feet ? first * 30.48 : first,
      height: feet ? second * 30.48 : second,
    };
  }

  const cm = value.match(/([\d.]+)\s*cm\s*x\s*([\d.]+)\s*cm/);

  if (cm) {
    return {
      width: Number(cm[1]),
      height: Number(cm[2]),
    };
  }

  return { width: 244, height: 122 };
};

const makeLine = (
  description: string,
  quantity: number,
  unit: string,
  unitPrice: number,
  group: string,
  dimensions?: string
): CostLine => ({
  id: uid(),
  description,
  quantity,
  unit,
  unitPrice,
  group,
  dimensions,
});

/**
 * First-fit decreasing guillotine nesting.
 * Panel dimensions are in centimetres.
 * Offcuts are reused within each material/colour group.
 */
function countSheets(
  rectangles: Array<{ w: number; h: number }>,
  sheetWidth: number,
  sheetHeight: number
) {
  const remaining = rectangles
    .map((piece) => ({ ...piece }))
    .sort((a, b) => b.w * b.h - a.w * a.h);

  const sheets: Array<{
    free: Array<{ x: number; y: number; w: number; h: number }>;
  }> = [];

  for (const piece of remaining) {
    let placed = false;

    for (const sheet of sheets) {
      for (let index = 0; index < sheet.free.length; index++) {
        const free = sheet.free[index];

        const orientation = [
          { w: piece.w, h: piece.h },
          { w: piece.h, h: piece.w },
        ].find(
          (option) =>
            option.w <= free.w + 0.001 &&
            option.h <= free.h + 0.001
        );

        if (!orientation) continue;

        sheet.free.splice(index, 1);

        const rightWidth = free.w - orientation.w;
        const bottomHeight = free.h - orientation.h;

        if (rightWidth > 0.1) {
          sheet.free.push({
            x: free.x + orientation.w,
            y: free.y,
            w: rightWidth,
            h: orientation.h,
          });
        }

        if (bottomHeight > 0.1) {
          sheet.free.push({
            x: free.x,
            y: free.y + orientation.h,
            w: free.w,
            h: bottomHeight,
          });
        }

        placed = true;
        break;
      }

      if (placed) break;
    }

    if (placed) continue;

    const orientation = [
      { w: piece.w, h: piece.h },
      { w: piece.h, h: piece.w },
    ].find(
      (option) =>
        option.w <= sheetWidth && option.h <= sheetHeight
    );

    if (!orientation) continue;

    const nextSheet = {
      free: [] as Array<{
        x: number;
        y: number;
        w: number;
        h: number;
      }>,
    };

    const rightWidth = sheetWidth - orientation.w;
    const bottomHeight = sheetHeight - orientation.h;

    if (rightWidth > 0.1) {
      nextSheet.free.push({
        x: orientation.w,
        y: 0,
        w: rightWidth,
        h: orientation.h,
      });
    }

    if (bottomHeight > 0.1) {
      nextSheet.free.push({
        x: 0,
        y: orientation.h,
        w: sheetWidth,
        h: bottomHeight,
      });
    }

    sheets.push(nextSheet);
  }

  return sheets.length;
}

function calculateSpace(
  space: Space,
  catalogue: CatalogueItem[],
  settings: {
    includeStone: boolean;
    ledStrip: boolean;
    ledCase: boolean;
    ledCable: boolean;
    ledLength: number;
    includeProjectAllowances: boolean;
  }
): SpaceCalculation {
  const lines: CostLine[] = [];

  const cabinets = space.cabinets
    .map((cabinet) => {
      const type = baseType(cabinet.type);
      return {
        ...cabinet,
        width: effectiveCabinetWidth(space, cabinet),
        // DC units are drawer-only: no hinged doors, glass or shelves.
        doors: type === "DC" ? 0 : cabinet.doors,
        glassDoors: ["BC", "DC"].includes(type) ? 0 : cabinet.glassDoors,
        shelves: type === "DC" ? 0 : cabinet.shelves,
      };
    })
    .filter(
      (cabinet) =>
        cabinet.width > 0 &&
        cabinet.height > 0 &&
        cabinet.depth > 0 &&
        cabinet.quantity > 0
    );

  const boardGroups = new Map<
    string,
    {
      item: CatalogueItem;
      panels: Array<{ w: number; h: number }>;
      label: string;
    }
  >();

  const addPanel = (
    item: CatalogueItem | undefined,
    width: number,
    height: number,
    label: string,
    quantity: number,
    customColour = ""
  ) => {
    if (!item || width <= 0 || height <= 0 || quantity <= 0) return;

    const colour =
      customColour.trim() ||
      item.colour?.trim() ||
      "Unspecified colour";

    const key = `${item.id}::${colour.toLowerCase()}`;

    const group = boardGroups.get(key) || {
      item,
      panels: [],
      label: `${label} – ${colour}`,
    };

    for (let index = 0; index < quantity; index++) {
      group.panels.push({ w: width, h: height });
    }

    boardGroups.set(key, group);
  };

  let dcDrawerCount = 0;
  let tcRun = 0;
  let upperRun = 0;
  let hingePacks = 0;
  let shelfPins = 0;
  let legSets = 0;
  let pushDoorMechanisms = 0;
  let glassDoorCount = 0;
  let glassArea = 0;
  let glassProfileMetres = 0;
  let cornerCount = 0;

  const drawerRailCounts: Record<DrawerRail, number> = {
    undermount: 0,
    push: 0,
    standard: 0,
  };

  for (const cabinet of cabinets) {
    const quantity = Math.floor(cabinet.quantity);
    const width = cabinet.width;
    const height = cabinet.height;
    const depth = cabinet.depth;
    const type = baseType(cabinet.type);
    const colour = cabinet.colour;

    const carcass = findByIdOrName(
      catalogue,
      cabinet.materialId || space.carcassMaterialId,
      ["chipboard", "18mm"]
    );

    const fronts = findByIdOrName(
      catalogue,
      cabinet.doorMaterialId || space.doorMaterialId,
      ["laminated", "18mm"]
    );

    const back = findByIdOrName(
      catalogue,
      cabinet.backMaterialId || space.backMaterialId,
      ["back", "4mm"]
    );

    // Two sides, top and bottom.
    const carcassPanels = [
      { w: depth, h: height },
      { w: depth, h: height },
      { w: width, h: depth },
      { w: width, h: depth },
    ];

    for (
      let shelf = 0;
      shelf < Math.max(0, Math.floor(cabinet.shelves));
      shelf++
    ) {
      carcassPanels.push({ w: width, h: depth });
    }

    for (const panel of carcassPanels) {
      addPanel(
        carcass,
        panel.w,
        panel.h,
        "18mm carcass boards",
        quantity,
        colour
      );
    }

    const woodenDoors = Math.max(0, Math.floor(cabinet.doors));
    const glassDoors = Math.max(0, Math.floor(cabinet.glassDoors));
    const drawers = Math.max(0, Math.floor(cabinet.drawers));

    // Visible wooden doors.
    for (let door = 0; door < woodenDoors; door++) {
      addPanel(
        fronts,
        width / Math.max(1, woodenDoors + glassDoors),
        height,
        "18mm wooden doors",
        quantity,
        colour
      );
    }

    // Visible drawer fronts.
    for (let drawer = 0; drawer < drawers; drawer++) {
      addPanel(
        fronts,
        width / Math.max(1, drawers),
        22,
        "18mm drawer fronts",
        quantity,
        colour
      );
    }

    // Drawer-box components: two sides, internal front and back.
    // The visible drawer front is calculated separately above.
    if (drawers > 0) {
      const drawerWidth = Math.max(1, width / drawers - 8);
      const drawerDepth = Math.max(1, depth - 8);
      const drawerHeight = 12;

      for (let drawer = 0; drawer < drawers; drawer++) {
        addPanel(
          carcass,
          drawerDepth,
          drawerHeight,
          "18mm drawer-box sides",
          quantity * 2,
          colour
        );

        addPanel(
          carcass,
          drawerWidth,
          drawerHeight,
          "18mm drawer-box front and back",
          quantity * 2,
          colour
        );

        addPanel(
          back,
          drawerWidth,
          drawerDepth,
          "4mm drawer-box bottoms",
          quantity,
          colour
        );
      }
    }

    // Cabinet rear panel.
    addPanel(
      back,
      width,
      height,
      "4mm cabinet back panels",
      quantity,
      colour
    );

    if (type === "DC") {
      dcDrawerCount += drawers * quantity;
      drawerRailCounts[cabinet.drawerRail] += drawers * quantity;
    }

    if (type === "TC") tcRun += width * quantity;
    if (type === "WC" || type === "Loft") {
      upperRun += width * quantity;
    }

    // All floor/tall cabinet types receive legs; WC and Loft are wall-hung.
    if (type !== "WC" && type !== "Loft") {
      legSets += quantity;
    }

    shelfPins +=
      Math.max(0, Math.floor(cabinet.shelves)) * 4 * quantity;

    cornerCount +=
      Math.max(0, Math.floor(cabinet.aluminiumCorners)) * quantity;

    if (type === "DC" || type === "WC" || type === "TC") {
      pushDoorMechanisms +=
        (woodenDoors + glassDoors) * quantity;
    }

    if (type === "BC" || type === "WC" || type === "Loft") {
      hingePacks +=
        (woodenDoors + glassDoors) * quantity;
    }

    if (type === "TC") {
      hingePacks +=
        2 * (woodenDoors + glassDoors) * quantity;
    }

    glassDoorCount += glassDoors * quantity;

    if (glassDoors > 0) {
      const glassWidth =
        width / Math.max(1, woodenDoors + glassDoors);

      glassArea +=
        (glassWidth * height * glassDoors * quantity) / 10000;

      // One complete rectangular frame per cabinet.
      glassProfileMetres +=
        (2 * (width + height) * quantity) / 100;
    }
  }

  const layoutWarnings: string[] = [];

  for (const wall of space.walls) {
    const wallCabinets = cabinets.filter(
      (cabinet) =>
        !isIsland(cabinet.type) &&
        cabinet.wallId === wall.id
    );

    const floorRun = wallCabinets
      .filter((cabinet) => isFloorType(cabinet.type))
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    const tcWallRun = wallCabinets
      .filter((cabinet) => baseType(cabinet.type) === "TC")
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    const upperWallRun = wallCabinets
      .filter((cabinet) => baseType(cabinet.type) === "WC")
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    const loftWallRun = wallCabinets
      .filter((cabinet) => baseType(cabinet.type) === "Loft")
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    if (floorRun > wall.length + 0.001) {
      layoutWarnings.push(
        `${wall.name}: floor cabinets occupy ${floorRun.toFixed(1)}cm, exceeding the ${wall.length}cm wall length.`
      );
    }

    const upperAvailable = Math.max(0, wall.length - tcWallRun);

    if (upperWallRun > upperAvailable + 0.001) {
      layoutWarnings.push(
        `${wall.name}: WC cabinets occupy ${upperWallRun.toFixed(1)}cm, exceeding the ${upperAvailable.toFixed(1)}cm available after TC.`
      );
    }

    if (loftWallRun > upperAvailable + 0.001) {
      layoutWarnings.push(
        `${wall.name}: Loft cabinets occupy ${loftWallRun.toFixed(1)}cm, exceeding the ${upperAvailable.toFixed(1)}cm available after TC.`
      );
    }
  }

  // Consolidate board requirements by selected material and colour.
  for (const group of Array.from(boardGroups.values())) {
    const dimensions = parseBoardDimensions(group.item.dimensions);

    const sheets = countSheets(
      group.panels,
      dimensions.width,
      dimensions.height
    );

    if (sheets <= 0) continue;

    lines.push(
      makeLine(
        `${group.label} – ${itemName(group.item)}`,
        sheets,
        "sheet(s)",
        itemPrice(group.item),
        "materials",
        `${dimensions.width} × ${dimensions.height} cm`
      )
    );

    lines.push(
      makeLine("Board cutting", sheets, "board(s)", 20, "processing"),
      makeLine("Board grooving", sheets, "board(s)", 10, "processing")
    );
  }

  const edgingMetres = cabinets.reduce(
    (total, cabinet) =>
      total +
      ((cabinet.width + cabinet.height) / 100) *
        Math.max(1, cabinet.doors + cabinet.drawers) *
        cabinet.quantity,
    0
  );

  if (edgingMetres > 0) {
    lines.push(
      makeLine(
        "PVC edge banding (estimated)",
        Math.ceil(edgingMetres),
        "metre(s)",
        8,
        "processing"
      )
    );
  }

  if (hingePacks > 0) {
    lines.push(
      makeLine(
        "Cabinet door hinges (2 physical hinges per pack)",
        hingePacks,
        "pack(s)",
        50,
        "hardware"
      )
    );
  }

  const railOptions: Array<{
    key: DrawerRail;
    label: string;
    price: number;
  }> = [
    { key: "undermount", label: "Undermount drawer rail pairs", price: 230 },
    { key: "push", label: "Push-to-open drawer rail pairs", price: 60 },
    { key: "standard", label: "Normal drawer rail pairs", price: 50 },
  ];

  for (const option of railOptions) {
    const quantity = drawerRailCounts[option.key];

    if (quantity > 0) {
      lines.push(
        makeLine(
          option.label,
          quantity,
          "pair(s)",
          option.price,
          "hardware"
        )
      );
    }
  }

  if (shelfPins > 0) {
    lines.push(
      makeLine("Shelf support pins", shelfPins, "piece(s)", 1, "hardware")
    );
  }

  if (legSets > 0) {
    lines.push(
      makeLine(
        "Cabinet legs (sets of four)",
        legSets,
        "set(s)",
        50,
        "hardware"
      )
    );
  }

  if (pushDoorMechanisms > 0) {
    lines.push(
      makeLine(
        "Push-to-open door mechanisms",
        pushDoorMechanisms,
        "piece(s)",
        10,
        "hardware"
      )
    );
  }

  if (cornerCount > 0) {
    const cornerItem =
      findItem(catalogue, ["aluminium", "corner"]) ||
      findItem(catalogue, ["profile", "corner"]);

    lines.push(
      makeLine(
        "Aluminium profile handle corners",
        cornerCount,
        "piece(s)",
        cornerItem ? itemPrice(cornerItem) : 5,
        "hardware"
      )
    );
  }

  const lProfileRun = cabinets
    .filter((cabinet) =>
      ["BC", "DC"].includes(baseType(cabinet.type))
    )
    .reduce(
      (total, cabinet) => total + cabinet.width * cabinet.quantity,
      0
    );

  if (lProfileRun > 0) {
    lines.push(
      makeLine(
        "L profile",
        Math.ceil(lProfileRun / 300),
        "3m length(s)",
        170,
        "hardware"
      )
    );
  }

  const dcProfileRun = cabinets
    .filter((cabinet) => baseType(cabinet.type) === "DC")
    .reduce(
      (total, cabinet) => total + cabinet.width * cabinet.quantity,
      0
    );

  if (dcProfileRun > 0) {
    lines.push(
      makeLine(
        "U profile for DC drawer fronts",
        Math.ceil(dcProfileRun / 300),
        "3m length(s)",
        250,
        "hardware"
      )
    );
  }

  const skirtingRun = cabinets
    .filter((cabinet) =>
      ["BC", "DC", "TC"].includes(baseType(cabinet.type))
    )
    .reduce(
      (total, cabinet) => total + cabinet.width * cabinet.quantity,
      0
    );

  if (skirtingRun > 0) {
    lines.push(
      makeLine(
        "Cabinet skirting",
        Math.ceil(skirtingRun / 300),
        "3m length(s)",
        120,
        "hardware"
      )
    );
  }

  if (glassDoorCount > 0) {
    const glass =
      findItem(catalogue, ["glass", "40"]) ||
      findItem(catalogue, ["glass"]);

    const glassDimensions = parseBoardDimensions(
      glass?.dimensions || "40 × 280 cm"
    );

    const glassSheetArea =
      (glassDimensions.width * glassDimensions.height) / 10000;

    const glassSheets =
      glassSheetArea > 0
        ? Math.ceil(glassArea / glassSheetArea)
        : 0;

    lines.push(
      makeLine(
        "Glass doors",
        glassSheets,
        "sheet(s)",
        glass ? itemPrice(glass) : 350,
        "glass",
        `${glassDimensions.width} × ${glassDimensions.height} cm`
      )
    );

    const profile =
      findItem(catalogue, ["aluminium", "glass"]) ||
      findItem(catalogue, ["glass", "profile"]);

    lines.push(
      makeLine(
        "Aluminium glass-door profile",
        Math.ceil(glassProfileMetres / 3),
        "3m length(s)",
        profile ? itemPrice(profile) : 260,
        "glass-profile"
      )
    );
  }

  // Project-wide lighting and screw allowances are applied only once.
  if (settings.includeProjectAllowances) {
    const ledUnits = Math.ceil(settings.ledLength / 3);

    if (settings.ledStrip && ledUnits > 0) {
      lines.push(
        makeLine("LED light strip (3m)", ledUnits, "unit(s)", 80, "hardware")
      );
    }

    if (settings.ledCase && ledUnits > 0) {
      lines.push(
        makeLine("LED strip case (3m)", ledUnits, "unit(s)", 80, "hardware")
      );
    }

    if (settings.ledCable && ledUnits > 0) {
      lines.push(
        makeLine("LED cable (3m)", ledUnits, "unit(s)", 30, "hardware")
      );
    }

    lines.push(
      makeLine("Project screws allowance", 1, "project", 200, "hardware")
    );
  }

  if (
    space.projectType === "Kitchen" &&
    space.includeWorktop &&
    settings.includeStone
  ) {
    const stone =
      findItem(catalogue, ["stone"]) ||
      findItem(catalogue, ["worktop"]);

    const stoneRun = cabinets
      .filter((cabinet) =>
        ["BC", "DC"].includes(baseType(cabinet.type))
      )
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    const stoneSheets = Math.ceil(stoneRun / 840);

    if (stoneSheets > 0) {
      lines.push(
        makeLine(
          "Stone worktop (approx. 180 × 280cm sheet)",
          stoneSheets,
          "sheet(s)",
          stone ? itemPrice(stone) : 3500,
          "worktop",
          "Three 60cm × 280cm strips; approx. 840cm total run per sheet"
        )
      );
    }
  }

  // Every selected accessory remains its own separate costing line.
  Object.entries(space.accessories).forEach(([id, quantity]) => {
    const item = catalogue.find(
      (catalogueItem) => catalogueItem.id === id
    );

    if (item && quantity > 0) {
      lines.push(
        makeLine(
          itemName(item),
          quantity,
          item.unit || "piece(s)",
          itemPrice(item),
          "accessory"
        )
      );
    }
  });

  const mainProjectCost = lines
    .filter((line) => line.group !== "accessory")
    .reduce(
      (total, line) => total + line.quantity * line.unitPrice,
      0
    );

  const accessoryTotal = lines
    .filter((line) => line.group === "accessory")
    .reduce(
      (total, line) => total + line.quantity * line.unitPrice,
      0
    );

  return {
    space,
    lines,
    mainProjectCost,
    accessoryTotal,
    layoutWarnings,
  };
}

function buildCustomerLines(
  sourceLines: CostLine[],
  adjustments: {
    labour?: number;
    transport?: number;
    service?: number;
    markup?: number;
    discount?: number;
  } = {}
): CostLine[] {
  // Materials must always appear first in the customer quotation.
  const groupOrder = [
    "materials",
    "hardware",
    "processing",
    "worktop",
    "glass",
    "glass-profile",
    "accessory",
  ];

  const result = [...sourceLines].sort((a, b) => {
    const aIndex = groupOrder.indexOf(a.group);
    const bIndex = groupOrder.indexOf(b.group);
    const safeA = aIndex === -1 ? groupOrder.length : aIndex;
    const safeB = bIndex === -1 ? groupOrder.length : bIndex;
    return safeA - safeB;
  });

  const additionalLines: Array<{
    description: string;
    amount: number;
    group: string;
  }> = [
    {
      description: "Labour and installation",
      amount: adjustments.labour || 0,
      group: "labour",
    },
    {
      description: "Transport",
      amount: adjustments.transport || 0,
      group: "transport",
    },
    {
      description: "Other services",
      amount: adjustments.service || 0,
      group: "service",
    },
    {
      description: "Markup",
      amount: adjustments.markup || 0,
      group: "markup",
    },
    {
      description: "Discount",
      amount: -(adjustments.discount || 0),
      group: "discount",
    },
  ];

  for (const item of additionalLines) {
    if (item.amount === 0) continue;

    result.push(
      makeLine(item.description, 1, "item", item.amount, item.group)
    );
  }

  return result;
}

const inputClass =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none focus:border-red-800";

const labelClass =
  "mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-600";

export default function PricingAndQuotationsPage() {
  const [catalogue, setCatalogue] = useState<CatalogueItem[]>([]);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [catalogueError, setCatalogueError] = useState("");
  const [spaces, setSpaces] = useState<Space[]>([defaultSpace()]);
  const [activeSpaceId, setActiveSpaceId] = useState("");

  const [tab, setTab] = useState<
    "project" | "layout" | "materials" | "costing" | "quotation" | "history"
  >("project");

  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [projectName, setProjectName] = useState("");
  const [projectLocation, setProjectLocation] = useState("");
  const [preparedBy, setPreparedBy] = useState("KBX Spatial Atelier");

  const [quotationNumber, setQuotationNumber] = useState(
    `KBX-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`
  );

  const [issueDate, setIssueDate] = useState(
    new Date().toISOString().slice(0, 10)
  );

  const [commencement, setCommencement] = useState("");
  const [duration, setDuration] = useState("");
  const [notes, setNotes] = useState("");

  const [labour, setLabour] = useState(0);
  const [transport, setTransport] = useState(0);
  const [otherService, setOtherService] = useState(0);
  const [markupPercent, setMarkupPercent] = useState(0);
  const [discountPercent, setDiscountPercent] = useState(0);

  const [includeStone, setIncludeStone] = useState(true);
  const [ledLength, setLedLength] = useState(0);
  const [ledStrip, setLedStrip] = useState(false);
  const [ledCase, setLedCase] = useState(false);
  const [ledCable, setLedCable] = useState(false);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [savedQuotations, setSavedQuotations] = useState<SavedQuotation[]>([]);
  const [savedQuotationsLoading, setSavedQuotationsLoading] = useState(false);
  const [savingQuotation, setSavingQuotation] = useState(false);
  const [currentQuotationId, setCurrentQuotationId] = useState<string | null>(null);
  const [currentQuotationVersion, setCurrentQuotationVersion] = useState(0);

  const activeSpace =
    spaces.find((space) => space.id === activeSpaceId) || spaces[0];

  useEffect(() => {
    if (!activeSpaceId && spaces[0]) {
      setActiveSpaceId(spaces[0].id);
    }
  }, [activeSpaceId, spaces]);

  useEffect(() => {
    let mounted = true;

    async function loadCatalogue() {
      setCatalogueLoading(true);
      setCatalogueError("");

      try {
        const response = await fetch("/api/admin/cabinetry-materials", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Unable to load material catalogue."
          );
        }

        const rows = Array.isArray(result)
          ? result
          : result.materials || result.data || result.items || [];

        if (mounted) {
          setCatalogue(
            rows.filter(
              (item: CatalogueItem) => item.is_active !== false
            )
          );
        }
      } catch (error) {
        if (mounted) {
          setCatalogueError(
            error instanceof Error
              ? error.message
              : "Unable to load material catalogue."
          );
        }
      } finally {
        if (mounted) setCatalogueLoading(false);
      }
    }

    loadCatalogue();

    return () => {
      mounted = false;
    };
  }, []);

  const loadSavedQuotations = useCallback(async () => {
    setSavedQuotationsLoading(true);
    try {
      const response = await fetch("/api/admin/quotations", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || "Unable to load saved quotations.");
      }
      setSavedQuotations(Array.isArray(result.quotations) ? result.quotations : []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load saved quotations.");
    } finally {
      setSavedQuotationsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSavedQuotations();
  }, [loadSavedQuotations]);

  const calculations = useMemo(
    () =>
      spaces.map((space, index) =>
        calculateSpace(space, catalogue, {
          includeStone,
          ledStrip,
          ledCase,
          ledCable,
          ledLength,
          includeProjectAllowances: index === 0,
        })
      ),
    [
      spaces,
      catalogue,
      includeStone,
      ledStrip,
      ledCase,
      ledCable,
      ledLength,
    ]
  );

  const mainTotal = calculations.reduce(
    (total, item) => total + item.mainProjectCost,
    0
  );

  const accessoryTotal = calculations.reduce(
    (total, item) => total + item.accessoryTotal,
    0
  );

  const contractBase = mainTotal + accessoryTotal;

  const markup =
    (contractBase * Math.max(0, markupPercent)) / 100;

  const discount =
    ((contractBase + markup) *
      Math.min(100, Math.max(0, discountPercent))) /
    100;

  const labourTotal = Math.max(0, labour);
  const transportTotal = Math.max(0, transport);
  const serviceTotal = Math.max(0, otherService);

  const grandTotal = Math.max(
    0,
    contractBase +
      markup -
      discount +
      labourTotal +
      transportTotal +
      serviceTotal
  );

  const updateSpace = useCallback(
    (id: string, update: (space: Space) => Space) => {
      setSpaces((current) =>
        current.map((space) =>
          space.id === id ? update(space) : space
        )
      );
    },
    []
  );

  const updateCabinet = (
    spaceId: string,
    cabinetId: string,
    updates: Partial<Cabinet>
  ) => {
    updateSpace(spaceId, (space) => ({
      ...space,
      cabinets: space.cabinets.map((cabinet) =>
        cabinet.id === cabinetId
          ? { ...cabinet, ...updates }
          : cabinet
      ),
    }));
  };

  const addSpace = () => {
    const space = defaultSpace(`Space ${spaces.length + 1}`);

    setSpaces((current) => [...current, space]);
    setActiveSpaceId(space.id);
    setTab("layout");
  };

  const removeSpace = (id: string) => {
    if (spaces.length === 1) {
      setMessage("A quotation must contain at least one space.");
      return;
    }

    const next = spaces.filter((space) => space.id !== id);

    setSpaces(next);

    if (activeSpaceId === id) {
      setActiveSpaceId(next[0].id);
    }
  };

  const addCabinet = (type: CabinetType, wallId?: string) => {
    if (!activeSpace) return;

    const cabinet = defaultCabinet(type, activeSpace, wallId);

    updateSpace(activeSpace.id, (space) => ({
      ...space,
      cabinets: [...space.cabinets, cabinet],
    }));
  };

  const addRemainingCabinet = (
    type: CabinetBaseType,
    wallId: string
  ) => {
    if (!activeSpace) return;

    const level =
      baseType(type) === "Loft"
        ? "loft"
        : isUpperType(type)
          ? "upper"
          : "floor";
    const remaining = getRemainingWidth(activeSpace, wallId, level);

    if (remaining <= 0) {
      setMessage(
        level === "loft"
          ? "There is no remaining Loft run after the TC allocation and existing Loft cabinets."
          : level === "upper"
            ? "There is no remaining WC run after the TC allocation and existing WC cabinets."
            : "There is no remaining floor length on this wall."
      );
      return;
    }

    const cabinet = defaultCabinet(type, activeSpace, wallId);

    cabinet.name =
      level === "loft"
        ? `Remaining Loft length – ${type}`
        : level === "upper"
          ? `Remaining WC length – ${type}`
          : `Remaining floor length – ${type}`;

    cabinet.width = remaining;
    cabinet.isRemaining = true;

    updateSpace(activeSpace.id, (space) => ({
      ...space,
      cabinets: [
        ...space.cabinets.filter((item) => {
          if (item.wallId !== wallId || !item.isRemaining) return true;

          const existingLevel =
            baseType(item.type) === "Loft"
              ? "loft"
              : isUpperType(item.type)
                ? "upper"
                : "floor";

          return existingLevel !== level;
        }),
        cabinet,
      ],
    }));

    setMessage(
      `${type} added using the exact remaining ${level} length of ${remaining.toFixed(1)}cm.`
    );
  };

  const addWall = () => {
    if (!activeSpace) return;

    updateSpace(activeSpace.id, (space) => ({
      ...space,
      walls: [
        ...space.walls,
        {
          id: uid(),
          name: `Wall ${space.walls.length + 1}`,
          length: 300,
          height: 270,
        },
      ],
    }));
  };

  const removeWall = (wallId: string) => {
    if (!activeSpace || activeSpace.walls.length === 1) {
      setMessage("Each space must have at least one wall.");
      return;
    }

    updateSpace(activeSpace.id, (space) => ({
      ...space,
      walls: space.walls.filter((wall) => wall.id !== wallId),
      cabinets: space.cabinets.map((cabinet) =>
        cabinet.wallId === wallId
          ? {
              ...cabinet,
              wallId: space.walls.find(
                (wall) => wall.id !== wallId
              )!.id,
              isRemaining: false,
            }
          : cabinet
      ),
    }));
  };

  const updateAccessory = (
    spaceId: string,
    id: string,
    quantity: number
  ) => {
    updateSpace(spaceId, (space) => {
      const accessories = { ...space.accessories };

      if (quantity <= 0) delete accessories[id];
      else accessories[id] = quantity;

      return { ...space, accessories };
    });
  };

  const boardItems = catalogue.filter((item) =>
    `${itemName(item)} ${item.thickness || ""}`
      .toLowerCase()
      .includes("18")
  );

  const backItems = catalogue.filter((item) =>
    `${itemName(item)} ${item.thickness || ""}`
      .toLowerCase()
      .includes("4mm")
  );

  const accessoryItems = catalogue.filter((item) => {
    const category = (item.category || "").toLowerCase();
    const name = itemName(item).toLowerCase();

    return (
      category.includes("access") ||
      category.includes("hardware") ||
      [
        "rack",
        "bin",
        "basket",
        "tray",
        "lazy susan",
        "sink",
        "pull",
        "pvc panel",
      ].some((term) => name.includes(term))
    );
  });

  const allDetailedLines: CostLine[] = calculations.flatMap(
    (calculation) => calculation.lines
  );

  const stoneTotal = allDetailedLines
    .filter((line) => line.group === "worktop")
    .reduce((total, line) => total + line.quantity * line.unitPrice, 0);

  const customerMainProjectAmount = Math.max(
    0,
    grandTotal - stoneTotal - accessoryTotal
  );

  // The client sees one consolidated main project amount, stone separately,
  // and each selected accessory individually. Internal lines remain detailed.
  const customerLines: KBXQuotationLine[] = [
    makeLine(
      "Main project cost — materials, hardware, fabrication and installation",
      1,
      "project",
      customerMainProjectAmount,
      "materials"
    ),
    ...(stoneTotal > 0
      ? [makeLine("Stone worktop supply", 1, "project", stoneTotal, "worktop")]
      : []),
    ...allDetailedLines.filter((line) => line.group === "accessory"),
  ];

  const customerGroupTotal = (groups: string[]) =>
    customerLines
      .filter((line) => groups.includes(line.group || ""))
      .reduce(
        (total, line) => total + line.quantity * line.unitPrice,
        0
      );

  const quotationData = (): KBXQuotationData => {
    const quotationSpaces: KBXQuotationSpace[] = calculations.map(
      (calculation) => {
        const wallDescription = calculation.space.walls
          .map(
            (wall) =>
              `${wall.name}: ${wall.length}cm length × ${wall.height}cm height`
          )
          .join("; ");

        const cabinetDescription = calculation.space.cabinets
          .map((cabinet) => {
            const wall = calculation.space.walls.find(
              (item) => item.id === cabinet.wallId
            );

            const width = effectiveCabinetWidth(
              calculation.space,
              cabinet
            );

            return `${cabinet.name} (${cabinet.type}) – ${width.toFixed(1)}W × ${cabinet.height}H × ${cabinet.depth}D cm, Qty ${cabinet.quantity}${isIsland(cabinet.type) ? " – Island" : ` – ${wall?.name || "Wall"}`}`;
          })
          .join("\n");

        const spaceNotes = [
          calculation.space.notes,
          `Wall specifications: ${wallDescription}`,
          `Cabinet specifications:\n${cabinetDescription}`,
        ]
          .filter(Boolean)
          .join("\n\n");

        const spaceCustomerLines = calculation.lines;

        const spaceMainTotal = calculation.mainProjectCost;

        const spaceSubtotal = spaceCustomerLines.reduce(
          (total, line) => total + line.quantity * line.unitPrice,
          0
        );

        return {
          id: calculation.space.id,
          name: calculation.space.name,
          projectType: calculation.space.projectType,
          lines: spaceCustomerLines,
          mainProjectCost: spaceMainTotal,
          markup: 0,
          discount: 0,
          accessoryTotal: calculation.accessoryTotal,
          labourTotal: 0,
          transportTotal: 0,
          serviceTotal: 0,
          subtotal: spaceSubtotal,
          grandTotal: spaceSubtotal,
          notes: spaceNotes,
        };
      }
    );

    return {
      quotationNumber,
      issueDate,
      clientName,
      clientPhone,
      clientEmail,
      projectName,
      projectType: spaces
        .map((space) => space.projectType)
        .join(", "),
      projectLocation,
      preparedBy,
      lines: customerLines,
      internalLines: buildCustomerLines(allDetailedLines, {
        labour: labourTotal,
        transport: transportTotal,
        service: serviceTotal,
        markup,
        discount,
      }),
      spaces: quotationSpaces,
      mainProjectCost: mainTotal,
      internalSubtotal:
        contractBase + markup + labourTotal + transportTotal + serviceTotal,
      subtotal: grandTotal,
      markup,
      discount,
      accessoryTotal,
      grandTotal,
      labourTotal,
      transportTotal,
      serviceTotal,
      notes,
      commencement,
      duration,
    };
  };

  const editorSnapshot = (): QuotationEditorSnapshot => ({
    spaces: JSON.parse(JSON.stringify(spaces)) as Space[],
    clientName,
    clientPhone,
    clientEmail,
    projectName,
    projectLocation,
    preparedBy,
    quotationNumber,
    issueDate,
    commencement,
    duration,
    notes,
    labour,
    transport,
    otherService,
    markupPercent,
    discountPercent,
    includeStone,
    ledLength,
    ledStrip,
    ledCase,
    ledCable,
  });

  const saveQuotation = async () => {
    if (!clientName.trim() || !projectName.trim()) {
      setMessage("Enter the client name and project name before saving.");
      setTab("project");
      return;
    }

    setSavingQuotation(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/quotations", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: currentQuotationId,
          quotationNumber,
          clientName,
          clientPhone,
          clientEmail,
          projectName,
          projectType: spaces.map((space) => space.projectType).join(", "),
          projectLocation,
          grandTotal,
          payload: editorSnapshot(),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result?.success || !result?.quotation?.id) {
        throw new Error(result?.error || "Unable to save quotation.");
      }
      setCurrentQuotationId(result.quotation.id);
      setCurrentQuotationVersion(Number(result.quotation.current_version || 1));
      setQuotationNumber(result.quotation.quotation_number || quotationNumber);
      setMessage(`Quotation saved. Version ${result.quotation.current_version || 1} is now recorded.`);
      await loadSavedQuotations();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save quotation.");
    } finally {
      setSavingQuotation(false);
    }
  };

  const openSavedQuotation = async (id: string) => {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/quotations?id=${encodeURIComponent(id)}`, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || !result?.success || !result?.quotation?.payload) {
        throw new Error(result?.error || "Unable to open saved quotation.");
      }
      const payload = result.quotation.payload as QuotationEditorSnapshot;
      setSpaces(payload.spaces || [defaultSpace()]);
      setActiveSpaceId(payload.spaces?.[0]?.id || "");
      setClientName(payload.clientName || "");
      setClientPhone(payload.clientPhone || "");
      setClientEmail(payload.clientEmail || "");
      setProjectName(payload.projectName || "");
      setProjectLocation(payload.projectLocation || "");
      setPreparedBy(payload.preparedBy || "KBX Spatial Atelier");
      setQuotationNumber(payload.quotationNumber || result.quotation.quotation_number || "");
      setIssueDate(payload.issueDate || new Date().toISOString().slice(0, 10));
      setCommencement(payload.commencement || "");
      setDuration(payload.duration || "");
      setNotes(payload.notes || "");
      setLabour(Number(payload.labour || 0));
      setTransport(Number(payload.transport || 0));
      setOtherService(Number(payload.otherService || 0));
      setMarkupPercent(Number(payload.markupPercent || 0));
      setDiscountPercent(Number(payload.discountPercent || 0));
      setIncludeStone(payload.includeStone !== false);
      setLedLength(Number(payload.ledLength || 0));
      setLedStrip(Boolean(payload.ledStrip));
      setLedCase(Boolean(payload.ledCase));
      setLedCable(Boolean(payload.ledCable));
      setCurrentQuotationId(result.quotation.id);
      setCurrentQuotationVersion(Number(result.quotation.current_version || 1));
      setTab("project");
      setMessage(`Opened ${result.quotation.quotation_number}. You are editing version ${result.quotation.current_version || 1}; saving will create a new version.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to open saved quotation.");
    } finally {
      setBusy(false);
    }
  };

  const startNewQuotation = () => {
    const nextSpace = defaultSpace();
    setSpaces([nextSpace]);
    setActiveSpaceId(nextSpace.id);
    setClientName("");
    setClientPhone("");
    setClientEmail("");
    setProjectName("");
    setProjectLocation("");
    setPreparedBy("KBX Spatial Atelier");
    setQuotationNumber(`KBX-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`);
    setIssueDate(new Date().toISOString().slice(0, 10));
    setCommencement("");
    setDuration("");
    setNotes("");
    setLabour(0);
    setTransport(0);
    setOtherService(0);
    setMarkupPercent(0);
    setDiscountPercent(0);
    setIncludeStone(true);
    setLedLength(0);
    setLedStrip(false);
    setLedCase(false);
    setLedCable(false);
    setCurrentQuotationId(null);
    setCurrentQuotationVersion(0);
    setTab("project");
    setMessage("New quotation started.");
  };

  const generatePdf = async (type: "customer" | "internal") => {
    if (!clientName.trim()) {
      setMessage("Enter the client's name before generating a PDF.");
      setTab("project");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const data = quotationData();

      if (type === "customer") {
        await generateCustomerQuotationPdf(data);
      } else {
        await generateInternalCostingPdf(data);
      }

      setMessage(
        type === "customer"
          ? "Customer quotation PDF generated."
          : "Internal costing PDF generated."
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to generate PDF."
      );
    } finally {
      setBusy(false);
    }
  };

  const tabs = [
    ["project", "Project details"],
    ["layout", "Space & cabinets"],
    ["materials", "Materials & accessories"],
    ["costing", "Internal costing"],
    ["quotation", "Quotation"],
    ["history", "Saved quotations"],
  ] as const;

  const tabIndex = tabs.findIndex(([key]) => key === tab);

  const goNext = () =>
    setTab(tabs[Math.min(tabs.length - 1, tabIndex + 1)][0]);

  const goBack = () =>
    setTab(tabs[Math.max(0, tabIndex - 1)][0]);

  const wallUsage = (wall: Wall) => {
    if (!activeSpace) {
      return {
        floor: 0,
        upper: 0,
        loft: 0,
        upperAvailable: wall.length,
        remaining: wall.length,
      };
    }

    const assigned = activeSpace.cabinets.filter(
      (cabinet) =>
        !isIsland(cabinet.type) &&
        cabinet.wallId === wall.id
    );

    const floor = assigned
      .filter(
        (cabinet) =>
          isFloorType(cabinet.type) && !cabinet.isRemaining
      )
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    const tc = assigned
      .filter(
        (cabinet) =>
          baseType(cabinet.type) === "TC" &&
          !cabinet.isRemaining
      )
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    const upper = assigned
      .filter(
        (cabinet) =>
          baseType(cabinet.type) === "WC" && !cabinet.isRemaining
      )
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    const loft = assigned
      .filter(
        (cabinet) =>
          baseType(cabinet.type) === "Loft" && !cabinet.isRemaining
      )
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    return {
      floor,
      upper,
      loft,
      upperAvailable: Math.max(0, wall.length - tc),
      remaining: Math.max(0, wall.length - floor),
    };
  };

  /**
   * Cabinet cards are rendered first.
   * The add-cabinet controls are rendered underneath them,
   * so they remain below the existing cabinets when scrolling.
   */
  const renderCabinetCard = (
    cabinet: Cabinet,
    index: number
  ) => {
    const displayedWidth = effectiveCabinetWidth(
      activeSpace,
      cabinet
    );

    return (
      <div
        key={cabinet.id}
        className={`rounded-xl border p-4 ${
          cabinet.isRemaining
            ? "border-dashed border-red-300 bg-red-50/40"
            : "bg-white"
        }`}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded bg-neutral-900 px-2 py-1 text-xs font-bold text-white">
              {cabinet.type}
            </span>

            <input
              className="border-b bg-transparent px-1 py-1 text-sm font-semibold"
              value={cabinet.name}
              onChange={(event) =>
                updateCabinet(activeSpace.id, cabinet.id, {
                  name: event.target.value,
                })
              }
            />

            {cabinet.isRemaining && (
              <span className="rounded bg-red-100 px-2 py-1 text-xs font-semibold text-red-800">
                Remaining length · {displayedWidth.toFixed(1)}cm
              </span>
            )}

            <span className="text-xs text-neutral-400">
              Cabinet {index + 1}
            </span>
          </div>

          <button
            onClick={() =>
              updateSpace(activeSpace.id, (space) => ({
                ...space,
                cabinets: space.cabinets.filter(
                  (item) => item.id !== cabinet.id
                ),
              }))
            }
            className="text-xs text-red-700"
          >
            Remove
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-4 lg:grid-cols-5">
          <label>
            <span className={labelClass}>Width (cm)</span>
            <input
              className={inputClass}
              type="number"
              min="0"
              value={
                cabinet.isRemaining
                  ? Number(displayedWidth.toFixed(1))
                  : cabinet.width
              }
              readOnly={cabinet.isRemaining}
              onChange={(event) =>
                updateCabinet(activeSpace.id, cabinet.id, {
                  width: num(event.target.value),
                })
              }
            />
          </label>

          {(
            [
              ["Height (cm)", "height"],
              ["Depth (cm)", "depth"],
              ["Quantity", "quantity"],
              ["Wooden doors", "doors"],
              ["Glass doors", "glassDoors"],
              ["Drawers", "drawers"],
              ["Shelves", "shelves"],
              ["Aluminium corners", "aluminiumCorners"],
            ] as const
          ).filter(([, key]) => {
            const type = baseType(cabinet.type);
            if (type === "DC" && ["doors", "glassDoors", "shelves"].includes(key)) return false;
            if (["BC", "DC"].includes(type) && key === "glassDoors") return false;
            return true;
          }).map(([label, key]) => (
            <label key={key}>
              <span className={labelClass}>{label}</span>
              <input
                className={inputClass}
                type="number"
                min="0"
                value={cabinet[key]}
                onChange={(event) =>
                  updateCabinet(activeSpace.id, cabinet.id, {
                    [key]: num(event.target.value),
                  })
                }
              />
            </label>
          ))}
        </div>

        {!isIsland(cabinet.type) && (
          <label className="mt-3 block max-w-xs">
            <span className={labelClass}>Assigned wall</span>
            <select
              className={inputClass}
              value={cabinet.wallId}
              onChange={(event) =>
                updateCabinet(activeSpace.id, cabinet.id, {
                  wallId: event.target.value,
                  isRemaining: false,
                })
              }
            >
              {activeSpace.walls.map((wall) => (
                <option key={wall.id} value={wall.id}>
                  {wall.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label>
            <span className={labelClass}>Board colour / finish</span>
            <input
              className={inputClass}
              value={cabinet.colour}
              placeholder="e.g. Matte white, walnut, ash grey"
              onChange={(event) =>
                updateCabinet(activeSpace.id, cabinet.id, {
                  colour: event.target.value,
                })
              }
            />
          </label>

          {baseType(cabinet.type) === "DC" && (
            <label>
              <span className={labelClass}>Drawer rail type</span>
              <select
                className={inputClass}
                value={cabinet.drawerRail}
                onChange={(event) =>
                  updateCabinet(activeSpace.id, cabinet.id, {
                    drawerRail: event.target.value as DrawerRail,
                  })
                }
              >
                <option value="undermount">
                  Undermount – GH₵230
                </option>
                <option value="push">
                  Push-to-open – GH₵60
                </option>
                <option value="standard">
                  Normal – GH₵50
                </option>
              </select>
            </label>
          )}

          {(
            [
              ["Carcass board", "materialId", boardItems],
              ["Door / front board", "doorMaterialId", boardItems],
              ["Back panel", "backMaterialId", backItems],
            ] as const
          ).map(([label, key, items]) => (
            <label key={key}>
              <span className={labelClass}>{label}</span>
              <select
                className={inputClass}
                value={cabinet[key]}
                onChange={(event) =>
                  updateCabinet(activeSpace.id, cabinet.id, {
                    [key]: event.target.value,
                  })
                }
              >
                <option value="">Use space default</option>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {itemName(item)} – {money(itemPrice(item))}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </div>
    );
  };

  return (
    <main className="min-h-screen bg-neutral-100 px-4 py-6 text-neutral-900 md:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col justify-between gap-4 border-b border-neutral-300 pb-5 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-red-800">
              KBX Spatial Atelier
            </p>
            <h1 className="mt-2 text-2xl font-bold md:text-3xl">
              Pricing & Quotations
            </h1>
            <p className="mt-1 text-sm text-neutral-500">
              Cabinetry estimation, internal costing and client quotations.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={startNewQuotation}
              className="rounded-lg border bg-white px-4 py-2.5 text-sm font-semibold"
            >
              New quotation
            </button>
            <button
              onClick={() => setTab("history")}
              className="rounded-lg border bg-white px-4 py-2.5 text-sm font-semibold"
            >
              Saved quotations
            </button>
            <button
              onClick={saveQuotation}
              disabled={savingQuotation || busy}
              className="rounded-lg bg-red-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {savingQuotation ? "Saving…" : currentQuotationId ? `Save revision${currentQuotationVersion ? ` (v${currentQuotationVersion + 1})` : ""}` : "Save quotation"}
            </button>
            <button
              onClick={addSpace}
              className="rounded-lg bg-red-800 px-4 py-2.5 text-sm font-semibold text-white"
            >
              + Add space
            </button>

            <button
              onClick={() => generatePdf("internal")}
              disabled={busy}
              className="rounded-lg border bg-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              Internal costing PDF
            </button>

            <button
              onClick={() => generatePdf("customer")}
              disabled={busy}
              className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              Customer quotation PDF
            </button>
          </div>
        </header>

        {message && (
          <div className="rounded-lg border bg-white px-4 py-3 text-sm">
            {message}
          </div>
        )}

        {catalogueError && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
            Catalogue could not be loaded: {catalogueError}
          </div>
        )}

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Spaces", String(spaces.length)],
            ["Main project cost", money(mainTotal)],
            ["Accessories", money(accessoryTotal)],
            ["Quotation total", money(grandTotal)],
          ].map(([label, value], index) => (
            <div
              key={label}
              className={`rounded-xl border p-4 ${
                index === 3
                  ? "bg-neutral-900 text-white"
                  : "bg-white"
              }`}
            >
              <p
                className={`text-xs font-semibold uppercase ${
                  index === 3
                    ? "text-neutral-300"
                    : "text-neutral-500"
                }`}
              >
                {label}
              </p>
              <p className="mt-2 text-xl font-bold">{value}</p>
            </div>
          ))}
        </section>

        <section className="rounded-xl border bg-white p-4">
          <h2 className="mb-3 text-sm font-bold uppercase">
            Contract spaces
          </h2>

          <div className="flex flex-wrap gap-2">
            {spaces.map((space) => (
              <div
                key={space.id}
                className={`flex overflow-hidden rounded-lg border ${
                  activeSpace?.id === space.id
                    ? "border-red-800 bg-red-50"
                    : ""
                }`}
              >
                <button
                  onClick={() => setActiveSpaceId(space.id)}
                  className="px-3 py-2 text-sm font-semibold"
                >
                  {space.name}
                </button>

                <button
                  onClick={() => removeSpace(space.id)}
                  className="border-l px-2 text-neutral-500"
                  aria-label={`Remove ${space.name}`}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </section>

        <nav className="flex gap-1 overflow-x-auto rounded-xl border bg-white p-1">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`shrink-0 rounded-lg px-4 py-3 text-sm font-semibold ${
                tab === key
                  ? "bg-neutral-900 text-white"
                  : "text-neutral-600 hover:bg-neutral-100"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {tab === "history" && (
          <section className="rounded-xl border bg-white p-5">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Saved quotations</h2>
                <p className="mt-1 text-sm text-neutral-500">Open a previous quotation to restore its full estimator data and continue editing. Each save creates a new version.</p>
              </div>
              <button onClick={loadSavedQuotations} disabled={savedQuotationsLoading} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50">
                {savedQuotationsLoading ? "Refreshing…" : "Refresh list"}
              </button>
            </div>
            {savedQuotationsLoading ? (
              <p className="py-8 text-center text-sm text-neutral-500">Loading saved quotations…</p>
            ) : savedQuotations.length === 0 ? (
              <div className="rounded-lg border border-dashed p-8 text-center text-sm text-neutral-500">No saved quotations yet. Create a quotation and select Save quotation.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="bg-neutral-100 text-xs uppercase"><tr><th className="p-3">Reference</th><th className="p-3">Client</th><th className="p-3">Project</th><th className="p-3 text-right">Total</th><th className="p-3">Version</th><th className="p-3">Updated</th><th className="p-3">Action</th></tr></thead>
                  <tbody>
                    {savedQuotations.map((quote) => (
                      <tr key={quote.id} className="border-b">
                        <td className="p-3 font-semibold">{quote.quotation_number}</td>
                        <td className="p-3">{quote.client_name}</td>
                        <td className="p-3">{quote.project_name}</td>
                        <td className="p-3 text-right font-semibold">{money(Number(quote.grand_total || 0))}</td>
                        <td className="p-3">v{quote.current_version || 1}</td>
                        <td className="p-3">{quote.updated_at ? new Date(quote.updated_at).toLocaleDateString("en-GB") : "—"}</td>
                        <td className="p-3"><button onClick={() => openSavedQuotation(quote.id)} disabled={busy} className="rounded-lg bg-neutral-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Open & edit</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {tab === "project" && (
          <section className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">
                Client information
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                {(
                  [
                    ["Client name *", clientName, setClientName],
                    ["Phone number", clientPhone, setClientPhone],
                    ["Email address", clientEmail, setClientEmail],
                    ["Project name", projectName, setProjectName],
                    ["Project location", projectLocation, setProjectLocation],
                    ["Prepared by", preparedBy, setPreparedBy],
                  ] as const
                ).map(([label, value, setter]) => (
                  <label key={label}>
                    <span className={labelClass}>{label}</span>
                    <input
                      className={inputClass}
                      value={value}
                      onChange={(event) => setter(event.target.value)}
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-xl border bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">
                Quotation information
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  <span className={labelClass}>Quotation number</span>
                  <input
                    className={inputClass}
                    value={quotationNumber}
                    onChange={(event) =>
                      setQuotationNumber(event.target.value)
                    }
                  />
                </label>

                <label>
                  <span className={labelClass}>Issue date</span>
                  <input
                    className={inputClass}
                    type="date"
                    value={issueDate}
                    onChange={(event) =>
                      setIssueDate(event.target.value)
                    }
                  />
                </label>

                <label>
                  <span className={labelClass}>
                    Expected commencement
                  </span>
                  <input
                    className={inputClass}
                    value={commencement}
                    onChange={(event) =>
                      setCommencement(event.target.value)
                    }
                  />
                </label>

                <label>
                  <span className={labelClass}>Estimated duration</span>
                  <input
                    className={inputClass}
                    value={duration}
                    onChange={(event) =>
                      setDuration(event.target.value)
                    }
                  />
                </label>
              </div>

              <label className="mt-4 block">
                <span className={labelClass}>Quotation notes</span>
                <textarea
                  className={inputClass}
                  rows={4}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </label>
            </div>

            {activeSpace && (
              <div className="rounded-xl border bg-white p-5 lg:col-span-2">
                <h2 className="mb-4 text-lg font-bold">
                  Current space configuration
                </h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label>
                    <span className={labelClass}>Space name</span>
                    <input
                      className={inputClass}
                      value={activeSpace.name}
                      onChange={(event) =>
                        updateSpace(activeSpace.id, (space) => ({
                          ...space,
                          name: event.target.value,
                        }))
                      }
                    />
                  </label>

                  <label>
                    <span className={labelClass}>Project type</span>
                    <select
                      className={inputClass}
                      value={activeSpace.projectType}
                      onChange={(event) =>
                        updateSpace(activeSpace.id, (space) => ({
                          ...space,
                          projectType: event.target.value as ProjectType,
                        }))
                      }
                    >
                      {(
                        [
                          "Kitchen",
                          "Wardrobe",
                          "TV Unit",
                          "Bed",
                          "Full Interior",
                        ] as ProjectType[]
                      ).map((type) => (
                        <option key={type}>{type}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            )}
          </section>
        )}

        {tab === "layout" && activeSpace && (
          <section className="space-y-5">
            <div className="rounded-xl border bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">
                    {activeSpace.name} – cabinet layout
                  </h2>
                  <p className="text-sm text-neutral-500">
                    All dimensions are in centimetres. Each wall has its own
                    cabinet division. Board requirements are consolidated
                    across the space by material and colour.
                  </p>
                </div>

                <button
                  onClick={addWall}
                  className="rounded-lg bg-red-800 px-3 py-2 text-xs font-bold text-white"
                >
                  + Add wall
                </button>
              </div>

              <div className="mt-5 space-y-5">
                {activeSpace.walls.map((wall) => {
                  const usage = wallUsage(wall);

                  const wallCabinets = activeSpace.cabinets
                    .filter(
                      (cabinet) =>
                        !isIsland(cabinet.type) &&
                        cabinet.wallId === wall.id
                    )
                    .sort((a, b) => {
                      if (a.isRemaining && !b.isRemaining) return 1;
                      if (!a.isRemaining && b.isRemaining) return -1;
                      return 0;
                    });

                  const upperExceeded =
                    usage.upper > usage.upperAvailable + 0.001 ||
                    usage.loft > usage.upperAvailable + 0.001;

                  const floorExceeded =
                    usage.floor > wall.length + 0.001;

                  return (
                    <div
                      key={wall.id}
                      className="rounded-xl border p-4"
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <input
                          className="border-b px-1 py-1 font-semibold"
                          value={wall.name}
                          onChange={(event) =>
                            updateSpace(activeSpace.id, (space) => ({
                              ...space,
                              walls: space.walls.map((item) =>
                                item.id === wall.id
                                  ? {
                                      ...item,
                                      name: event.target.value,
                                    }
                                  : item
                              ),
                            }))
                          }
                        />

                        <button
                          onClick={() => removeWall(wall.id)}
                          className="text-xs text-red-700"
                        >
                          Remove wall
                        </button>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <label>
                          <span className={labelClass}>
                            Wall length (cm)
                          </span>
                          <input
                            className={inputClass}
                            type="number"
                            min="0"
                            value={wall.length}
                            onChange={(event) =>
                              updateSpace(activeSpace.id, (space) => ({
                                ...space,
                                walls: space.walls.map((item) =>
                                  item.id === wall.id
                                    ? {
                                        ...item,
                                        length: num(event.target.value),
                                      }
                                    : item
                                ),
                              }))
                            }
                          />
                        </label>

                        <label>
                          <span className={labelClass}>
                            Wall height (cm)
                          </span>
                          <input
                            className={inputClass}
                            type="number"
                            min="0"
                            value={wall.height}
                            onChange={(event) =>
                              updateSpace(activeSpace.id, (space) => ({
                                ...space,
                                walls: space.walls.map((item) =>
                                  item.id === wall.id
                                    ? {
                                        ...item,
                                        height: num(event.target.value),
                                      }
                                    : item
                                ),
                              }))
                            }
                          />
                        </label>
                      </div>

                      <div className="mt-4 space-y-3">
                        <h3 className="text-sm font-bold">
                          {wall.name} cabinet divisions
                        </h3>

                        {wallCabinets.length === 0 && (
                          <p className="rounded-lg bg-neutral-50 p-3 text-sm text-neutral-500">
                            No cabinets assigned to this wall yet.
                          </p>
                        )}

                        {wallCabinets.map((cabinet, index) =>
                          renderCabinetCard(cabinet, index)
                        )}
                      </div>

                      <div
                        className={`mt-4 rounded-lg p-3 text-sm ${
                          floorExceeded || upperExceeded
                            ? "border border-red-300 bg-red-50 text-red-900"
                            : "bg-green-50 text-green-900"
                        }`}
                      >
                        <strong>
                          {wall.name} remaining floor length:
                        </strong>{" "}
                        {usage.remaining.toFixed(1)}cm

                        <span className="block text-xs">
                          Floor allocation: {usage.floor.toFixed(1)}cm of{" "}
                          {wall.length}cm
                        </span>

                        <span className="block text-xs">
                          Upper space after TC:{" "}
                          {usage.upperAvailable.toFixed(1)}cm
                        </span>

                        <span className="block text-xs">
                          WC allocated: {usage.upper.toFixed(1)}cm
                        </span>
                        <span className="block text-xs">
                          Loft allocated independently: {usage.loft.toFixed(1)}cm
                        </span>

                        {floorExceeded && (
                          <p className="mt-2 font-semibold text-red-800">
                            Warning: Floor cabinets exceed this wall&apos;s available length.
                          </p>
                        )}

                        {upperExceeded && (
                          <p className="mt-2 font-semibold text-red-800">
                            Warning: WC or Loft cabinets exceed their own
                            available horizontal run after TC. Loft has a
                            separate run and may align above WC.
                          </p>
                        )}
                      </div>

                      {/* Add controls remain below the existing cabinet cards. */}
                      <div className="mt-5 border-t pt-4">
                        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                          Add another cabinet to {wall.name}
                        </p>

                        <div className="flex flex-wrap gap-2">
                          {(
                            ["BC", "DC", "WC", "TC", "Loft"] as CabinetBaseType[]
                          ).map((type) => (
                            <button
                              key={type}
                              onClick={() => addCabinet(type, wall.id)}
                              className="rounded-lg border px-3 py-2 text-xs font-bold"
                            >
                              + {type}
                            </button>
                          ))}
                        </div>

                        <div className="mt-3 rounded-lg border border-dashed p-3">
                          <label className="block max-w-sm">
                            <span className={labelClass}>
                              Add exact remaining length as
                            </span>
                            <select
                              className={inputClass}
                              defaultValue=""
                              onChange={(event) => {
                                if (event.target.value) {
                                  addRemainingCabinet(
                                    event.target.value as CabinetBaseType,
                                    wall.id
                                  );
                                }
                                event.target.value = "";
                              }}
                            >
                              <option value="">Select cabinet type</option>
                              {(
                                ["BC", "DC", "WC", "TC", "Loft"] as CabinetBaseType[]
                              ).map((type) => (
                                <option key={type} value={type}>
                                  Remaining length as {type}
                                </option>
                              ))}
                            </select>
                          </label>

                          <p className="mt-2 text-xs text-neutral-500">
                            BC, DC and TC use the remaining floor length.
                            WC and Loft each use an independent horizontal
                            run; Loft can align above WC. TC is deducted from
                            both available runs.
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 rounded-xl border border-dashed p-4">
                <h3 className="mb-2 font-bold">Island cabinets</h3>
                <p className="mb-3 text-xs text-neutral-500">
                  Island cabinets do not occupy wall length. Their base
                  run is included in the worktop calculation.
                </p>

                <div className="mt-4 space-y-4">
                  {activeSpace.cabinets
                    .filter((cabinet) => isIsland(cabinet.type))
                    .map((cabinet, index) =>
                      renderCabinetCard(cabinet, index)
                    )}
                </div>

                <div className="mt-5 border-t pt-4">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    Add another island cabinet
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        "IslandBC",
                        "IslandDC",
                        "IslandWC",
                        "IslandTC",
                        "IslandLoft",
                      ] as CabinetType[]
                    ).map((type) => (
                      <button
                        key={type}
                        onClick={() => addCabinet(type)}
                        className="rounded-lg border px-3 py-2 text-xs font-bold"
                      >
                        + {type}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {calculations
                .find((item) => item.space.id === activeSpace.id)
                ?.layoutWarnings.map((warning) => (
                  <p
                    key={warning}
                    className="mt-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-900"
                  >
                    {warning}
                  </p>
                ))}
            </div>

            <div className="rounded-xl border bg-white p-5">
              <h3 className="font-bold">Worktop and space notes</h3>

              <label className="mt-3 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={activeSpace.includeWorktop}
                  onChange={(event) =>
                    updateSpace(activeSpace.id, (space) => ({
                      ...space,
                      includeWorktop: event.target.checked,
                    }))
                  }
                />
                Include stone worktop for this space
              </label>

              <label className="mt-4 block">
                <span className={labelClass}>
                  Space-specific notes
                </span>
                <textarea
                  className={inputClass}
                  rows={3}
                  value={activeSpace.notes}
                  onChange={(event) =>
                    updateSpace(activeSpace.id, (space) => ({
                      ...space,
                      notes: event.target.value,
                    }))
                  }
                  placeholder="Enter special fabrication, installation, appliance, sink, hob, lighting or other space requirements."
                />
              </label>
            </div>
          </section>
        )}

        {tab === "materials" && activeSpace && (
          <section className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">
                Default materials – {activeSpace.name}
              </h2>

              {catalogueLoading && (
                <p className="text-sm text-neutral-500">
                  Loading catalogue…
                </p>
              )}

              {(
                [
                  ["18mm carcass board", "carcassMaterialId", boardItems],
                  [
                    "18mm door / drawer front board",
                    "doorMaterialId",
                    boardItems,
                  ],
                  ["4mm back panel", "backMaterialId", backItems],
                ] as const
              ).map(([label, key, items]) => (
                <label className="mb-4 block" key={key}>
                  <span className={labelClass}>{label}</span>
                  <select
                    className={inputClass}
                    value={activeSpace[key]}
                    onChange={(event) =>
                      updateSpace(activeSpace.id, (space) => ({
                        ...space,
                        [key]: event.target.value,
                      }))
                    }
                  >
                    <option value="">Select material</option>
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {itemName(item)} – {money(itemPrice(item))}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            <div className="rounded-xl border bg-white p-5">
              <h2 className="mb-2 text-lg font-bold">
                Accessories – {activeSpace.name}
              </h2>

              <p className="mb-4 text-xs text-neutral-500">
                Only selected accessories are included in the quotation.
                Fabrication hardware is calculated separately.
              </p>

              <div className="max-h-[520px] space-y-2 overflow-y-auto">
                {accessoryItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-lg border p-3"
                  >
                    <div>
                      <p className="text-sm font-semibold">
                        {itemName(item)}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {money(itemPrice(item))} / {item.unit || "item"}
                      </p>
                    </div>

                    <input
                      className={`${inputClass} max-w-24 text-right`}
                      type="number"
                      min="0"
                      value={activeSpace.accessories[item.id] || 0}
                      onChange={(event) =>
                        updateAccessory(
                          activeSpace.id,
                          item.id,
                          num(event.target.value)
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border bg-white p-5 lg:col-span-2">
              <h2 className="mb-4 font-bold">Lighting options</h2>

              <p className="mb-3 text-xs text-neutral-500">
                Each component is priced per 3 metres. Select any
                combination required for the installation.
              </p>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="flex items-center gap-2 rounded-lg border p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={ledStrip}
                    onChange={(event) =>
                      setLedStrip(event.target.checked)
                    }
                  />
                  LED light strip – GH₵80 / 3m
                </label>

                <label className="flex items-center gap-2 rounded-lg border p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={ledCase}
                    onChange={(event) =>
                      setLedCase(event.target.checked)
                    }
                  />
                  LED strip case – GH₵80 / 3m
                </label>

                <label className="flex items-center gap-2 rounded-lg border p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={ledCable}
                    onChange={(event) =>
                      setLedCable(event.target.checked)
                    }
                  />
                  LED cable – GH₵30 / 3m
                </label>
              </div>

              <label className="mt-4 block max-w-xs">
                <span className={labelClass}>
                  Required LED installation length (metres)
                </span>
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  value={ledLength}
                  onChange={(event) =>
                    setLedLength(num(event.target.value))
                  }
                />
              </label>

              <p className="mt-2 text-xs text-neutral-500">
                The quantity is rounded up to complete 3m lengths.
                These project-wide lighting items are charged once.
              </p>
            </div>
          </section>
        )}

        {tab === "costing" && (
          <section className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {(
                [
                  ["Labour and installation", labour, setLabour],
                  ["Transport", transport, setTransport],
                  ["Other services", otherService, setOtherService],
                  ["Markup (%) – internal", markupPercent, setMarkupPercent],
                  ["Discount (%)", discountPercent, setDiscountPercent],
                ] as const
              ).map(([label, value, setter]) => (
                <label
                  key={label}
                  className="rounded-xl border bg-white p-4"
                >
                  <span className={labelClass}>{label}</span>
                  <input
                    className={inputClass}
                    type="number"
                    min="0"
                    value={value}
                    onChange={(event) =>
                      setter(num(event.target.value))
                    }
                  />
                </label>
              ))}
            </div>

            <label className="flex items-center gap-2 rounded-xl border bg-white p-4 text-sm">
              <input
                type="checkbox"
                checked={includeStone}
                onChange={(event) =>
                  setIncludeStone(event.target.checked)
                }
              />
              Include stone worktop where enabled
            </label>

            <div className="rounded-xl border bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">
                Detailed costing by space
              </h2>

              {calculations.map((calculation) => (
                <div key={calculation.space.id} className="mb-7">
                  <div className="mb-2 flex justify-between">
                    <h3 className="font-bold">
                      {calculation.space.name}
                    </h3>

                    <strong>
                      {money(
                        calculation.mainProjectCost +
                          calculation.accessoryTotal
                      )}
                    </strong>
                  </div>

                  <p className="mb-3 text-xs text-neutral-500">
                    {calculation.space.walls
                      .map(
                        (wall) =>
                          `${wall.name}: ${wall.length} × ${wall.height}cm`
                      )
                      .join(" · ")}
                  </p>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[650px] text-left text-sm">
                      <thead className="bg-neutral-100 text-xs uppercase">
                        <tr>
                          <th className="p-2">Description</th>
                          <th className="p-2 text-right">Qty</th>
                          <th className="p-2 text-right">Unit price</th>
                          <th className="p-2 text-right">Total</th>
                        </tr>
                      </thead>

                      <tbody>
                        {calculation.lines.map((item) => (
                          <tr key={item.id} className="border-b">
                            <td className="p-2">
                              {item.description}
                              <span className="block text-xs text-neutral-400">
                                {item.group} {item.dimensions || ""}
                              </span>
                            </td>

                            <td className="p-2 text-right">
                              {item.quantity} {item.unit}
                            </td>

                            <td className="p-2 text-right">
                              {money(item.unitPrice)}
                            </td>

                            <td className="p-2 text-right font-semibold">
                              {money(item.quantity * item.unitPrice)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}

              <div className="ml-auto max-w-md space-y-2 border-t pt-4 text-sm">
                <p className="flex justify-between">
                  Materials, hardware, glass and fabrication
                  <strong>{money(mainTotal)}</strong>
                </p>

                <p className="flex justify-between">
                  Accessories <strong>{money(accessoryTotal)}</strong>
                </p>

                <p className="flex justify-between">
                  Markup <strong>{money(markup)}</strong>
                </p>

                <p className="flex justify-between">
                  Discount <strong>- {money(discount)}</strong>
                </p>

                <p className="flex justify-between">
                  Labour and installation
                  <strong>{money(labourTotal)}</strong>
                </p>

                <p className="flex justify-between">
                  Transport <strong>{money(transportTotal)}</strong>
                </p>

                <p className="flex justify-between">
                  Other services <strong>{money(serviceTotal)}</strong>
                </p>

                <p className="flex justify-between border-t pt-3 text-lg font-bold">
                  Contract total <strong>{money(grandTotal)}</strong>
                </p>
              </div>
            </div>
          </section>
        )}

        {tab === "quotation" && (
          <section className="rounded-xl border bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-red-800">
                  KBX Spatial Atelier
                </p>

                <h2 className="mt-2 text-xl font-bold">
                  Customer quotation preview
                </h2>

                <p className="text-sm text-neutral-500">
                  {quotationNumber} · {issueDate}
                </p>
              </div>

              <button
                onClick={() => generatePdf("customer")}
                disabled={busy}
                className="rounded-lg bg-red-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                Generate final quotation PDF
              </button>
            </div>

            <div className="my-5 grid gap-3 border-y py-4 sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase text-neutral-500">
                  Prepared for
                </p>
                <p className="font-semibold">
                  {clientName || "Client name"}
                </p>
                <p className="text-sm">{clientPhone}</p>
                <p className="text-sm">{clientEmail}</p>
              </div>

              <div>
                <p className="text-xs uppercase text-neutral-500">
                  Project
                </p>
                <p className="font-semibold">
                  {projectName || "Project name"}
                </p>
                <p className="text-sm">{projectLocation}</p>
              </div>
            </div>

            {calculations.map((calculation) => (
              <div key={calculation.space.id} className="mb-5">
                <h3 className="mb-2 font-bold">
                  {calculation.space.name}
                </h3>

                <p className="mb-2 text-xs text-neutral-500">
                  {calculation.space.walls
                    .map(
                      (wall) =>
                        `${wall.name}: ${wall.length}cm long × ${wall.height}cm high`
                    )
                    .join(" · ")}
                </p>
              </div>
            ))}

            <div className="mb-5 overflow-x-auto">
              <h3 className="mb-2 font-bold">Quotation items</h3>

              <table className="w-full min-w-[550px] text-sm">
                <thead className="bg-neutral-100 text-xs uppercase">
                  <tr>
                    <th className="p-2 text-left">Description</th>
                    <th className="p-2 text-right">Qty</th>
                    <th className="p-2 text-right">Unit price</th>
                    <th className="p-2 text-right">Amount</th>
                  </tr>
                </thead>

                <tbody>
                  {customerLines.map((item) => (
                    <tr key={item.id} className="border-b">
                      <td className="p-2">
                        {item.description}
                      </td>

                      <td className="p-2 text-right">
                        {item.quantity} {item.unit}
                      </td>

                      <td className="p-2 text-right">
                        {money(item.unitPrice)}
                      </td>

                      <td className="p-2 text-right">
                        {money(item.quantity * item.unitPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="ml-auto max-w-md space-y-2 border-t pt-4 text-sm">
              <p className="flex justify-between">
                Main project cost
                <strong>{money(customerGroupTotal(["materials"]))}</strong>
              </p>

              {stoneTotal > 0 && (
                <p className="flex justify-between">
                  Stone worktop
                  <strong>{money(customerGroupTotal(["worktop"]))}</strong>
                </p>
              )}

              {customerLines.filter((line) => line.group === "accessory").map((line) => (
                <p key={line.id} className="flex justify-between gap-4">
                  <span>{line.description} ({line.quantity} {line.unit})</span>
                  <strong>{money(line.quantity * line.unitPrice)}</strong>
                </p>
              ))}

              <p className="flex justify-between border-t pt-3 text-lg font-bold">
                Grand total <strong>{money(grandTotal)}</strong>
              </p>
            </div>

            {notes && (
              <div className="mt-5 rounded-lg bg-neutral-50 p-4">
                <h3 className="font-bold">Notes</h3>
                <p className="whitespace-pre-wrap text-sm">{notes}</p>
              </div>
            )}

            <div className="mt-5 grid gap-4 border-t pt-4 sm:grid-cols-2">
              <p className="text-sm">
                <span className="block text-xs uppercase text-neutral-500">
                  Expected commencement
                </span>
                {commencement || "To be agreed"}
              </p>

              <p className="text-sm">
                <span className="block text-xs uppercase text-neutral-500">
                  Estimated duration
                </span>
                {duration || "To be agreed"}
              </p>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                onClick={() => generatePdf("internal")}
                disabled={busy}
                className="rounded-lg border px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                Generate internal costing PDF
              </button>

              <button
                onClick={() => generatePdf("customer")}
                disabled={busy}
                className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                Generate customer quotation PDF
              </button>
            </div>
          </section>
        )}

        <div className="flex items-center justify-between rounded-xl border bg-white p-4">
          <button
            onClick={goBack}
            disabled={tabIndex === 0}
            className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-40"
          >
            Back
          </button>

          <span className="text-xs text-neutral-500">
            Step {tabIndex + 1} of {tabs.length}
          </span>

          <button
            onClick={goNext}
            disabled={tabIndex === tabs.length - 1}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            Continue
          </button>
        </div>

        <p className="text-xs text-neutral-500">
          Board nesting consolidates panels by selected material and
          specified colour across all walls in the space. Drawer boxes
          include 18mm sides, internal front and back, plus 4mm bottoms.
          Saw kerf, grain direction and workshop-specific cutting
          constraints are not included. Worktop estimation assumes 840cm
          of 60cm-deep strips per sheet. Aluminium glass profile is
          calculated using the complete cabinet frame perimeter for each
          glass cabinet.
        </p>
      </div>
    </main>
  );
}
