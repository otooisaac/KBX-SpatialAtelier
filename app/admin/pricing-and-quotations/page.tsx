
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  generateCustomerQuotationPdf,
  generateInternalCostingPdf,
  type KBXQuotationData,
  type KBXQuotationLine,
  type KBXQuotationSpace,
} from "@/app/lib/kbx-quotation-pdf";

type ProjectType = "Kitchen" | "Wardrobe" | "TV Unit" | "Bed" | "Door" | "Full Interior";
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
  hingesPerDoor: number;
  drawers: number;
  shelves: number;
  materialId: string;
  doorMaterialId: string;
  backMaterialId: string;
  drawerRail: DrawerRail;
  aluminiumCorners: number;
  colour: string;
  isRemaining?: boolean;
  /** Kitchen lofts can be width-linked to a specific WC cabinet. */
  linkedCabinetId?: string;
};

type FabricationPanel = {
  id: string;
  component: string;
  materialId: string;
  width: number;
  height: number;
  quantity: number;
  colour: string;
  exposedEdgeCm?: number;
};

type AdditionalMaterial = {
  id: string;
  catalogueId: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
};

type DoorSpec = {
  width: number;
  height: number;
  quantity: number;
  /** Retained for compatibility with older saved estimator state; door hardware now comes from the catalogue. */
  hingesPerDoor: number;
  hingeMaterialId: string;
  handleMaterialId: string;
  leafConstruction: "36mm" | "40mm";
  leafBackMaterialId: string;
  leafMaterialId?: string;
  architraveWidth: number;
  architraveThickness: number;
  architraveUnitPrice: number;
  slidingDoor: boolean;
  slidingSets: number;
};

type ArchitraveSection = {
  id: string;
  faceWidth: number;
  length: number;
  quantity: number;
  thickness: number;
  /** Optional catalogue board: when selected, architraves are included in sheet nesting and cut lists. */
  materialId?: string;
  /** Used only when no board type is selected. */
  unitPricePerMetre: number;
};

type WardrobeBox = {
  id: string;
  wallId: string;
  width: number;
  height: number;
  depth: number;
  quantity: number;
  doors: number;
  glassDoors: number;
  hingesPerDoor: number;
  shelves: number;
  hangerRails: number;
  drawerCaseEnabled: boolean;
  drawerCaseHeight: number;
  drawerCaseDrawers: number;
  drawerCaseMaterialId?: string;
  drawerRail: DrawerRail;
  /** Optional internal shelf division creating a 50cm top compartment within this box height. */
  topCompartment50Enabled?: boolean;
  loftEnabled: boolean;
  loftHeight: number;
  loftDoors: number;
  loftGlassDoors: number;
  loftHingesPerDoor: number;
  materialId: string;
  doorMaterialId: string;
  backMaterialId: string;
};
type TvComponent = {
  id: string;
  wallId: string;
  name: string;
  kind: "Tall unit" | "TV console" | "Backdrop" | "Fluted panel" | "Floating shelf" | "Stone worktop";
  width: number;
  height: number;
  depth: number;
  quantity: number;
  divisions: number;
  panelWidth: number;
  panelLength: number;
  panelUnitPrice: number;
  hingesPerDoor: number;
  drawers: number;
  doors: number;
  glassDoors: number;
  shelves: number;
  drawerRail: DrawerRail;
  doubleThickness: boolean;
  ledEnabled: boolean;
  ledLength: number;
  materialId: string;
  doorMaterialId: string;
  backMaterialId: string;
  colour?: string;
};
type BedSpec = {
  width: number;
  length: number;
  frameHeight: number;
  headboardHeight: number;
  frameThickness: 18 | 36;
  slatThickness: 18 | 36;
  slatMaterialId: string;
  frameMaterialId?: string;
  headboardMaterialId?: string;
  headboardThickness: 18 | 36;
  slatWidth: number;
  slatSpacing: number;
  centreRail: boolean;
  supportLegs: number;
  frameLegs?: number;
  bedsideDrawers: number;
  bedsideWidth: number;
  bedsideHeight: number;
  bedsideDepth: number;
  wallCladding: boolean;
  wallCladdingWidth: number;
  wallCladdingHeight: number;
  wallCladdingMaterial: "wood" | "pvc";
  wallCladdingMaterialId: string;
  wallCladdingPvcQuantity: number;
  frameFastenerMaterialId: string;
  frameFastenerQuantity: number;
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
  fabricationPanels: FabricationPanel[];
  additionalMaterials: AdditionalMaterial[];
  door: DoorSpec;
  architraves: ArchitraveSection[];
  wardrobeBoxes: WardrobeBox[];
  tvComponents: TvComponent[];
  bed: BedSpec;
};

type CostLine = KBXQuotationLine & { group: string };

type SpaceCalculation = {
  space: Space;
  lines: CostLine[];
  mainProjectCost: number;
  accessoryTotal: number;
  layoutWarnings: string[];
  /** Exact panel cut schedule used by the stock-sheet nesting calculation. */
  cutList: FabricationPanel[];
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

const GLASS_SHEET_40_X_240_PRICE = 350;

const findGlassSheet = (items: CatalogueItem[]) => {
  const stockPattern = /40\s*(?:x|×|by)\s*240|240\s*(?:x|×|by)\s*40/i;
  const usableItems = items.filter((item) => {
    const searchable = `${itemName(item)} ${item.category || ""} ${item.dimensions || ""} ${item.unit || ""}`.toLowerCase();
    return !/profile|extrusion|channel|handle|aluminium|aluminum/.test(searchable);
  });

  // Prefer an exact stock-size entry, even when the catalogue's category/name
  // is abbreviated and does not explicitly contain the word "glass".
  const exactStock = usableItems.find((item) =>
    stockPattern.test(`${itemName(item)} ${item.dimensions || ""}`)
  );
  if (exactStock) return exactStock;

  const glassItems = usableItems.filter((item) =>
    /glass/.test(`${itemName(item)} ${item.category || ""} ${item.dimensions || ""}`.toLowerCase())
  );
  const pricedSheet = [...glassItems, ...usableItems.filter((item) => !glassItems.includes(item))]
    .find((item) =>
      Math.abs(itemPrice(item) - GLASS_SHEET_40_X_240_PRICE) < 0.001 &&
      /sheet/.test((item.unit || "sheet").toLowerCase())
    );
  if (pricedSheet) return pricedSheet;

  const singleGlassSheet = glassItems.find((item) => /sheet/.test((item.unit || "").toLowerCase()));
  if (singleGlassSheet) return singleGlassSheet;
  if (glassItems.length === 1) return glassItems[0];
  return undefined;
};

const findGlassProfile = (items: CatalogueItem[]) =>
  items.find((item) => {
    const searchable = `${itemName(item)} ${item.category || ""} ${item.dimensions || ""}`.toLowerCase();
    return /aluminium|aluminum/.test(searchable) && /glass/.test(searchable) && /profile/.test(searchable);
  });

const isIsland = (type: CabinetType) => type.startsWith("Island");

const baseType = (type: CabinetType): CabinetBaseType =>
  type.replace("Island", "") as CabinetBaseType;

const isFloorType = (type: CabinetType) =>
  ["BC", "DC", "TC"].includes(baseType(type));

/**
 * Estimate the vertical envelope of a kitchen wall arrangement.
 * Floor units + a 55cm working gap + WC + loft are stacked; a tall cabinet
 * (TC) is checked as its own full-height element.
 */
function getKitchenWallHeightUsage(wall: Wall, cabinets: Cabinet[]) {
  const assigned = cabinets.filter(
    (cabinet) => cabinet.wallId === wall.id && !cabinet.isRemaining && !isIsland(cabinet.type)
  );
  const maxHeight = (types: string[]) => assigned
    .filter((cabinet) => types.includes(baseType(cabinet.type)))
    .reduce((max, cabinet) => Math.max(max, num(cabinet.height)), 0);

  const floorHeight = maxHeight(["BC", "DC"]);
  const tallHeight = maxHeight(["TC"]);
  const upperHeight = maxHeight(["WC"]);
  const loftHeight = maxHeight(["Loft"]);
  const upperStack = upperHeight > 0 || loftHeight > 0
    ? (floorHeight > 0 ? floorHeight + 55 : 0) + upperHeight + loftHeight
    : floorHeight;
  const used = Math.max(tallHeight, upperStack);

  return {
    used,
    remaining: Math.max(0, wall.height - used),
    exceeded: used > wall.height + 0.001,
  };
}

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
    Loft: 30,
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
    hingesPerDoor: 2,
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
    fabricationPanels: [],
    additionalMaterials: [],
    door: { width: 90, height: 210, quantity: 1, hingesPerDoor: 3, hingeMaterialId: "", handleMaterialId: "", leafConstruction: "36mm", leafBackMaterialId: "", leafMaterialId: "",
      architraveWidth: 7, architraveThickness: 18, architraveUnitPrice: 0,
      slidingDoor: false, slidingSets: 0 },
    architraves: [
      { id: uid(), faceWidth: 7, length: 210, quantity: 2, thickness: 18, materialId: "", unitPricePerMetre: 0 },
      { id: uid(), faceWidth: 7, length: 90, quantity: 1, thickness: 18, materialId: "", unitPricePerMetre: 0 },
    ],
    wardrobeBoxes: [],
    tvComponents: [],
    bed: { width: 160, length: 200, frameHeight: 35, headboardHeight: 110,
      frameThickness: 18, slatThickness: 18, slatMaterialId: "", frameMaterialId: "", headboardMaterialId: "", headboardThickness: 36,
      slatWidth: 8, slatSpacing: 6, centreRail: true, supportLegs: 4, frameLegs: 4,
      bedsideDrawers: 0, bedsideWidth: 45, bedsideHeight: 45, bedsideDepth: 40,
      wallCladding: false, wallCladdingWidth: 300, wallCladdingHeight: 240, wallCladdingMaterial: "wood",
      wallCladdingMaterialId: "", wallCladdingPvcQuantity: 0,
      frameFastenerMaterialId: "", frameFastenerQuantity: 4 },
  };

  space.cabinets = [defaultCabinet("BC", space, wall.id)];
  return space;
};

/**
 * Calculate the remaining width for a wall cabinet.
 * A remaining cabinet is excluded from the calculation so its width
 * automatically adjusts whenever other cabinets are added or edited.
 */
function getRemainingWidth(
  space: Space,
  wallId: string,
  level: "floor" | "wc" | "loft",
  excludeCabinetId?: string
) {
  const wall = space.walls.find((item) => item.id === wallId);
  if (!wall) return 0;

  const assigned = space.cabinets.filter(
    (cabinet) =>
      cabinet.wallId === wallId &&
      cabinet.id !== excludeCabinetId &&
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

  const upperType = level === "loft" ? "Loft" : "WC";
  const upperRun = assigned
    .filter((cabinet) => baseType(cabinet.type) === upperType)
    .reduce(
      (total, cabinet) => total + cabinet.width * cabinet.quantity,
      0
    );

  // WC and Loft are separate vertical levels. Each may use the full
  // upper run remaining after tall cabinets (TC) are accounted for.
  return Math.max(0, wall.length - tcRun - upperRun);
}

function effectiveCabinetWidth(space: Space, cabinet: Cabinet) {
  if (baseType(cabinet.type) === "Loft" && cabinet.linkedCabinetId) {
    const linkedUpper = space.cabinets.find(
      (item) => item.id === cabinet.linkedCabinetId && baseType(item.type) === "WC" && item.wallId === cabinet.wallId
    );
    if (linkedUpper) return linkedUpper.width;
    return getRemainingWidth(space, cabinet.wallId, "loft", cabinet.id);
  }

  if (!cabinet.isRemaining) return cabinet.width;

  return getRemainingWidth(
    space,
    cabinet.wallId,
    baseType(cabinet.type) === "Loft"
      ? "loft"
      : baseType(cabinet.type) === "WC"
        ? "wc"
        : "floor"
  );
}

function effectiveCabinetQuantity(space: Space, cabinet: Cabinet) {
  if (baseType(cabinet.type) === "Loft" && cabinet.linkedCabinetId) {
    const linkedUpper = space.cabinets.find(
      (item) => item.id === cabinet.linkedCabinetId && baseType(item.type) === "WC" && item.wallId === cabinet.wallId
    );
    if (linkedUpper) return Math.max(1, Math.floor(num(linkedUpper.quantity, 1)));
  }
  return Math.max(1, Math.floor(num(cabinet.quantity, 1)));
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

  return cm
    ? { width: Number(cm[1]), height: Number(cm[2]) }
    : { width: 244, height: 122 };
};

function boardThicknessCm(item: CatalogueItem | undefined, fallback = 1.8) {
  const raw = `${item?.thickness ?? ""} ${item ? itemName(item) : ""}`;
  const mm = raw.match(/(\d+(?:\.\d+)?)\s*mm/i);
  if (mm) return Math.max(0.1, Number(mm[1]) / 10);
  const cm = raw.match(/(\d+(?:\.\d+)?)\s*cm/i);
  if (cm) return Math.max(0.1, Number(cm[1]));
  return fallback;
}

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
 * Best-short-side-fit decreasing guillotine sheet nesting.
 * Dimensions are centimetres. A 10mm perimeter trim is removed from each
 * stock sheet edge and a 4mm cut allowance is reserved for each panel.
 * Rotation is allowed because the material catalogue does not currently store
 * grain direction. This is a planning estimate; confirm grain direction,
 * trimming and the workshop saw kerf before issuing a final cutting ticket.
 */
function countSheets(
  rectangles: Array<{ w: number; h: number }>,
  rawSheetWidth: number,
  rawSheetHeight: number,
  trim = 1,
  kerf = 0.4
): { sheets: number; unplaceable: Array<{ w: number; h: number }> } {
  const sheetWidth = rawSheetWidth - trim * 2;
  const sheetHeight = rawSheetHeight - trim * 2;
  type Piece = { w: number; h: number; originalW: number; originalH: number };
  type FreeRect = { x: number; y: number; w: number; h: number };
  type Sheet = { free: FreeRect[] };
  type SortStrategy = "area" | "long-side" | "short-side" | "perimeter" | "width" | "height";
  type FitStrategy = "best-area" | "best-short-side" | "best-long-side";
  type SplitStrategy = "vertical-first" | "horizontal-first";

  if (sheetWidth <= 0 || sheetHeight <= 0 || rectangles.length === 0) {
    return { sheets: 0, unplaceable: rectangles.filter((part) => part.w > 0 && part.h > 0) };
  }

  const sortStrategies: SortStrategy[] = ["area", "long-side", "short-side", "perimeter", "width", "height"];
  const fitStrategies: FitStrategy[] = ["best-area", "best-short-side", "best-long-side"];
  const splitStrategies: SplitStrategy[] = ["vertical-first", "horizontal-first"];

  const pack = (sortStrategy: SortStrategy, fitStrategy: FitStrategy, splitStrategy: SplitStrategy) => {
    const pieces: Piece[] = rectangles
      .filter((piece) => piece.w > 0 && piece.h > 0)
      .map((piece) => ({
        // Reserve one blade kerf on each part's right/top cut edge. This is
        // conservative for edge pieces and avoids under-counting saw waste.
        w: piece.w + kerf,
        h: piece.h + kerf,
        originalW: piece.w,
        originalH: piece.h,
      }));

    const sortKey = (piece: Piece) => {
      if (sortStrategy === "long-side") return Math.max(piece.w, piece.h);
      if (sortStrategy === "short-side") return Math.min(piece.w, piece.h);
      if (sortStrategy === "perimeter") return 2 * (piece.w + piece.h);
      if (sortStrategy === "width") return piece.w;
      if (sortStrategy === "height") return piece.h;
      return piece.w * piece.h;
    };
    pieces.sort((a, b) =>
      sortKey(b) - sortKey(a) ||
      Math.max(b.w, b.h) - Math.max(a.w, a.h) ||
      Math.min(b.w, b.h) - Math.min(a.w, a.h)
    );

    const sheets: Sheet[] = [];
    const unplaceable: Array<{ w: number; h: number }> = [];
    const orientationsFor = (piece: Piece) => [
      { w: piece.w, h: piece.h },
      { w: piece.h, h: piece.w },
    ].filter((orientation, index, all) =>
      all.findIndex((candidate) =>
        Math.abs(candidate.w - orientation.w) < 0.001 &&
        Math.abs(candidate.h - orientation.h) < 0.001
      ) === index
    );

    const placementScore = (free: FreeRect, placed: { w: number; h: number }) => {
      const dw = Math.max(0, free.w - placed.w);
      const dh = Math.max(0, free.h - placed.h);
      const area = dw * dh;
      const short = Math.min(dw, dh);
      const long = Math.max(dw, dh);
      if (fitStrategy === "best-area") return [area, short, long];
      if (fitStrategy === "best-long-side") return [long, short, area];
      return [short, long, area];
    };

    const compareScores = (a: number[], b: number[]) => {
      for (let index = 0; index < Math.max(a.length, b.length); index++) {
        const delta = (a[index] ?? 0) - (b[index] ?? 0);
        if (Math.abs(delta) > 0.001) return delta;
      }
      return 0;
    };

    const pruneFreeRects = (freeRects: FreeRect[]) => {
      const clean = freeRects.filter((rect) => rect.w > 0.1 && rect.h > 0.1);
      return clean.filter((rect, index) => !clean.some((other, otherIndex) => {
        if (index === otherIndex) return false;
        const contained =
          other.x <= rect.x + 0.001 &&
          other.y <= rect.y + 0.001 &&
          other.x + other.w >= rect.x + rect.w - 0.001 &&
          other.y + other.h >= rect.y + rect.h - 0.001;
        return contained && (
          other.w > rect.w + 0.001 ||
          other.h > rect.h + 0.001 ||
          other.x < rect.x - 0.001 ||
          other.y < rect.y - 0.001
        );
      }));
    };

    const splitFreeRect = (free: FreeRect, placed: { w: number; h: number }) => {
      const right = free.w - placed.w;
      const top = free.h - placed.h;
      if (splitStrategy === "vertical-first") {
        return pruneFreeRects([
          ...(right > 0.1 ? [{ x: free.x + placed.w, y: free.y, w: right, h: free.h }] : []),
          ...(top > 0.1 ? [{ x: free.x, y: free.y + placed.h, w: placed.w, h: top }] : []),
        ]);
      }
      return pruneFreeRects([
        ...(right > 0.1 ? [{ x: free.x + placed.w, y: free.y, w: right, h: placed.h }] : []),
        ...(top > 0.1 ? [{ x: free.x, y: free.y + placed.h, w: free.w, h: top }] : []),
      ]);
    };

    for (const piece of pieces) {
      const orientations = orientationsFor(piece).filter((orientation) =>
        orientation.w <= sheetWidth + 0.001 && orientation.h <= sheetHeight + 0.001
      );
      if (!orientations.length) {
        unplaceable.push({ w: piece.originalW, h: piece.originalH });
        continue;
      }

      let best: {
        sheetIndex: number;
        freeIndex: number;
        orientation: { w: number; h: number };
        score: number[];
      } | null = null;

      for (let sheetIndex = 0; sheetIndex < sheets.length; sheetIndex++) {
        for (let freeIndex = 0; freeIndex < sheets[sheetIndex].free.length; freeIndex++) {
          const free = sheets[sheetIndex].free[freeIndex];
          for (const orientation of orientations) {
            if (orientation.w > free.w + 0.001 || orientation.h > free.h + 0.001) continue;
            const score = placementScore(free, orientation);
            if (!best || compareScores(score, best.score) < 0) {
              best = { sheetIndex, freeIndex, orientation, score };
            }
          }
        }
      }

      if (!best) {
        const newSheet: Sheet = { free: [{ x: 0, y: 0, w: sheetWidth, h: sheetHeight }] };
        sheets.push(newSheet);
        const free = newSheet.free[0];
        let first: { orientation: { w: number; h: number }; score: number[] } | null = null;
        for (const orientation of orientations) {
          const score = placementScore(free, orientation);
          if (!first || compareScores(score, first.score) < 0) first = { orientation, score };
        }
        best = {
          sheetIndex: sheets.length - 1,
          freeIndex: 0,
          orientation: first!.orientation,
          score: first!.score,
        };
      }

      const sheet = sheets[best.sheetIndex];
      const free = sheet.free.splice(best.freeIndex, 1)[0];
      sheet.free.push(...splitFreeRect(free, best.orientation));
    }

    const fragmentation = sheets.reduce((sum, sheet) => sum + sheet.free.length, 0);
    return { sheets: sheets.length, unplaceable, fragmentation };
  };

  const candidates = sortStrategies.flatMap((sortStrategy) =>
    fitStrategies.flatMap((fitStrategy) =>
      splitStrategies.map((splitStrategy) => pack(sortStrategy, fitStrategy, splitStrategy))
    )
  );
  candidates.sort((a, b) =>
    a.unplaceable.length - b.unplaceable.length ||
    a.sheets - b.sheets ||
    a.fragmentation - b.fragmentation
  );
  const best = candidates[0];
  return best
    ? { sheets: best.sheets, unplaceable: best.unplaceable }
    : { sheets: 0, unplaceable: [] };
}

type SpaceCapacityMetric = { label: string; used: number; total: number; unit: string };

function getSpaceCapacityMetrics(space: Space, wall: Wall): SpaceCapacityMetric[] {
  const oneDecimal = (value: number) => Math.max(0, num(value));

  if (space.projectType === "Kitchen") {
    const assigned = space.cabinets
      .filter((cabinet) => cabinet.wallId === wall.id && !isIsland(cabinet.type) && !cabinet.isRemaining)
      .map((cabinet) => ({
        ...cabinet,
        width: effectiveCabinetWidth(space, cabinet),
        quantity: effectiveCabinetQuantity(space, cabinet),
      }));
    const runFor = (types: CabinetBaseType[]) => assigned
      .filter((cabinet) => types.includes(baseType(cabinet.type)))
      .reduce((sum, cabinet) => sum + cabinet.width * cabinet.quantity, 0);
    const tallRun = runFor(["TC"]);
    const height = getKitchenWallHeightUsage(wall, space.cabinets);
    return [
      { label: "Floor cabinet run", used: runFor(["BC", "DC"]), total: wall.length, unit: "cm" },
      { label: "Tall cabinet run", used: tallRun, total: wall.length, unit: "cm" },
      { label: "Wall cabinet run (WC)", used: runFor(["WC"]), total: Math.max(0, wall.length - tallRun), unit: "cm" },
      { label: "Loft cabinet run", used: runFor(["Loft"]), total: Math.max(0, wall.length - tallRun), unit: "cm" },
      { label: "Vertical cabinet arrangement", used: height.used, total: wall.height, unit: "cm" },
    ];
  }

  if (space.projectType === "Wardrobe") {
    const boxes = space.wardrobeBoxes.filter((box) => box.wallId === wall.id);
    const width = boxes.reduce((sum, box) => sum + oneDecimal(box.width) * Math.max(1, Math.floor(num(box.quantity, 1))), 0);
    const height = boxes.reduce((max, box) => Math.max(max, oneDecimal(box.height) + (box.loftEnabled ? oneDecimal(box.loftHeight) : 0)), 0);
    return [
      { label: "Wardrobe width", used: width, total: wall.length, unit: "cm" },
      { label: "Wardrobe + loft height", used: height, total: wall.height, unit: "cm" },
    ];
  }

  if (space.projectType === "TV Unit") {
    const components = space.tvComponents.filter((component) => component.wallId === wall.id);
    const primaryRun = components
      .filter((component) => ["Tall unit", "TV console"].includes(component.kind))
      .reduce((sum, component) => sum + oneDecimal(component.width) * Math.max(1, Math.floor(num(component.quantity, 1))), 0);
    const widestOverlay = components
      .filter((component) => !["Tall unit", "TV console"].includes(component.kind))
      .reduce((max, component) => Math.max(max, oneDecimal(component.width)), 0);
    const tallestComponent = components.reduce((max, component) => Math.max(max, oneDecimal(component.height)), 0);
    return [
      { label: "Tall unit + TV console run", used: primaryRun, total: wall.length, unit: "cm" },
      { label: "Widest separate shelf / backdrop / panel", used: widestOverlay, total: wall.length, unit: "cm" },
      { label: "Maximum component height", used: tallestComponent, total: wall.height, unit: "cm" },
    ];
  }

  if (space.projectType === "Bed" && space.walls[0]?.id === wall.id) {
    const bed = space.bed;
    const installedWidth = Math.max(bed.width, bed.wallCladding ? bed.wallCladdingWidth : 0);
    const installedHeight = Math.max(bed.frameHeight, bed.headboardHeight, bed.wallCladding ? bed.wallCladdingHeight : 0);
    return [
      { label: "Bed / wall-cladding width", used: installedWidth, total: wall.length, unit: "cm" },
      { label: "Frame / headboard / cladding height", used: installedHeight, total: wall.height, unit: "cm" },
    ];
  }

  if (space.projectType === "Door" && space.walls[0]?.id === wall.id) {
    const totalDoorWidth = oneDecimal(space.door.width) * Math.max(1, Math.floor(num(space.door.quantity, 1)));
    return [
      { label: "Total door leaf run", used: totalDoorWidth, total: wall.length, unit: "cm" },
      { label: "Door leaf height", used: oneDecimal(space.door.height), total: wall.height, unit: "cm" },
    ];
  }

  return [];
}


function exposedEdgeLengthCm(component: string, width: number, height: number): number {
  const name = component.toLowerCase();
  // Door and drawer fronts are exposed on all four edges.
  if (/door leaf|door front|wooden door|drawer front|headboard panel/.test(name)) return 2 * (width + height);
  if (/floating shelf/.test(name)) return width + 2 * height;
  // Back panels and concealed horizontal faces are not edge-banded.
  if (/back panel|drawer box bottom|bottom panel|top panel|top and bottom|top\/base|base panel|stretcher/.test(name)) return 0;
  // Shelves and horizontal divisions are exposed only at their front edge.
  if (/shelf|shelves|horizontal division|drawer box front and back/.test(name)) return width;
  // Vertical carcass sides / dividers expose their front edge only.
  if (/side panel|vertical division|partition|divider/.test(name)) return height;
  // Bed rails/slats: only the outward-facing long edge is exposed after assembly.
  if (/bed frame side rails|bed frame head and foot rails|support slats|centre support rail/.test(name)) return width;
  // Decorative wall panels have visible perimeter unless their installation is flush to a wall.
  if (/backdrop|wall cladding|architrave/.test(name)) return 2 * (width + height);
  // For an unclassified user-entered panel, do not assume hidden edges are exposed.
  return 0;
}

function generatedProjectPanels(space: Space, catalogue: CatalogueItem[]): FabricationPanel[] {
  const panels: FabricationPanel[] = [];
  const add = (component: string, materialId: string, width: number, height: number, quantity = 1, colour = "", edgeLayerMultiplier = 1) => {
    if (width > 0 && height > 0 && quantity > 0 && materialId) {
      panels.push({ id: uid(), component, materialId, width, height, quantity, colour, exposedEdgeCm: exposedEdgeLengthCm(component, width, height) / Math.max(1, edgeLayerMultiplier) });
    }
  };
  const addWallCovering = (component: string, materialId: string, width: number, height: number, quantity = 1, colour = "") => {
    if (!materialId || width <= 0 || height <= 0 || quantity <= 0) return;
    const material = catalogue.find(item => item.id === materialId);
    const stock = parseBoardDimensions(material?.dimensions);
    // Leave the same 10mm edge trim and 4mm saw allowance used by countSheets.
    const maxW = Math.max(1, stock.width - 2 - 0.4);
    const maxH = Math.max(1, stock.height - 2 - 0.4);
    for (let unit = 0; unit < quantity; unit++) {
      for (let y = 0; y < height; y += maxH) {
        for (let x = 0; x < width; x += maxW) {
          add(component, materialId, Math.min(maxW, width - x), Math.min(maxH, height - y), 1, colour);
        }
      }
    }
  };

  if (space.projectType === "Wardrobe") {
    (space.wardrobeBoxes || []).forEach((box, index) => {
      const tag = `Wardrobe box ${index + 1}`;
      const quantity = Math.max(1, Math.floor(num(box.quantity, 1)));
      const carcassItem = catalogue.find(item => item.id === (box.materialId || space.carcassMaterialId));
      const backItem = catalogue.find(item => item.id === (box.backMaterialId || space.backMaterialId));
      const thickness = boardThicknessCm(carcassItem, 1.8);
      const backThickness = boardThicknessCm(backItem, 0.4);
      const internalW = Math.max(0, box.width - 2 * thickness);
      // Overall depth includes an 18mm front and the selected rear panel.
      const carcassDepth = Math.max(0, box.depth - 1.8 - backThickness);
      const bodyHeight = Math.max(0, box.height);
      const carcassId = box.materialId || space.carcassMaterialId;
      const doorId = box.doorMaterialId || space.doorMaterialId || carcassId;
      const backId = box.backMaterialId || space.backMaterialId;

      // Standard carcass: two full-height sides, a top, a bottom and shelves.
      add(`${tag} carcass side panels`, carcassId, carcassDepth, bodyHeight, 2 * quantity);
      add(`${tag} carcass top and bottom`, carcassId, internalW, carcassDepth, 2 * quantity);
      add(`${tag} internal shelves`, carcassId, Math.max(0, internalW - 0.2), Math.max(0, carcassDepth - 2), box.shelves * quantity);
      // One horizontal divider 50cm below the top; it stays inside the existing box height.
      if (box.topCompartment50Enabled && bodyHeight > 50) {
        add(`${tag} 50cm top-compartment horizontal divider`, carcassId, Math.max(0, internalW - 0.2), Math.max(0, carcassDepth - 2), quantity);
      }
      add(`${tag} back panel`, backId, box.width, bodyHeight, quantity);
      const mainDoorCount = Math.max(0, box.doors + box.glassDoors);
      const doorWidth = box.width / Math.max(1, mainDoorCount);
      add(`${tag} wooden door fronts`, doorId, Math.max(0, doorWidth - 0.3), bodyHeight, box.doors * quantity);

      // A drawer case is a separate insert, dimensioned to the wardrobe's clear internal width.
      if (box.drawerCaseEnabled && box.drawerCaseHeight > 0 && box.drawerCaseDrawers > 0) {
        const availableDrawerHeight = Math.max(0, box.height);
        const caseHeight = Math.min(availableDrawerHeight, box.drawerCaseHeight);
        const caseWidth = internalW;
        const caseDepth = Math.max(0, carcassDepth - 4);
        const drawerCaseBoardId = box.drawerCaseMaterialId || carcassId;
        const drawerCount = Math.max(1, Math.floor(box.drawerCaseDrawers));
        // Equal drawer-front openings share the entered case height, with a 4mm
        // reveal between fronts and at the top/bottom of the opening.
        const drawerFrontGap = 0.4;
        const drawerFrontHeight = Math.max(0, (caseHeight - drawerFrontGap * (drawerCount + 1)) / drawerCount);
        // Drawer width is the case clear internal width less the 21mm runner
        // clearance on each side. The drawer box front/back fit between sides.
        const drawerCaseClearWidth = Math.max(0, caseWidth - 2 * thickness);
        const drawerBoxWidth = Math.max(0, drawerCaseClearWidth - 4.2);
        const drawerBoxDepth = Math.max(0, caseDepth - 5);
        const drawerSideHeight = Math.max(8, drawerFrontHeight - 4);
        add(`${tag} drawer case outer sides`, drawerCaseBoardId, caseDepth, caseHeight, 2 * quantity);
        add(`${tag} drawer case top and base`, drawerCaseBoardId, Math.max(0, caseWidth - 2 * thickness), caseDepth, 2 * quantity);
        add(`${tag} drawer case back panel`, backId, caseWidth, caseHeight, quantity);
        add(`${tag} drawer case drawer fronts`, doorId, Math.max(0, caseWidth - 0.4), drawerFrontHeight, drawerCount * quantity);
        add(`${tag} drawer box sides`, drawerCaseBoardId, drawerBoxDepth, drawerSideHeight, 2 * drawerCount * quantity);
        add(`${tag} drawer box front and back`, drawerCaseBoardId, Math.max(0, drawerBoxWidth - 2 * thickness), drawerSideHeight, 2 * drawerCount * quantity);
        add(`${tag} drawer box bottoms`, drawerCaseBoardId, Math.max(0, drawerBoxWidth - 2 * thickness), Math.max(0, drawerBoxDepth - 2 * thickness), drawerCount * quantity);
      }

      if (box.loftEnabled && box.loftHeight > 0) {
        const loftHeight = box.loftHeight;
        const loftDoorCount = Math.max(0, box.loftDoors + box.loftGlassDoors);
        const loftDoorWidth = box.width / Math.max(1, loftDoorCount);
        add(`${tag} loft side panels`, carcassId, carcassDepth, loftHeight, 2 * quantity);
        add(`${tag} loft top and bottom`, carcassId, internalW, carcassDepth, 2 * quantity);
        add(`${tag} loft back panel`, backId, box.width, loftHeight, quantity);
        add(`${tag} loft wooden doors`, doorId, Math.max(0, loftDoorWidth - 0.3), loftHeight, box.loftDoors * quantity);
      }
    });
  }

  if (space.projectType === "TV Unit") {
    (space.tvComponents || []).forEach((c, index) => {
      const tag = `${c.name || c.kind} ${index + 1}`;
      const quantity = Math.max(1, Math.floor(num(c.quantity, 1)));
      const mat = c.materialId || space.carcassMaterialId;
      const doorMat = c.doorMaterialId || space.doorMaterialId || mat;
      const backMat = c.backMaterialId || space.backMaterialId;
      const material = catalogue.find(item => item.id === mat);
      const t = boardThicknessCm(material, 1.8);
      if (c.kind === "Backdrop") {
        // A TV backdrop is one selected decorative wood panel, not a carcass/back-panel assembly.
        addWallCovering(`${tag} backdrop wood panel`, mat, c.width, c.height, quantity, c.colour || "");
        return;
      }
      if (c.kind === "Fluted panel" || c.kind === "Stone worktop") return;
      if (c.kind === "Floating shelf") {
        // Length is width; depth is depth. A doubled 18mm shelf consumes two panels and is 36mm thick.
        add(tag, mat, c.width, c.depth, quantity * (c.doubleThickness ? 2 : 1), c.colour || "", c.doubleThickness ? 2 : 1);
        return;
      }
      const internalW = Math.max(0, c.width - 2 * t);
      const backItem = catalogue.find(item => item.id === backMat);
      const backThickness = boardThicknessCm(backItem, 0.4);
      const carcassDepth = Math.max(0, c.depth - 1.8 - backThickness);
      const bodyH = Math.max(0, c.height - 2 * t);
      add(`${tag} carcass side panels`, mat, carcassDepth, c.height, 2 * quantity);
      add(`${tag} carcass top and bottom`, mat, internalW, carcassDepth, 2 * quantity);
      add(`${tag} internal vertical divisions`, mat, carcassDepth, bodyH, Math.max(0, c.divisions - 1) * quantity);
      add(`${tag} internal shelves`, mat, Math.max(0, internalW - 0.2), Math.max(0, carcassDepth - 2), c.shelves * quantity);
      const doorCount = Math.max(0, c.doors + c.glassDoors);
      const doorWidth = c.width / Math.max(1, doorCount);
      add(`${tag} wooden doors`, doorMat, Math.max(0, doorWidth - 0.3), Math.max(0, c.height - 0.3), c.doors * quantity);
      if (c.drawers > 0) {
        const drawerFrontH = Math.max(0, (bodyH - 0.4 * (c.drawers + 1)) / c.drawers);
        const drawerFrontWidth = Math.max(0, c.width - 0.4);
        const drawerBoxWidth = Math.max(0, internalW - 4.2); // 21mm runner clearance per side
        const drawerDepth = Math.max(0, carcassDepth - 5);
        const drawerBoxSideHeight = Math.max(8, drawerFrontH - 4);
        add(`${tag} drawer fronts`, doorMat, drawerFrontWidth, drawerFrontH, c.drawers * quantity);
        add(`${tag} drawer box sides`, mat, drawerDepth, drawerBoxSideHeight, 2 * c.drawers * quantity);
        add(`${tag} drawer box front and back`, mat, Math.max(0, drawerBoxWidth - 2 * t), drawerBoxSideHeight, 2 * c.drawers * quantity);
        add(`${tag} drawer box bottoms`, mat, Math.max(0, drawerBoxWidth - 2 * t), Math.max(0, drawerDepth - 2 * t), c.drawers * quantity);
      }
      add(`${tag} back panels`, backMat, c.width, c.height, quantity);
    });
  }

  if (space.projectType === "Door") {
    (space.architraves || []).forEach((section, index) => {
      if (section.materialId) {
        // Each architrave is treated as a cut rectangle from its selected board stock.
        add(`Architrave section ${index + 1}`, section.materialId, section.length, section.faceWidth, section.quantity);
      }
    });
  }

  if (space.projectType === "Bed") {
    const b = space.bed;
    const mat = b.frameMaterialId || space.carcassMaterialId;
    const headboardMat = b.headboardMaterialId || mat;
    const slatMat = b.slatMaterialId || mat;
    const frameThicknessCm = b.frameThickness / 10;
    const internalBedWidth = Math.max(0, b.width - 2 * frameThicknessCm);
    const sideRailLength = Math.max(0, b.length);
    const slatsPerSide = Math.max(0, Math.floor((b.length + Math.max(0, b.slatSpacing)) / Math.max(0.1, b.slatWidth + Math.max(0, b.slatSpacing))));
    const frameLayerMultiplier = b.frameThickness === 36 ? 2 : 1;
    const slatLayerMultiplier = b.slatThickness === 36 ? 2 : 1;
    add("Bed frame side rails", mat, sideRailLength, b.frameHeight, 2 * frameLayerMultiplier);
    add("Bed frame head and foot rails (between side rails)", mat, internalBedWidth, b.frameHeight, 2 * frameLayerMultiplier);
    add("Bed support slats", slatMat, b.centreRail ? internalBedWidth / 2 : internalBedWidth, b.slatWidth, slatsPerSide * (b.centreRail ? 2 : 1) * slatLayerMultiplier);
    add("Bed headboard panels", headboardMat, b.width, b.headboardHeight, b.headboardThickness === 36 ? 2 : 1);
    if (b.centreRail) add("Longitudinal centre support rail", mat, sideRailLength, 8, 1);
    if (b.bedsideDrawers > 0) {
      add("Bedside drawer carcass sides", mat, b.bedsideDepth, b.bedsideHeight, 2 * b.bedsideDrawers);
      add("Bedside drawer top and bottom", mat, b.bedsideWidth - 3.6, b.bedsideDepth, 2 * b.bedsideDrawers);
      add("Bedside drawer fronts", space.doorMaterialId || mat, b.bedsideWidth, 20, b.bedsideDrawers);
    }
    if (b.wallCladding && b.wallCladdingMaterial === "wood") {
      if (b.wallCladdingMaterialId) addWallCovering("Bed wall cladding", b.wallCladdingMaterialId, b.wallCladdingWidth, b.wallCladdingHeight);
    }
  }
  return panels;
}

function calculateFabricationSpace(
  space: Space,
  catalogue: CatalogueItem[],
  includeScrews = true
): SpaceCalculation {
  const lines: CostLine[] = [];
  const warnings: string[] = [];
  // Check each space's installed envelope against its site wall before costing.
  if (space.projectType === "Door") {
    const wall = space.walls[0];
    const door = space.door;
    if (wall && door) {
      const totalDoorRun = Math.max(0, num(door.width)) * Math.max(1, Math.floor(num(door.quantity, 1)));
      if (totalDoorRun > wall.length + 0.001) warnings.push(`${wall.name}: ${totalDoorRun.toFixed(1)}cm total door leaf run (${door.quantity} × ${door.width}cm) exceeds the ${wall.length}cm site opening / wall allowance.`);
      if (door.height > wall.height + 0.001) warnings.push(`${wall.name}: door leaf height ${door.height}cm exceeds the ${wall.height}cm wall height.`);
    }
  }
  if (space.projectType === "Bed") {
    const wall = space.walls[0];
    const bed = space.bed;
    if (wall && bed) {
      const bedInstalledWidth = Math.max(bed.width, bed.wallCladding ? bed.wallCladdingWidth : 0);
      if (bedInstalledWidth > wall.length + 0.001) warnings.push(`${wall.name}: bed / wall-cladding width ${bedInstalledWidth}cm exceeds the ${wall.length}cm wall width.`);
      if (bed.headboardHeight > wall.height + 0.001) warnings.push(`${wall.name}: headboard height ${bed.headboardHeight}cm exceeds the ${wall.height}cm wall height.`);
      if (bed.frameHeight > wall.height + 0.001) warnings.push(`${wall.name}: bed frame height ${bed.frameHeight}cm exceeds the ${wall.height}cm wall height.`);
      if (bed.wallCladding && bed.wallCladdingWidth > wall.length + 0.001) warnings.push(`${wall.name}: bed wall cladding width ${bed.wallCladdingWidth}cm exceeds the ${wall.length}cm wall width.`);
      if (bed.wallCladding && bed.wallCladdingHeight > wall.height + 0.001) warnings.push(`${wall.name}: bed wall cladding height ${bed.wallCladdingHeight}cm exceeds the ${wall.height}cm wall height.`);
    }
  }
  // Retain the old parameter for compatibility; screw allowances are now automatic.
  void includeScrews;
  const boardGroups = new Map<string, { item: CatalogueItem; panels: Array<{ w: number; h: number }>; label: string }>();
  const cutList: FabricationPanel[] = [];
  const glassPanels: Array<{ w: number; h: number }> = [];
  let glassProfileMetres = 0;
  let groovingMetres = 0;
  let physicalHinges = 0;
  let pushDoorMechanisms = 0;
  const drawerRailCounts: Record<DrawerRail, number> = { undermount: 0, push: 0, standard: 0 };

  const addBoard = (item: CatalogueItem | undefined, component: string, width: number, height: number, quantity: number, colour = "") => {
    if (!item || width <= 0 || height <= 0 || quantity <= 0) return;
    const finish = colour.trim() || item.colour?.trim() || "Unspecified colour";
    // Nest together by actual stock item and finish. The cut-list still keeps
    // each panel's role (carcass, door/front or back) visible line by line.
    const key = `${item.id}::${finish.trim().replace(/\s+/g, " ").toLocaleLowerCase()}`;
    const group = boardGroups.get(key) || {
      item,
      panels: [],
      label: `${itemName(item)} – ${finish}`,
    };
    const panelQuantity = Math.floor(quantity);
    for (let index = 0; index < panelQuantity; index++) group.panels.push({ w: width, h: height });
    if (panelQuantity > 0) {
      cutList.push({ id: uid(), component, materialId: item.id, width, height, quantity: panelQuantity, colour: finish, exposedEdgeCm: exposedEdgeLengthCm(component, width, height) });
    }
    boardGroups.set(key, group);
  };

  if (space.projectType === "Door") {
    const door = space.door;
    const count = Math.max(0, Math.floor(num(door?.quantity, 1)));
    const leafMaterial = catalogue.find(item => item.id === (door?.leafMaterialId || space.doorMaterialId || space.carcassMaterialId));
    const backMaterial = catalogue.find(item => item.id === door?.leafBackMaterialId);
    const leafWidth = num(door?.width, 90);
    const leafHeight = num(door?.height, 210);
    if (!leafMaterial) warnings.push("Door leaf: select an 18mm door board in Default materials.");
    else addBoard(leafMaterial, "Door leaf 18mm bonded boards", leafWidth, leafHeight, count * 2);

    if (door?.leafConstruction === "40mm") {
      if (backMaterial) {
        addBoard(backMaterial, "Door leaf black 4mm back layer", leafWidth, leafHeight, count);
        if (Math.abs(boardThicknessCm(backMaterial, 0.4) - 0.4) > 0.08) warnings.push("40mm door leaf: the selected black backing material is not approximately 4mm thick. Choose a true 4mm black panel.");
      } else warnings.push("40mm door leaf selected: choose a black 4mm back layer in the door specification.");
      if (backMaterial && !/black/i.test(`${itemName(backMaterial)} ${backMaterial.colour || ""}`)) {
        warnings.push("40mm door leaf: the selected 4mm backing board is not identified as black. Confirm the material is the required black back panel.");
      }
    }

    const selectedDoorHinge = catalogue.find(item => item.id === door?.hingeMaterialId) || ({
      "kbx-door-hinge-high": { id: "kbx-door-hinge-high", material_name: "High-quality door hinges", unit: "set of 2", unit_price: 300 },
      "kbx-door-hinge-low": { id: "kbx-door-hinge-low", material_name: "Low-quality door hinges", unit: "set of 2", unit_price: 50 },
      "kbx-door-hinge-invisible": { id: "kbx-door-hinge-invisible", material_name: "Invisible door hinges", unit: "set", unit_price: 500 },
    } as Record<string, CatalogueItem>)[door?.hingeMaterialId || ""];
    const selectedDoorHandle = catalogue.find(item => item.id === door?.handleMaterialId) || (door?.handleMaterialId === "kbx-door-handle" ? { id: "kbx-door-handle", material_name: "Door handle", unit: "piece(s)", unit_price: 500 } as CatalogueItem : undefined);
    if (count > 0 && selectedDoorHinge) {
      const hingeUnit = (selectedDoorHinge.unit || "piece(s)").toLowerCase();
      const hingeText = `${itemName(selectedDoorHinge)} ${hingeUnit}`.toLowerCase();
      const hingePackMatch = hingeText.match(/(?:pack|set|kit)\s*(?:of\s*)?(\d+)/);
      const hingesPerLeaf = 3;
      let hingeQuantity = count * hingesPerLeaf;
      let hingePurchaseUnit = selectedDoorHinge.unit || "piece(s)";
      if (/pair/.test(hingeUnit)) {
        hingeQuantity = Math.ceil((count * hingesPerLeaf) / 2);
      } else if (hingePackMatch) {
        const packSize = Math.max(1, Number(hingePackMatch[1]));
        hingeQuantity = Math.ceil((count * hingesPerLeaf) / packSize);
      } else if (/\b(set|pack|kit)\b/.test(hingeUnit)) {
        // A catalogue-defined complete hinge set/pack is charged once per leaf.
        hingeQuantity = count;
      }
      lines.push(makeLine(`Door hinges – ${itemName(selectedDoorHinge)} (${hingesPerLeaf} hinges per leaf)`, hingeQuantity, hingePurchaseUnit, itemPrice(selectedDoorHinge), "hardware", `Selected catalogue item; ${count} door leaf/leaves require ${count * hingesPerLeaf} individual hinges.`));
    } else if (count > 0) {
      warnings.push("Door hardware: select the correct door hinge type from the catalogue.");
    }
    if (count > 0 && selectedDoorHandle) {
      const handleUnit = selectedDoorHandle.unit || "piece(s)";
      lines.push(makeLine(`Door handles – ${itemName(selectedDoorHandle)}`, count, handleUnit, itemPrice(selectedDoorHandle), "hardware", `One selected handle/handle set per door leaf (${count} leaf/leaves).`));
    } else if (count > 0) {
      warnings.push("Door hardware: select a door handle or handle set from the catalogue.");
    }
    if (door?.slidingDoor && num(door.slidingSets) > 0) {
      lines.push(makeLine("Sliding door mechanism set", num(door.slidingSets), "set(s)", 1500, "hardware"));
    }

    const architraves = space.architraves || [];
    if (architraves.length) {
      architraves.forEach((item, index) => {
        const runMetres = Math.max(0, num(item.length)) * Math.max(0, num(item.quantity)) / 100;
        if (runMetres <= 0) return;
        if (item.materialId) {
          // Selected stock board is priced from the nested sheet quantity below.
          const selectedBoard = catalogue.find(material => material.id === item.materialId);
          if (!selectedBoard) warnings.push(`Architrave section ${index + 1}: selected board is no longer in the catalogue.`);
        } else if (num(item.unitPricePerMetre) > 0) {
          lines.push(makeLine(
            `Architrave section ${index + 1} (${num(item.faceWidth)}cm face × ${num(item.thickness)}mm thick; ${num(item.length)}cm length)`,
            Number(runMetres.toFixed(2)), "linear metre(s)", num(item.unitPricePerMetre), "materials"
          ));
        } else warnings.push(`Architrave section ${index + 1}: select a stock board for sheet take-off or enter a price per linear metre.`);
      });
    } else {
      warnings.push("Architraves: add each length, face width, quantity and price in the Architrave schedule.");
    }
  }

  if (space.projectType === "Wardrobe") {
    (space.wardrobeBoxes || []).forEach((box, index) => {
      const carcassId = box.materialId || space.carcassMaterialId;
      const doorId = box.doorMaterialId || space.doorMaterialId || carcassId;
      const backId = box.backMaterialId || space.backMaterialId;
      if (!carcassId) warnings.push(`Wardrobe box ${index + 1}: select a carcass board.`);
      if (!backId) warnings.push(`Wardrobe box ${index + 1}: select a back-panel board. No 4mm default is assumed.`);
      if ((box.doors > 0 || box.glassDoors > 0 || (box.loftEnabled && (box.loftDoors > 0 || box.loftGlassDoors > 0))) && !doorId) {
        warnings.push(`Wardrobe box ${index + 1}: select a door/front board.`);
      }
      if (box.drawerCaseEnabled && !doorId) warnings.push(`Wardrobe box ${index + 1}: select a drawer-front board for the drawer case.`);
    });
  }
  if (space.projectType === "TV Unit") {
    (space.tvComponents || []).forEach((component, index) => {
      const tag = component.name || `${component.kind} ${index + 1}`;
      const mat = component.materialId || space.carcassMaterialId;
      const doorMat = component.doorMaterialId || space.doorMaterialId || mat;
      const backMat = component.backMaterialId || space.backMaterialId;
      if (!mat && !["Fluted panel", "Stone worktop", "Backdrop"].includes(component.kind)) warnings.push(`${tag}: select a carcass or shelf board.`);
      if (["Tall unit", "TV console"].includes(component.kind) && !backMat) warnings.push(`${tag}: select a back-panel board. No 4mm default is assumed.`);
      if (component.kind === "Backdrop" && !mat) warnings.push(`${tag}: select the Backdrop Wood Panel board type.`);
      if ((component.doors > 0 || component.drawers > 0) && !doorMat) warnings.push(`${tag}: select a door / drawer-front board.`);
    });
  }

  const scheduledPanels = space.projectType === "Full Interior"
    ? []
    : [...(space.fabricationPanels || []), ...generatedProjectPanels(space, catalogue)];

  for (const panel of scheduledPanels) {
    const width = Math.max(0, num(panel.width));
    const height = Math.max(0, num(panel.height));
    const quantity = Math.max(0, Math.floor(num(panel.quantity)));
    if (!panel.component.trim() || !width || !height || !quantity) continue;
    const material = catalogue.find(item => item.id === panel.materialId);
    if (!material) {
      warnings.push(`${panel.component}: select a catalogue material before this panel can be costed.`);
      continue;
    }
    addBoard(material, panel.component, width, height, quantity, panel.colour);
  }

  if (space.projectType === "Wardrobe") {
    let railMetres = 0;
    let hangerCorners = 0;
    (space.wardrobeBoxes || []).forEach((box, index) => {
      const quantity = Math.max(1, Math.floor(num(box.quantity, 1)));
      const mainDoors = Math.max(0, box.doors + box.glassDoors);
      const loftDoors = box.loftEnabled ? Math.max(0, box.loftDoors + box.loftGlassDoors) : 0;
      physicalHinges += mainDoors * Math.max(0, Math.floor(num(box.hingesPerDoor, 2))) * quantity;
      physicalHinges += loftDoors * Math.max(0, Math.floor(num(box.loftHingesPerDoor, 2))) * quantity;
      pushDoorMechanisms += (mainDoors + loftDoors) * quantity;
      if (box.drawerCaseEnabled) {
        const wardrobeDrawerCount = Math.max(0, Math.floor(num(box.drawerCaseDrawers)));
        drawerRailCounts[box.drawerRail] += wardrobeDrawerCount * quantity;
        if (wardrobeDrawerCount > 0) {
          const wardrobeBackItem = catalogue.find(item => item.id === (box.backMaterialId || space.backMaterialId));
          const wardrobeBackThickness = boardThicknessCm(wardrobeBackItem, 0.4);
          const wardrobeCarcassDepth = Math.max(0, box.depth - 1.8 - wardrobeBackThickness);
          const wardrobeDrawerCaseDepth = Math.max(0, wardrobeCarcassDepth - 4);
          const wardrobeDrawerBoxDepth = Math.max(0, wardrobeDrawerCaseDepth - 5);
          groovingMetres += (wardrobeDrawerBoxDepth / 100) * 2 * wardrobeDrawerCount * quantity;
        }
      }

      const carcassItem = catalogue.find(item => item.id === (box.materialId || space.carcassMaterialId));
      const thickness = boardThicknessCm(carcassItem, 1.8);
      const internalWidth = Math.max(0, box.width - 2 * thickness);
      const quantityRailMetres = (internalWidth / 100) * Math.max(0, box.hangerRails) * quantity;
      railMetres += quantityRailMetres;
      hangerCorners += Math.max(0, box.hangerRails) * 2 * quantity;

      const addGlassDoors = (count: number, height: number) => {
        if (count <= 0 || height <= 0) return;
        const width = box.width / Math.max(1, mainDoors);
        for (let i = 0; i < count * quantity; i++) glassPanels.push({ w: Math.max(0, width - 0.4), h: height });
        glassProfileMetres += 2 * (Math.max(0, width - 0.4) + height) * count * quantity / 100;
      };
      addGlassDoors(box.glassDoors, box.height);
      if (box.loftEnabled) {
        const loftDoorWidth = box.width / Math.max(1, loftDoors);
        for (let i = 0; i < box.loftGlassDoors * quantity; i++) glassPanels.push({ w: Math.max(0, loftDoorWidth - 0.4), h: box.loftHeight });
        glassProfileMetres += 2 * (Math.max(0, loftDoorWidth - 0.4) + box.loftHeight) * box.loftGlassDoors * quantity / 100;
      }

      const wall = space.walls.find(item => item.id === box.wallId);
      const wardrobeTotalHeight = box.height + (box.loftEnabled ? box.loftHeight : 0);
      if (wall && wardrobeTotalHeight > wall.height + 0.001) {
        warnings.push(`${wall.name}, wardrobe box ${index + 1}: total wardrobe and loft height is ${wardrobeTotalHeight.toFixed(1)}cm, exceeding the ${wall.height}cm wall height.`);
      }
      if (box.drawerCaseEnabled && box.drawerCaseHeight > box.height + 0.001) {
        warnings.push(`Wardrobe box ${index + 1}: drawer case height ${box.drawerCaseHeight}cm exceeds the available wardrobe body height.`);
      }
      if (box.shelves > 0 && box.width > 75) warnings.push(`Wardrobe box ${index + 1}: shelf span is ${box.width}cm. Add a centre divider or specify a reinforced shelf if the load requires it.`);
      if (box.hangerRails > 0 && box.width > 100) warnings.push(`Wardrobe box ${index + 1}: provide intermediate hanger-rail support for the ${box.width}cm span.`);
    });

    for (const wall of space.walls) {
      const wallRun = (space.wardrobeBoxes || []).filter(box => box.wallId === wall.id)
        .reduce((sum, box) => sum + box.width * Math.max(1, Math.floor(num(box.quantity, 1))), 0);
      if (wallRun > wall.length + 0.001) warnings.push(`${wall.name}: wardrobe boxes occupy ${wallRun.toFixed(1)}cm, exceeding the ${wall.length}cm wall length.`);
    }
    if (railMetres > 0) lines.push(makeLine("Wardrobe hanger rail (GH₵120 per 3m stock length)", Math.ceil(railMetres / 3), "3m length(s)", 120, "hardware", `${railMetres.toFixed(2)} linear metres; quantity includes wardrobe box quantity.`));
    if (hangerCorners > 0) lines.push(makeLine("Wardrobe hanger rail end corners", hangerCorners, "piece(s)", 6, "hardware"));
  }

  if (space.projectType === "TV Unit") {
    let tvDrawerCount = 0;
    for (const component of space.tvComponents || []) {
      const quantity = Math.max(1, Math.floor(num(component.quantity, 1)));
      const doors = Math.max(0, component.doors + component.glassDoors);
      physicalHinges += doors * Math.max(0, Math.floor(num(component.hingesPerDoor, 2))) * quantity;
      pushDoorMechanisms += doors * quantity;
      tvDrawerCount += Math.max(0, component.drawers) * quantity;
      if (component.drawers > 0) {
        drawerRailCounts[component.drawerRail || "undermount"] += Math.max(0, component.drawers) * quantity;
        groovingMetres += (Math.max(0, component.depth - 5) / 100) * 2 * component.drawers * quantity;
      }

      if (component.kind === "Stone worktop") {
        const stone = findItem(catalogue, ["stone"]);
        const sheets = Math.ceil(Math.max(0, component.width) / 840);
        if (sheets > 0) lines.push(makeLine("TV unit stone worktop (60cm strip yield; approx. 180 × 280cm sheet)", sheets, "sheet(s)", stone ? itemPrice(stone) : 3500, "materials", `${component.width}cm worktop run; approx. 840cm strip coverage per sheet.`));
      }
      if (component.kind === "Fluted panel") {
        const panelWidth = 16;
        const panelLength = 300;
        const count = Math.ceil(Math.max(0, component.width) / panelWidth) * Math.ceil(Math.max(0, component.height) / panelLength);
        if (count > 0) lines.push(makeLine(`TV fluted panel (${panelWidth} × ${panelLength}cm)`, count, "panel(s)", Math.max(0, component.panelUnitPrice ?? 95), "accessory", "Quoted as an individual TV media-wall accessory. Confirm supplier stock and pricing."));
      }
      if (component.glassDoors > 0) {
        const glassWidth = component.width / Math.max(1, doors);
        for (let i = 0; i < component.glassDoors * quantity; i++) glassPanels.push({ w: Math.max(0, glassWidth - 0.4), h: component.height });
        glassProfileMetres += 2 * (Math.max(0, glassWidth - 0.4) + component.height) * component.glassDoors * quantity / 100;
      }
      if (component.ledEnabled && component.ledLength > 0) {
        groovingMetres += component.ledLength * quantity;
        const units = Math.ceil(component.ledLength / 3) * quantity;
        lines.push(makeLine(`${component.name || "TV unit"} LED light strip (3m)`, units, "unit(s)", 80, "accessory", `${component.ledLength} linear metres per component.`));
      }
      const wall = space.walls.find(item => item.id === component.wallId);
      if (wall && component.width > wall.length + 0.001) {
        warnings.push(`${wall.name}: ${component.name || component.kind} width ${component.width}cm exceeds the ${wall.length}cm wall width.`);
      }
      if (wall && component.height > wall.height + 0.001) {
        warnings.push(`${wall.name}: ${component.name || component.kind} height ${component.height}cm exceeds the ${wall.height}cm wall height.`);
      }
    }
    for (const wall of space.walls) {
      const wallRun = (space.tvComponents || []).filter(c => c.wallId === wall.id && ["Tall unit", "TV console"].includes(c.kind)).reduce((sum, c) => sum + c.width * c.quantity, 0);
      if (wallRun > wall.length + 0.001) warnings.push(`${wall.name}: TV console and tall units occupy ${wallRun.toFixed(1)}cm, exceeding the ${wall.length}cm wall length.`);
    }
  }

  if (space.projectType === "Bed") {
    const b = space.bed;
    if (!(b.frameMaterialId || space.carcassMaterialId)) warnings.push("Bed frame: select a suitable board or timber material in Bed frame board type or Default materials.");
    // One catalogue pack contains four physical fasteners; GH₵400 is the pack price.
    lines.push(makeLine("Metal bed rail fasteners (pack of 4 pieces)", 1, "pack of 4 pieces", 400, "hardware", "One complete pack of four physical fasteners per bed."));
    if (b.centreRail && b.supportLegs > 0) lines.push(makeLine("Slats centre support legs (set of 4)", Math.ceil(b.supportLegs / 4), "set(s)", 300, "hardware", `${b.supportLegs} centre support leg(s) requested; supplied and priced in sets of four.`));
    if ((b.frameLegs ?? 4) > 0) lines.push(makeLine("Bed frame legs (set of 4)", Math.ceil((b.frameLegs ?? 4) / 4), "set(s)", 300, "hardware", `${b.frameLegs ?? 4} frame leg(s) requested; supplied and priced in sets of four.`));
    if (b.bedsideDrawers > 0) {
      groovingMetres += (Math.max(0, num(b.bedsideDepth) - 5) / 100) * 2 * Math.max(0, Math.floor(num(b.bedsideDrawers)));
      lines.push(makeLine("Bedside drawer rail pairs", b.bedsideDrawers, "pair(s)", 230, "hardware"));
    }
    if (b.slatSpacing > 9) warnings.push("Bed slat gap exceeds 9cm. Check the mattress manufacturer's maximum permitted slat spacing before fabrication.");
    if (b.width >= 140 && !b.centreRail) warnings.push("Wide bed selected without a centre support rail. A centre rail and support legs are recommended for wider frames.");
    if (b.wallCladding && b.wallCladdingMaterial === "wood" && !b.wallCladdingMaterialId) warnings.push("Bed wall cladding: select the wood board type to calculate its sheet count and cost.");
    if (b.wallCladding && b.wallCladdingMaterial === "pvc") {
      const pvc = findItem(catalogue, ["pvc", "panel"]) || findItem(catalogue, ["pvc"]);
      if (b.wallCladdingPvcQuantity > 0 && pvc) lines.push(makeLine("PVC bed-wall cladding panels", b.wallCladdingPvcQuantity, "panel(s)", itemPrice(pvc), "materials", "Quantity entered directly by the estimator."));
      else if (b.wallCladdingPvcQuantity > 0) warnings.push("PVC wall cladding: add the PVC cladding panel and price to the catalogue.");
    }
  }

  // Stock-sheet nesting is done by material, finish and panel role so carcass,
  // door/front and back-panel costs remain separately visible for each space.
  boardGroups.forEach(group => {
    const stock = parseBoardDimensions(group.item.dimensions);
    const nesting = countSheets(group.panels, stock.width, stock.height);
    if (nesting.unplaceable.length) {
      warnings.push(`${group.label}: ${nesting.unplaceable.length} panel(s) cannot fit on a ${stock.width.toFixed(1)} × ${stock.height.toFixed(1)}cm sheet, even when rotated. Select a larger stock board or revise the panel schedule.`);
    }
    if (nesting.sheets > 0) {
      lines.push(makeLine(`Panel stock – ${group.label}`, nesting.sheets, "sheet(s)", itemPrice(group.item), "materials", `${stock.width} × ${stock.height}cm stock; nesting includes 1cm sheet-edge trim and 4mm kerf.`));
      lines.push(makeLine("Board cutting", nesting.sheets, "board(s)", 20, "processing"));
    }
  });

  if (glassPanels.length) {
    const glass = findGlassSheet(catalogue);
    const glassNesting = countSheets(glassPanels, 40, 240, 0, 0);
    if (glassNesting.unplaceable.length) warnings.push(`${glassNesting.unplaceable.length} glass panel(s) cannot be nested as a single uncut rectangle within 40 × 240cm stock, even after rotation. Confirm whether the supplier can provide a wider sheet or whether the design permits the panel to be split; do not price an impossible sheet yield.`);
    if (glassNesting.sheets > 0) {
      const glassSheetPrice = glass ? itemPrice(glass) : GLASS_SHEET_40_X_240_PRICE;
      lines.push(makeLine(
        "Glass door panels (40 × 240cm stock)",
        glassNesting.sheets,
        "sheet(s)",
        glassSheetPrice,
        space.projectType === "TV Unit" ? "accessory" : "glass",
        glass ? "Actual 40 × 240cm catalogue sheet matched; quantity calculated by panel nesting." : "KBX confirmed standard stock price GH₵350 per 40 × 240cm sheet; catalogue name was not matched, so this confirmed rate is used."
      ));
    }
    const profileLengths = Math.ceil(glassProfileMetres / 3);
    if (profileLengths > 0) {
      lines.push(makeLine("Aluminium glass-door frame profile (3m lengths)", profileLengths, "3m length(s)", 280, space.projectType === "TV Unit" ? "accessory" : "glass-profile", `${glassProfileMetres.toFixed(2)}m total perimeter; profile quantity is rounded up to 3m stock lengths.`));
    }
  }

  if (groovingMetres > 0) lines.push(makeLine("Board grooving for LED channels and drawer-box sides", Number(groovingMetres.toFixed(2)), "metre(s)", 8, "processing", "Only LED channel runs and drawer-box side lengths are included; no blanket per-sheet grooving charge."));

  const totalHingePacks = Math.ceil(physicalHinges / 2);
  if (totalHingePacks > 0) lines.push(makeLine("Door hinges (2 individual hinges per GH₵50 pack)", totalHingePacks, "pack(s)", 50, "hardware", `${physicalHinges} individual hinges calculated from door count × hinges per door.`));
  if (pushDoorMechanisms > 0) {
    const pushDoorItem = catalogue.find((item) => {
      const searchable = `${itemName(item)} ${item.category || ""}`.toLowerCase();
      return /push\s*[- ]?to\s*[- ]?open/.test(searchable) && !/drawer|rail/.test(searchable);
    });
    if (pushDoorItem) {
      lines.push(makeLine(`Push-to-open door mechanisms – ${itemName(pushDoorItem)}`, pushDoorMechanisms, pushDoorItem.unit || "piece(s)", itemPrice(pushDoorItem), "hardware", "One catalogue-priced mechanism per hinged door leaf; drawer rails are costed separately."));
    } else {
      warnings.push("Hinged doors require push-to-open door mechanisms. Add the door mechanism as a separate hardware catalogue item (exclude drawer rails) to price it accurately.");
    }
  }

  const railPrices: Record<DrawerRail, { label: string; price: number }> = {
    undermount: { label: "Undermount drawer rail pairs", price: 230 },
    push: { label: "Push-to-open drawer rail pairs", price: 60 },
    standard: { label: "Standard drawer rail pairs", price: 50 },
  };
  (Object.keys(railPrices) as DrawerRail[]).forEach(key => {
    if (drawerRailCounts[key] > 0) lines.push(makeLine(railPrices[key].label, drawerRailCounts[key], "pair(s)", railPrices[key].price, "hardware"));
  });

  lines.push(makeLine("Project screw allowance", 1, "project pack", 200, "hardware", "One automatic GH₵200 screw allowance per project space."));

  for (const extra of space.additionalMaterials || []) {
    const quantity = Math.max(0, num(extra.quantity));
    const catalogueItem = catalogue.find(item => item.id === extra.catalogueId);
    const unitPrice = catalogueItem ? itemPrice(catalogueItem) : Math.max(0, num(extra.unitPrice));
    const description = extra.description.trim() || (catalogueItem ? itemName(catalogueItem) : "Additional material");
    if (quantity > 0) {
      if (!catalogueItem && unitPrice <= 0) warnings.push(`${description}: add a catalogue item or enter a unit price.`);
      lines.push(makeLine(description, quantity, extra.unit || catalogueItem?.unit || "item(s)", unitPrice, "materials"));
    }
  }

  for (const [id, quantityValue] of Object.entries(space.accessories || {})) {
    const quantity = Math.max(0, num(quantityValue));
    if (quantity <= 0) continue;
    const item = catalogue.find(catalogueItem => catalogueItem.id === id) || (id === "kbx-black-rubber-glue" ? { id, material_name: "Black rubber glue", category: "accessory", unit: "piece(s)", unit_price: 100 } as CatalogueItem : undefined);
    if (!item) continue;
    const category = (item.category || "").toLowerCase();
    const group = category.includes("hardware") ? "hardware" : "accessory";
    lines.push(makeLine(itemName(item), quantity, item.unit || "piece(s)", itemPrice(item), group));
  }

  const edgingPanels = scheduledPanels;
  if (edgingPanels.length > 0) {
    const edgingMetres = edgingPanels.reduce((sum, panel) => {
      const exposed = panel.exposedEdgeCm ?? exposedEdgeLengthCm(panel.component, panel.width, panel.height);
      return sum + (Math.max(0, exposed) / 100) * Math.max(0, panel.quantity);
    }, 0);
    if (edgingMetres > 0) lines.push(makeLine("PVC edge banding (exposed installed edges only)", Number(edgingMetres.toFixed(2)), "metre(s)", 8, "processing", "Calculated from visible edges after assembly: doors/drawer fronts all four edges; shelves front edge; carcass sides front edge; back panels and concealed faces excluded. Confirm any project-specific exposed ends before fabrication."));
  }

  const mainProjectCost = lines.filter(line => line.group !== "accessory").reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
  const accessoryTotal = lines.filter(line => line.group === "accessory").reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
  return { space, lines, mainProjectCost, accessoryTotal, layoutWarnings: warnings, cutList };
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
    includeScrews: boolean;
  }
): SpaceCalculation {
  if (space.projectType !== "Kitchen") return calculateFabricationSpace(space, catalogue, settings.includeScrews);
  const lines: CostLine[] = [];

  const cabinets = space.cabinets
    .map((cabinet) => ({
      ...cabinet,
      width: effectiveCabinetWidth(space, cabinet),
      quantity: effectiveCabinetQuantity(space, cabinet),
    }))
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
  const layoutWarnings: string[] = [];
  const cutList: FabricationPanel[] = [];

  const addPanel = (
    item: CatalogueItem | undefined,
    width: number,
    height: number,
    label: string,
    quantity: number,
    customColour = ""
  ) => {
    if (!item || width <= 0 || height <= 0) return;

    const colour = customColour.trim() || item.colour?.trim() || "Unspecified colour";
    // Nest every panel made from the same board/finish together. Keeping
    // carcass, doors and backs in separate sheet groups would overstate the
    // board count whenever offcuts from one role can take panels from another.
    const key = `${item.id}::${colour.toLowerCase()}`;

    const group = boardGroups.get(key) || {
      item,
      panels: [],
      label: `${itemName(item)} – ${colour}`,
    };

    const panelQuantity = Math.max(0, Math.floor(quantity));
    for (let index = 0; index < panelQuantity; index++) {
      group.panels.push({ w: width, h: height });
    }
    if (panelQuantity > 0) {
      cutList.push({ id: uid(), component: label, materialId: item.id, width, height, quantity: panelQuantity, colour });
    }

    boardGroups.set(key, group);
  };

  let baseRun = 0;
  let dcDrawerCount = 0;
  let tcRun = 0;
  let physicalHinges = 0;
  let shelfPins = 0;
  let legSets = 0;
  let pushDoorMechanisms = 0;
  let glassDoorCount = 0;
  let glassProfileMetres = 0;
  let kitchenGroovingMetres = 0;
  const glassPanels: Array<{ w: number; h: number }> = [];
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

    const back = catalogue.find(item => item.id === (cabinet.backMaterialId || space.backMaterialId));
    const carcassThickness = boardThicknessCm(carcass, 1.8);
    const backThickness = boardThicknessCm(back, 0.4);
    const internalWidth = Math.max(0, width - 2 * carcassThickness);
    // Overall cabinet depth includes an 18mm front and the selected back panel.
    const carcassDepth = Math.max(0, depth - 1.8 - backThickness);

    const carcassPanels = [
      { w: carcassDepth, h: height, label: "Carcass side panels" },
      { w: carcassDepth, h: height, label: "Carcass side panels" },
      { w: internalWidth, h: carcassDepth, label: "Carcass top and bottom" },
      { w: internalWidth, h: carcassDepth, label: "Carcass top and bottom" },
    ];

    for (
      let shelf = 0;
      shelf < Math.max(0, Math.floor(cabinet.shelves));
      shelf++
    ) {
      carcassPanels.push({ w: Math.max(0, internalWidth - 0.2), h: Math.max(0, carcassDepth - 2), label: "Internal shelves" });
    }

    for (const panel of carcassPanels) {
      addPanel(
        carcass,
        panel.w,
        panel.h,
        panel.label,
        quantity,
        colour
      );
    }

    const woodenDoors = Math.max(0, Math.floor(cabinet.doors));
    const glassDoors = Math.max(0, Math.floor(cabinet.glassDoors));
    const drawers = Math.max(0, Math.floor(cabinet.drawers));

    for (let door = 0; door < woodenDoors; door++) {
      addPanel(
        fronts,
        Math.max(0, width / Math.max(1, woodenDoors + glassDoors) - 0.3),
        height,
        "18mm wooden doors",
        quantity,
        colour
      );
    }

    if (type === "DC" && drawers > 0) {
      const drawerFrontHeight = Math.max(0, (height - 0.4 * (drawers + 1)) / drawers);
      const drawerFrontWidth = Math.max(0, width - 0.4);
      const drawerBoxWidth = Math.max(0, internalWidth - 4.2);
      const drawerBoxDepth = Math.max(0, carcassDepth - 5);
      const drawerBoxSideHeight = Math.max(8, drawerFrontHeight - 4);
      for (let drawer = 0; drawer < drawers; drawer++) {
        addPanel(fronts, drawerFrontWidth, drawerFrontHeight, "18mm drawer fronts", quantity, colour);
        addPanel(carcass, drawerBoxDepth, drawerBoxSideHeight, "18mm drawer box sides", 2 * quantity, colour);
        addPanel(carcass, Math.max(0, drawerBoxWidth - 2 * carcassThickness), drawerBoxSideHeight, "18mm drawer box front and back", 2 * quantity, colour);
        addPanel(carcass, Math.max(0, drawerBoxWidth - 2 * carcassThickness), Math.max(0, drawerBoxDepth - 2 * carcassThickness), "18mm drawer box bottoms", quantity, colour);
      }
    }

    if (back) {
      addPanel(back, width, height, "Back panels", quantity, colour);
    } else {
      layoutWarnings.push(`${cabinet.name}: select a back-panel board in the Materials tab. The estimator no longer assumes a 4mm GH₵180 panel.`);
    }

    if (type === "BC" || type === "DC") {
      baseRun += width * quantity;
    }

    if (type === "DC") {
      dcDrawerCount += drawers * quantity;
      drawerRailCounts[cabinet.drawerRail] += drawers * quantity;
      if (drawers > 0) kitchenGroovingMetres += (Math.max(0, carcassDepth - 5) / 100) * 2 * drawers * quantity;
    }

    if (type === "TC") tcRun += width * quantity;

    if (type !== "WC" && type !== "Loft") legSets += quantity;

    shelfPins +=
      Math.max(0, Math.floor(cabinet.shelves)) * 4 * quantity;

    cornerCount +=
      Math.max(0, Math.floor(cabinet.aluminiumCorners)) * quantity;

    const doorCount = woodenDoors + glassDoors;
    physicalHinges += doorCount * Math.max(0, Math.floor(num(cabinet.hingesPerDoor, 2))) * quantity;
    pushDoorMechanisms += doorCount * quantity;
    glassDoorCount += glassDoors * quantity;

    if (glassDoors > 0) {
      const glassWidth = width / Math.max(1, doorCount);
      for (let index = 0; index < glassDoors * quantity; index++) {
        glassPanels.push({ w: Math.max(0, glassWidth - 0.4), h: height });
      }
      // Each glass leaf receives its own complete rectangular aluminium profile frame.
      glassProfileMetres += 2 * (Math.max(0, glassWidth - 0.4) + height) * glassDoors * quantity / 100;
    }
  }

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

    const wcRun = wallCabinets
      .filter((cabinet) => baseType(cabinet.type) === "WC")
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    const loftRun = wallCabinets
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

    if (wcRun > upperAvailable + 0.001) {
      layoutWarnings.push(
        `${wall.name}: WC cabinets occupy ${wcRun.toFixed(1)}cm, exceeding the ${upperAvailable.toFixed(1)}cm upper run available after TC.`
      );
    }

    if (loftRun > upperAvailable + 0.001) {
      layoutWarnings.push(
        `${wall.name}: Loft cabinets occupy ${loftRun.toFixed(1)}cm, exceeding the ${upperAvailable.toFixed(1)}cm loft run available after TC.`
      );
    }
    const wallHeightUsage = getKitchenWallHeightUsage(wall, wallCabinets);
    if (wallHeightUsage.exceeded) {
      layoutWarnings.push(`${wall.name}: kitchen cabinet arrangement uses ${wallHeightUsage.used.toFixed(1)}cm vertically, exceeding the ${wall.height}cm wall height. Reduce the TC, upper cabinet or loft height.`);
    }
  }

  // All wall divisions are kept separate in the layout.
  // Board nesting is consolidated by selected board and colour across the space.
  boardGroups.forEach((group) => {
    const dimensions = parseBoardDimensions(group.item.dimensions);

    const nesting = countSheets(
      group.panels,
      dimensions.width,
      dimensions.height
    );
    const sheets = nesting.sheets;

    if (nesting.unplaceable.length > 0) {
      layoutWarnings.push(
        `${group.label}: ${nesting.unplaceable.length} panel(s) cannot fit on a ${dimensions.width.toFixed(1)} × ${dimensions.height.toFixed(1)}cm sheet, even when rotated. Check the panel dimensions or select a larger stock board.`
      );
    }

    lines.push(
      makeLine(
        `Panel stock – ${group.label}`,
        sheets,
        "sheet(s)",
        itemPrice(group.item),
        "materials",
        `${dimensions.width} × ${dimensions.height} cm stock; 1cm edge trim; 4mm kerf allowance`
      )
    );

    if (sheets > 0) {
      lines.push(
        makeLine("Board cutting", sheets, "board(s)", 20, "processing"),
      );
    }
  });

  const edgingMetres = cutList.reduce((total, panel) => {
    const exposed = panel.exposedEdgeCm ?? exposedEdgeLengthCm(panel.component, panel.width, panel.height);
    return total + (Math.max(0, exposed) / 100) * Math.max(0, panel.quantity);
  }, 0);

  if (edgingMetres > 0) {
    lines.push(
      makeLine(
        "PVC edge banding (exposed installed edges only)",
        Number(edgingMetres.toFixed(2)),
        "metre(s)",
        8,
        "processing"
      )
    );
  }

  const hingePacks = Math.ceil(physicalHinges / 2);
  if (hingePacks > 0) {
    lines.push(
      makeLine(
        "Cabinet door hinges (2 individual hinges per GH₵50 pack)",
        hingePacks,
        "pack(s)",
        50,
        "hardware",
        `${physicalHinges} individual hinges calculated from door count × hinges per door.`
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
    const pushDoorItem = catalogue.find((item) => {
      const searchable = `${itemName(item)} ${item.category || ""}`.toLowerCase();
      return /push\s*[- ]?to\s*[- ]?open/.test(searchable) && !/drawer|rail/.test(searchable);
    });
    if (pushDoorItem) {
      lines.push(makeLine(`Push-to-open door mechanisms – ${itemName(pushDoorItem)}`, pushDoorMechanisms, pushDoorItem.unit || "piece(s)", itemPrice(pushDoorItem), "hardware", "One catalogue-priced mechanism per hinged door leaf; drawer rails are costed separately."));
    } else {
      layoutWarnings.push("Hinged doors require push-to-open door mechanisms. Add the door mechanism as a separate hardware catalogue item (exclude drawer rails) to price it accurately.");
    }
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
    const glass = findGlassSheet(catalogue);
    const glassNesting = countSheets(glassPanels, 40, 240, 0, 0);
    if (glassNesting.unplaceable.length > 0) layoutWarnings.push(`${glassNesting.unplaceable.length} glass door panel(s) exceed the 40 × 240cm stock size. Confirm an alternate glass stock format.`);
    if (glassNesting.sheets > 0) {
      const glassSheetPrice = glass ? itemPrice(glass) : GLASS_SHEET_40_X_240_PRICE;
      lines.push(makeLine(
        "Glass door panels (40 × 240cm stock)",
        glassNesting.sheets,
        "sheet(s)",
        glassSheetPrice,
        "glass",
        glass ? "Actual 40 × 240cm catalogue sheet matched; quantity calculated by panel nesting." : "KBX confirmed standard stock price GH₵350 per 40 × 240cm sheet; catalogue name was not matched, so this confirmed rate is used."
      ));
    }
    const profileLengths = Math.ceil(glassProfileMetres / 3);
    if (profileLengths > 0) {
      lines.push(makeLine("Aluminium glass-door frame profile (3m lengths)", profileLengths, "3m length(s)", 280, "glass-profile", `${glassProfileMetres.toFixed(2)}m total around individual glass doors.`));
    }
  }

  if (settings.ledStrip && settings.ledLength > 0) kitchenGroovingMetres += settings.ledLength;
  if (kitchenGroovingMetres > 0) lines.push(makeLine("Board grooving for LED channels and drawer-box sides", Number(kitchenGroovingMetres.toFixed(2)), "metre(s)", 8, "processing", "Only specified LED channel runs and drawer-box side lengths are charged; no per-sheet grooving allowance."));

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
    makeLine("Project screw allowance", 1, "project pack", 200, "hardware", "One automatic GH₵200 screw allowance per kitchen space.")
  );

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

  Object.entries(space.accessories).forEach(([id, quantity]) => {
    const item = catalogue.find(
      (catalogueItem) => catalogueItem.id === id
    ) || (id === "kbx-black-rubber-glue" ? { id, material_name: "Black rubber glue", category: "accessory", unit: "piece(s)", unit_price: 100 } as CatalogueItem : undefined);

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

  if (space.projectType === "Kitchen") {
    for (const extra of space.additionalMaterials || []) {
      const quantity = Math.max(0, num(extra.quantity));
      const catalogueItem = catalogue.find((item) => item.id === extra.catalogueId);
      const unitPrice = catalogueItem ? itemPrice(catalogueItem) : Math.max(0, num(extra.unitPrice));
      const description = extra.description.trim() || (catalogueItem ? itemName(catalogueItem) : "Additional material");
      if (quantity > 0) {
        if (!catalogueItem && unitPrice <= 0) layoutWarnings.push(`${description}: add a catalogue item or enter a unit price.`);
        lines.push(makeLine(description, quantity, extra.unit || catalogueItem?.unit || "item(s)", unitPrice, "materials"));
      }
    }
  }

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
    cutList,
  };
}

/**
 * Build the customer-facing line schedule from calculated production lines.
 * TV production is consolidated into a package; selected accessories remain visible.
 */
function buildCustomerLines(
  sourceLines: CostLine[],
  adjustments: {
    labour?: number;
    transport?: number;
    service?: number;
    markup?: number;
    discount?: number;
  } = {},
  projectType?: ProjectType
): CostLine[] {
  const groupOrder = [
    "production",
    "materials",
    "hardware",
    "processing",
    "worktop",
    "glass",
    "glass-profile",
    "accessory",
  ];

  let visibleLines = sourceLines;
  if (projectType === "TV Unit") {
    const individualAccessories = sourceLines.filter((line) => line.group === "accessory");
    const productionLines = sourceLines.filter((line) => line.group !== "accessory");
    const productionValue = productionLines.reduce((total, line) => total + line.quantity * line.unitPrice, 0);
    visibleLines = productionValue > 0
      ? [makeLine("TV unit production package – carcass, doors, boards, fabrication and production hardware", 1, "production package", productionValue, "production"), ...individualAccessories]
      : individualAccessories;
  }

  const result = [...visibleLines].sort((a, b) => {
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
    { description: "Labour and installation", amount: adjustments.labour || 0, group: "labour" },
    { description: "Transport", amount: adjustments.transport || 0, group: "transport" },
    { description: "Other services", amount: adjustments.service || 0, group: "service" },
    { description: "Markup", amount: adjustments.markup || 0, group: "markup" },
    { description: "Discount", amount: -(adjustments.discount || 0), group: "discount" },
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
    "project" | "layout" | "materials" | "costing" | "quotation"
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
  const [editingQuotationId, setEditingQuotationId] = useState<string | null>(null);
  const [savedQuotations, setSavedQuotations] = useState<any[]>([]);
  const [quotationSearch, setQuotationSearch] = useState("");
  const [savedQuotationsLoading, setSavedQuotationsLoading] = useState(false);
  const [pdfDownload, setPdfDownload] = useState<{
    url: string;
    filename: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (pdfDownload?.url) URL.revokeObjectURL(pdfDownload.url);
    };
  }, [pdfDownload?.url]);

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
          const activeRows = rows.filter(
            (item: CatalogueItem) => item.is_active !== false
          );
          const premiumSinkName = "Premium Black Matte Sink with Faucet";
          const hasPremiumSink = activeRows.some(
            (item: CatalogueItem) =>
              itemName(item).trim().toLowerCase() ===
              premiumSinkName.toLowerCase()
          );

          // Keep this selectable even before it is added to the shared catalogue.
          // Its ID is stable so saved space selections can be restored.
          setCatalogue(
            hasPremiumSink
              ? activeRows
              : [
                  ...activeRows,
                  {
                    id: "kbx-premium-black-matte-sink-faucet",
                    material_name: premiumSinkName,
                    category: "Kitchen Accessories",
                    unit: "set",
                    unit_price: 1800,
                    is_active: true,
                  },
                ]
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

  const calculations = useMemo(
    () =>
      spaces.map((space) =>
        calculateSpace(space, catalogue, {
          includeStone,
          ledStrip,
          ledCase,
          ledCable,
          ledLength,
          includeScrews: true,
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

  // Pre-markup, pre-discount contract base shown in the customer quotation.
  // Accessories are included in this displayed subtotal, but remain outside
  // the markup and discount calculations below, as required by KBX pricing.
  const contractBase = mainTotal + accessoryTotal;

  // Fixed-price accessories are excluded from markup and discount.
  // Markup is applied to the main project work, then discount is applied
  // to that marked-up work. Accessories and commercial expenses are added after.
  const markup =
    (mainTotal * Math.max(0, markupPercent)) / 100;

  const discount =
    ((mainTotal + markup) *
      Math.min(100, Math.max(0, discountPercent))) /
    100;

  const labourTotal = Math.max(0, labour);
  const transportTotal = Math.max(0, transport);
  const serviceTotal = Math.max(0, otherService);

  const grandTotal = Math.max(
    0,
    mainTotal +
      markup -
      discount +
      accessoryTotal +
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

  const addFabricationPanel = () => {
    if (!activeSpace) return;
    const suggested = activeSpace.projectType === "Wardrobe" ? "Wardrobe panel" : activeSpace.projectType === "TV Unit" ? "TV unit panel" : activeSpace.projectType === "Bed" ? "Bed component panel" : activeSpace.projectType === "Door" ? "Door component panel" : "Interior joinery panel";
    updateSpace(activeSpace.id, (space) => ({
      ...space,
      fabricationPanels: [...(space.fabricationPanels || []), { id: uid(), component: suggested, materialId: space.carcassMaterialId || "", width: 60, height: 60, quantity: 1, colour: "" }],
    }));
  };

  const updateFabricationPanel = (panelId: string, updates: Partial<FabricationPanel>) => {
    if (!activeSpace) return;
    updateSpace(activeSpace.id, (space) => ({
      ...space,
      fabricationPanels: (space.fabricationPanels || []).map((panel) => panel.id === panelId ? { ...panel, ...updates } : panel),
    }));
  };

  const addAdditionalMaterial = () => {
    if (!activeSpace) return;
    updateSpace(activeSpace.id, (space) => ({
      ...space,
      additionalMaterials: [...(space.additionalMaterials || []), { id: uid(), catalogueId: "", description: "", quantity: 1, unit: "item(s)", unitPrice: 0 }],
    }));
  };

  const updateAdditionalMaterial = (materialId: string, updates: Partial<AdditionalMaterial>) => {
    if (!activeSpace) return;
    updateSpace(activeSpace.id, (space) => ({
      ...space,
      additionalMaterials: (space.additionalMaterials || []).map((item) => item.id === materialId ? { ...item, ...updates } : item),
    }));
  };

  const addSpace = () => {
    const space = defaultSpace("Kitchen");
    space.projectType = "Kitchen";

    setSpaces((current) => [...current, space]);
    setActiveSpaceId(space.id);
    setTab("project");
  };

  const addConstructionSpace = (projectType: "Bed" | "Door" | "TV Unit") => {
    if (!activeSpace) return;
    const existingCount = spaces.filter((item) => item.projectType === projectType).length;
    const construction = defaultSpace(`${projectType} construction ${existingCount + 1}`);
    construction.projectType = projectType;
    construction.walls = activeSpace.walls.map((wall) => ({ ...wall, id: uid(), name: wall.name || "Wall 1" }));
    construction.carcassMaterialId = activeSpace.carcassMaterialId;
    construction.doorMaterialId = activeSpace.doorMaterialId;
    construction.backMaterialId = activeSpace.backMaterialId;
    construction.notes = "";
    if (projectType === "Bed") {
      construction.bed = { ...activeSpace.bed };
    } else if (projectType === "Door") {
      construction.door = { ...activeSpace.door };
      construction.architraves = (activeSpace.architraves || []).map((item) => ({ ...item, id: uid() }));
    } else {
      construction.tvComponents = (activeSpace.tvComponents || []).map((item) => ({ ...item, id: uid() }));
    }
    setSpaces((current) => [...current, construction]);
    setActiveSpaceId(construction.id);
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

    const assignedWallId = wallId || activeSpace.walls[0]?.id || "";
    const cabinet = defaultCabinet(type, activeSpace, assignedWallId);

    if (baseType(type) === "Loft" && !isIsland(type)) {
      const matchingUpper = [...activeSpace.cabinets].reverse().find(
        (item) => item.wallId === assignedWallId && baseType(item.type) === "WC" && !item.isRemaining
      );
      if (matchingUpper) {
        cabinet.linkedCabinetId = matchingUpper.id;
        cabinet.width = matchingUpper.width;
        cabinet.quantity = matchingUpper.quantity;
        cabinet.isRemaining = false;
        cabinet.name = `Loft above ${matchingUpper.name}`;
      } else {
        cabinet.isRemaining = true;
        cabinet.width = getRemainingWidth(activeSpace, assignedWallId, "loft");
        cabinet.name = "Loft – auto-fit remaining upper run";
      }
    }

    updateSpace(activeSpace.id, (space) => {
      const cabinets = [...space.cabinets, cabinet];
      if (baseType(type) === "WC" && !isIsland(type)) {
        const waitingLoft = cabinets.find(
          (item) => item.id !== cabinet.id && item.wallId === assignedWallId && baseType(item.type) === "Loft" && !item.linkedCabinetId && item.isRemaining
        );
        if (waitingLoft) {
          return {
            ...space,
            cabinets: cabinets.map((item) => item.id === waitingLoft.id
              ? { ...item, linkedCabinetId: cabinet.id, width: cabinet.width, quantity: cabinet.quantity, isRemaining: false, name: `Loft above ${cabinet.name}` }
              : item
            ),
          };
        }
      }
      return { ...space, cabinets };
    });
  };

  /**
   * Add a cabinet using the exact remaining width.
   * Existing remaining cabinet on the same level is replaced.
   * Its width will continue to adjust as other cabinets are edited.
   */
  const addRemainingCabinet = (
    type: CabinetBaseType,
    wallId: string
  ) => {
    if (!activeSpace) return;

    const level =
      type === "Loft" ? "loft" : type === "WC" ? "wc" : "floor";
    const remaining = getRemainingWidth(activeSpace, wallId, level);

    if (remaining <= 0) {
      setMessage(
        level === "loft"
          ? "There is no remaining Loft-level width after TC and existing Loft cabinets."
          : level === "wc"
            ? "There is no remaining WC-level width after TC and existing WC cabinets."
            : "There is no remaining floor length on this wall."
      );
      return;
    }

    const cabinet = defaultCabinet(type, activeSpace, wallId);

    cabinet.name =
      level === "loft"
        ? "Remaining Loft-level length"
        : level === "wc"
          ? "Remaining WC-level length"
          : "Remaining floor length";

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
              : baseType(item.type) === "WC"
                ? "wc"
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

    const nextNumber = activeSpace.walls.reduce((max, wall) => {
      const match = wall.name.match(/wall\s+(\d+)/i);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0) + 1;
    const wall = { id: uid(), name: `Wall ${nextNumber}`, length: 300, height: 270 };

    updateSpace(activeSpace.id, (space) => ({
      ...space,
      walls: [...space.walls, wall],
    }));
    setMessage(`${wall.name} added. A separate wall section has been created below the existing wall sections.`);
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
          ? { ...cabinet, wallId: space.walls.find((wall) => wall.id !== wallId)!.id, isRemaining: false }
          : cabinet
      ),
      wardrobeBoxes: (space.wardrobeBoxes || []).map((box) =>
        box.wallId === wallId ? { ...box, wallId: space.walls.find((wall) => wall.id !== wallId)!.id } : box
      ),
      tvComponents: (space.tvComponents || []).map((component) =>
        component.wallId === wallId ? { ...component, wallId: space.walls.find((wall) => wall.id !== wallId)!.id } : component
      ),
    }));
  };

  const addWardrobeBox = (wallId: string) => {
    if (!activeSpace) return;
    updateSpace(activeSpace.id, (space) => ({
      ...space,
      wardrobeBoxes: [
        ...(space.wardrobeBoxes || []),
        {
          id: uid(), wallId, width: 60, height: 240, depth: 60, quantity: 1,
          doors: 2, glassDoors: 0, hingesPerDoor: 4, shelves: 2, hangerRails: 1,
          drawerCaseEnabled: false, drawerCaseHeight: 60,
          drawerCaseDrawers: 3, drawerCaseMaterialId: space.carcassMaterialId, drawerRail: "undermount", topCompartment50Enabled: false, loftEnabled: false,
          loftHeight: 30, loftDoors: 2, loftGlassDoors: 0, loftHingesPerDoor: 2,
          materialId: space.carcassMaterialId, doorMaterialId: space.doorMaterialId,
          backMaterialId: space.backMaterialId,
        },
      ],
    }));
  };

  const updateArchitrave = (id: string, updates: Partial<ArchitraveSection>) => {
    if (!activeSpace) return;
    updateSpace(activeSpace.id, (space) => ({
      ...space,
      architraves: (space.architraves || []).map((item) => item.id === id ? { ...item, ...updates } : item),
    }));
  };

  const addArchitrave = () => {
    if (!activeSpace) return;
    updateSpace(activeSpace.id, (space) => ({
      ...space,
      architraves: [...(space.architraves || []), { id: uid(), faceWidth: 7, length: 210, quantity: 1, thickness: 18, materialId: "", unitPricePerMetre: 0 }],
    }));
  };

  const removeArchitrave = (id: string) => {
    if (!activeSpace) return;
    updateSpace(activeSpace.id, (space) => ({ ...space, architraves: (space.architraves || []).filter((item) => item.id !== id) }));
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

  const backItems = catalogue.filter((item) => {
    const searchable = `${itemName(item)} ${item.category || ""} ${item.thickness || ""}`.toLowerCase();
    return /board|chipboard|mdf|plywood|laminated|melamine|wood|timber|back panel/.test(searchable);
  });
  const fourMmBackItems = catalogue.filter((item) => {
    const rawThickness = String(item.thickness ?? "").trim();
    return /4\s*mm/i.test(`${itemName(item)} ${rawThickness}`) || Number(rawThickness) === 4;
  });
  const blackFourMmBackItems = fourMmBackItems.filter((item) =>
    /black/i.test(`${itemName(item)} ${item.colour || ""}`)
  );
  const doorBackingItems = blackFourMmBackItems.length ? blackFourMmBackItems : fourMmBackItems;

  const catalogueDoorHinges = catalogue.filter((item) => {
    const searchable = `${itemName(item)} ${item.category || ""} ${item.unit || ""}`.toLowerCase();
    return /hinge/.test(searchable) && !/cabinet|cupboard|wardrobe|kitchen|drawer/.test(searchable);
  });
  const fixedDoorHingeOptions: CatalogueItem[] = [
    { id: "kbx-door-hinge-high", material_name: "High-quality door hinges", category: "door hardware", unit: "set of 2", unit_price: 300 },
    { id: "kbx-door-hinge-low", material_name: "Low-quality door hinges", category: "door hardware", unit: "set of 2", unit_price: 50 },
    { id: "kbx-door-hinge-invisible", material_name: "Invisible door hinges", category: "door hardware", unit: "set", unit_price: 500 },
  ];
  const doorHingeItems = [...catalogueDoorHinges, ...fixedDoorHingeOptions.filter(option => !catalogueDoorHinges.some(item => item.id === option.id || itemName(item).toLowerCase() === itemName(option).toLowerCase()))];
  const catalogueDoorHandles = catalogue.filter((item) => {
    const searchable = `${itemName(item)} ${item.category || ""} ${item.unit || ""}`.toLowerCase();
    return /handle/.test(searchable) && !/cabinet|cupboard|wardrobe|kitchen|profile|aluminium|aluminum/.test(searchable);
  });
  const doorHandleItems = [...catalogueDoorHandles, ...(catalogueDoorHandles.some(item => /door handle/i.test(itemName(item))) ? [] : [{ id: "kbx-door-handle", material_name: "Door handle", category: "door hardware", unit: "piece(s)", unit_price: 500 } as CatalogueItem])];
  const accessoryItemsFromCatalogue = catalogue.filter((item) => {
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

  const accessoryItems = [
    ...accessoryItemsFromCatalogue,
    ...(catalogue.some(item => /black rubber glue/i.test(itemName(item))) ? [] : [{ id: "kbx-black-rubber-glue", material_name: "Black rubber glue", category: "accessory", unit: "piece(s)", unit_price: 100 } as CatalogueItem]),
  ];

  const allDetailedLines: CostLine[] = calculations.flatMap(
    (calculation) => calculation.lines
  );

  const detailedCustomerLines: KBXQuotationLine[] = buildCustomerLines(
    allDetailedLines,
    {
      labour: labourTotal,
      transport: transportTotal,
      service: serviceTotal,
      markup,
      discount,
    }
  );

  const selectedAccessoryLines = detailedCustomerLines.filter(
    (line) => line.group === "accessory"
  );

  const selectedAccessoryTotal = selectedAccessoryLines.reduce(
    (total, line) => total + line.quantity * line.unitPrice,
    0
  );

  // Build customer-facing lines per space. TV units are shown as one production
  // package plus individually itemised fluted panels, glass and LED accessories.
  // The full detailed lines remain available only to the internal costing PDF.
  const customerProjectLines: KBXQuotationLine[] = calculations.flatMap((calculation) =>
    buildCustomerLines(calculation.lines, {}, calculation.space.projectType)
  );
  const commercialCustomerLines = detailedCustomerLines.filter((line) =>
    ["labour", "transport", "service", "markup", "discount"].includes(line.group)
  );
  const customerLines: KBXQuotationLine[] = [...customerProjectLines, ...commercialCustomerLines];

  const quotationData = (): KBXQuotationData => {
    const quotationSpaces: KBXQuotationSpace[] = calculations.map(
      (calculation) => {
        const wallDescription = calculation.space.walls
          .map(
            (wall) =>
              `${wall.name}: ${wall.length}cm length × ${wall.height}cm height`
          )
          .join("; ");

        const cabinetDescription = calculation.space.projectType === "Kitchen" ? calculation.space.cabinets
          .map((cabinet) => {
            const wall = calculation.space.walls.find(
              (item) => item.id === cabinet.wallId
            );

            const width = effectiveCabinetWidth(
              calculation.space,
              cabinet
            );

            return `${cabinet.name} (${cabinet.type}) – ${width.toFixed(1)}W × ${cabinet.height}H × ${cabinet.depth}D cm, Qty ${effectiveCabinetQuantity(calculation.space, cabinet)}${isIsland(cabinet.type) ? " – Island" : ` – ${wall?.name || "Wall"}`}`;
          })
          .join("\n") : "";

        const panelDescription = (calculation.space.fabricationPanels || []).map((panel) => `${panel.component}: ${panel.width}W × ${panel.height}H cm, Qty ${panel.quantity}`).join("\n");
        const spaceNotes = [
          calculation.space.notes,
          calculation.space.projectType === "Kitchen" ? `Wall specifications: ${wallDescription}` : "",
          calculation.space.projectType === "Door" ? `Door specifications: ${calculation.space.door?.quantity || 1} door(s), ${calculation.space.door?.width || 90}W × ${calculation.space.door?.height || 210}H cm; ${calculation.space.door?.leafConstruction === "40mm" ? "two bonded 18mm boards plus one selected black 4mm layer (40mm total)" : "two bonded 18mm boards (36mm total)"}; selected hinge: ${catalogue.find(item => item.id === calculation.space.door?.hingeMaterialId) ? itemName(catalogue.find(item => item.id === calculation.space.door?.hingeMaterialId)!) : "not selected"}; selected handle: ${catalogue.find(item => item.id === calculation.space.door?.handleMaterialId) ? itemName(catalogue.find(item => item.id === calculation.space.door?.handleMaterialId)!) : "not selected"}; architraves: ${(calculation.space.architraves || []).map(a => `${a.length}cm × ${a.faceWidth}cm face × ${a.thickness}mm thick, Qty ${a.quantity}`).join("; ")}${calculation.space.door?.slidingDoor ? `; ${calculation.space.door?.slidingSets || 0} sliding mechanism set(s)` : ""}` : "",
          calculation.space.projectType === "Wardrobe" ? `Wardrobe boxes: ${(calculation.space.wardrobeBoxes||[]).map((b,i)=>`Box ${i+1} on ${calculation.space.walls.find(w=>w.id===b.wallId)?.name||"Wall"}: Qty ${b.quantity}, ${b.width}W × ${b.height}H × ${b.depth}D cm; ${b.doors} wooden doors, ${b.glassDoors} glass doors, ${b.shelves} shelves, ${b.hangerRails} hanger rails${b.drawerCaseEnabled?`; separate drawer case ${b.drawerCaseHeight}cm high with ${b.drawerCaseDrawers} drawers (${b.drawerRail} rails)`:""}${b.loftEnabled?`, dynamic ${b.loftHeight}cm loft with ${b.loftDoors} wooden and ${b.loftGlassDoors} glass doors`:""}`).join("; ")}` : "",
          calculation.space.projectType === "TV Unit" ? `TV components: ${(calculation.space.tvComponents||[]).map(c=>`${c.name} (${c.kind}) on ${calculation.space.walls.find(w=>w.id===c.wallId)?.name||"Wall"}: ${c.width}W × ${c.height}H × ${c.depth}D cm`).join("; ")}` : "",
          calculation.space.projectType === "Bed" ? `Bed: ${calculation.space.bed.width}W × ${calculation.space.bed.length}L cm; frame ${calculation.space.bed.frameThickness}mm; slats ${calculation.space.bed.slatThickness}mm; headboard ${calculation.space.bed.headboardThickness}mm; frame height ${calculation.space.bed.frameHeight}cm; headboard ${calculation.space.bed.headboardHeight}cm; centre rail ${calculation.space.bed.centreRail?"included":"not included"}` : "",

          cabinetDescription ? `Cabinet specifications:\n${cabinetDescription}` : "",
          panelDescription ? `Component panel schedule:\n${panelDescription}` : "",
        ]
          .filter(Boolean)
          .join("\n\n");

        const spaceCustomerLines = buildCustomerLines(
          calculation.lines,
          {},
          calculation.space.projectType
        );

        const spaceMainTotal = spaceCustomerLines
          .filter((line) => line.group !== "accessory")
          .reduce(
            (total, line) => total + line.quantity * line.unitPrice,
            0
          );

        return {
          id: calculation.space.id,
          name: calculation.space.name,
          projectType: calculation.space.projectType,
          lines: spaceCustomerLines,
          internalLines: calculation.lines,
          cutList: (calculation.cutList || []).map((panel) => {
            const material = catalogue.find((item) => item.id === panel.materialId);
            return {
              component: panel.component,
              material: material ? itemName(material) : "Unselected material",
              thickness: material ? `${(boardThicknessCm(material) * 10).toFixed(0)}mm` : "",
              dimensions: `${panel.width.toFixed(1)} × ${panel.height.toFixed(1)}cm`,
              quantity: panel.quantity,
              colour: panel.colour || "",
            };
          }),
          mainProjectCost: spaceMainTotal,
          markup: 0,
          discount: 0,
          accessoryTotal: calculation.accessoryTotal,
          labourTotal: 0,
          transportTotal: 0,
          serviceTotal: 0,
          subtotal:
            spaceCustomerLines.reduce(
              (total, line) => total + line.quantity * line.unitPrice,
              0
            ),
          grandTotal:
            spaceCustomerLines.reduce(
              (total, line) => total + line.quantity * line.unitPrice,
              0
            ),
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
      internalLines: detailedCustomerLines,
      spaces: quotationSpaces,
      mainProjectCost: mainTotal,
      markup,
      discount,
      accessoryTotal: selectedAccessoryTotal,
      subtotal: grandTotal,
      internalSubtotal:
        mainTotal + markup + labourTotal + transportTotal + serviceTotal,
      grandTotal,
      labourTotal,
      transportTotal,
      serviceTotal,
      notes: [
        notes,
        `Other services: ${money(serviceTotal)}`,
      ]
        .filter(Boolean)
        .join("\n"),
      commencement,
      duration,
    };
  };

  const refreshSavedQuotations = async () => {
    setSavedQuotationsLoading(true);
    try {
      const response = await fetch("/api/admin/quotations", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || result.success === false) {
        throw new Error(result.error || result.message || "Could not load saved quotations.");
      }
      const rows = Array.isArray(result.quotations)
        ? result.quotations
        : Array.isArray(result.data)
          ? result.data
          : Array.isArray(result)
            ? result
            : [];
      setSavedQuotations(rows);
    } catch (error) {
      console.error("KBX saved quotations load failed:", error);
      setMessage(error instanceof Error ? error.message : "Could not load saved quotations.");
    } finally {
      setSavedQuotationsLoading(false);
    }
  };

  useEffect(() => {
    void refreshSavedQuotations();
  }, []);

  const saveQuotation = async () => {
    if (!clientName.trim()) {
      setMessage("Enter the client's name before saving this quotation.");
      setTab("project");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      // Save the complete editable estimator state. The PDF quotation data is
      // retained alongside it for reporting, but is not used to rebuild the editor.
      const quotationSnapshot = quotationData();
      const snapshot = {
        // Keep quotation totals at the snapshot root for the existing API's
        // database summary mapping, while retaining the full editable state.
        ...quotationSnapshot,
        schemaVersion: 1,
        estimator: {
          spaces,
          activeSpaceId,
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
        },
        quotation: quotationSnapshot,
      };

      const response = await fetch("/api/admin/quotations", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingQuotationId ? { id: editingQuotationId } : {}),
          quotationNumber,
          clientName: clientName.trim(),
          clientPhone,
          clientEmail,
          projectName,
          projectType: spaces.map((space) => space.projectType).join(", "),
          projectLocation,
          payload: snapshot,
          grandTotal,
        }),
      });
      const result = await response.json();
      if (!response.ok || result.success === false) {
        throw new Error(result.error || result.message || "Unable to save quotation.");
      }

      const saved = result.quotation || result.data || result;
      const savedId = saved.id || result.id || editingQuotationId;
      if (savedId) setEditingQuotationId(savedId);
      const savedNumber = saved.quotation_number || saved.quotationNumber || result.quotationNumber;
      if (savedNumber) setQuotationNumber(savedNumber);
      await refreshSavedQuotations();
      setMessage(
        editingQuotationId
          ? `Changes saved as a new revision of ${savedNumber || quotationNumber}.`
          : `Quotation ${savedNumber || quotationNumber} saved successfully. You can reopen it from Saved Quotations.`
      );
    } catch (error) {
      console.error("KBX quotation save failed:", error);
      setMessage(error instanceof Error ? error.message : "Unable to save quotation.");
    } finally {
      setBusy(false);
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
      if (!response.ok || result.success === false) {
        throw new Error(result.error || result.message || "Could not open this quotation.");
      }
      const record = result.quotation || result.data || result;
      const snapshot = record.payload || result.payload || result.revision?.quotation_snapshot || record.quotation_snapshot;
      const editor = snapshot?.estimator || snapshot;
      if (!editor || !Array.isArray(editor.spaces) || editor.spaces.length === 0) {
        throw new Error("This saved quotation does not contain a restorable estimator snapshot. Older PDF-only records cannot be edited in the estimator.");
      }

      setSpaces(editor.spaces);
      setActiveSpaceId(editor.activeSpaceId || editor.spaces[0].id || "");
      setClientName(editor.clientName ?? record.client_name ?? "");
      setClientPhone(editor.clientPhone ?? record.client_phone ?? "");
      setClientEmail(editor.clientEmail ?? record.client_email ?? "");
      setProjectName(editor.projectName ?? record.project_name ?? "");
      setProjectLocation(editor.projectLocation ?? record.project_location ?? "");
      setPreparedBy(editor.preparedBy ?? record.prepared_by ?? "KBX Spatial Atelier");
      setQuotationNumber(record.quotation_number || editor.quotationNumber || quotationNumber);
      setIssueDate(editor.issueDate || record.issue_date || new Date().toISOString().slice(0, 10));
      setCommencement(editor.commencement ?? record.commencement ?? "");
      setDuration(editor.duration ?? record.duration ?? "");
      setNotes(editor.notes ?? "");
      setLabour(Number(editor.labour ?? 0));
      setTransport(Number(editor.transport ?? 0));
      setOtherService(Number(editor.otherService ?? 0));
      setMarkupPercent(Number(editor.markupPercent ?? 0));
      setDiscountPercent(Number(editor.discountPercent ?? 0));
      setIncludeStone(editor.includeStone ?? true);
      setLedLength(Number(editor.ledLength ?? 0));
      setLedStrip(Boolean(editor.ledStrip));
      setLedCase(Boolean(editor.ledCase));
      setLedCable(Boolean(editor.ledCable));
      setEditingQuotationId(record.id || id);
      setTab("project");
      setPdfDownload(null);
      setMessage(`Opened ${record.quotation_number || editor.quotationNumber || "saved quotation"}. Make your changes and click Save Changes to create the next revision.`);
    } catch (error) {
      console.error("KBX quotation open failed:", error);
      setMessage(error instanceof Error ? error.message : "Could not open this quotation.");
    } finally {
      setBusy(false);
    }
  };

  const startNewQuotation = () => {
    // Start with the same clean estimator defaults as a fresh page visit.
    // Saved quotations remain in Supabase and in the Saved Quotations list.
    const freshSpace = defaultSpace();
    // Keep one fresh project space, but do not carry over the starter cabinet
    // or any of the previous quotation's configured components.
    freshSpace.cabinets = [];

    setEditingQuotationId(null);
    setSpaces([freshSpace]);
    setActiveSpaceId(freshSpace.id);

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

    setTab("project");
    setPdfDownload(null);
    setMessage("A blank quotation is ready. Your previously saved client quotations are still available below.");
    void refreshSavedQuotations();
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
      const result = type === "customer"
        ? await generateCustomerQuotationPdf(data)
        : await generateInternalCostingPdf(data);

      if (!result.bytes || result.bytes.byteLength === 0) {
        throw new Error("The PDF generator returned an empty document.");
      }

      // Keep the generated file URL in the page and expose a real download
      // link. This avoids browsers silently blocking a scripted download
      // initiated after asynchronous PDF generation.
      const safeBytes = new Uint8Array(result.bytes.byteLength);
      safeBytes.set(result.bytes);
      const blob = new Blob([safeBytes.buffer as ArrayBuffer], {
        type: "application/pdf",
      });
      const url = URL.createObjectURL(blob);
      setPdfDownload({
        url,
        filename: result.filename,
        label: type === "customer" ? "Customer quotation" : "Internal costing",
      });

      setMessage(
        type === "customer"
          ? "Customer quotation PDF generated. Use the download link below to save it."
          : "Internal costing PDF generated. Use the download link below to save it."
      );
    } catch (error) {
      console.error(`KBX ${type} PDF generation failed:`, error);
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to generate PDF. Check the browser console for details."
      );
    } finally {
      setBusy(false);
    }
  };

  const tabs = [
    ["project", "Project details"],
    ["layout", "Space & components"],
    ["materials", "Materials & accessories"],
    ["costing", "Internal costing"],
    ["quotation", "Quotation"],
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
        wc: 0,
        loft: 0,
        upperAvailable: wall.length,
        remaining: wall.length,
      };
    }

    const assigned = activeSpace.cabinets
      .filter(
        (cabinet) =>
          !isIsland(cabinet.type) &&
          cabinet.wallId === wall.id &&
          !cabinet.isRemaining
      )
      .map((cabinet) => ({
        ...cabinet,
        width: effectiveCabinetWidth(activeSpace, cabinet),
        quantity: effectiveCabinetQuantity(activeSpace, cabinet),
      }));

    const floor = assigned
      .filter((cabinet) => isFloorType(cabinet.type))
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    const tc = assigned
      .filter((cabinet) => baseType(cabinet.type) === "TC")
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    const wc = assigned
      .filter((cabinet) => baseType(cabinet.type) === "WC")
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    const loft = assigned
      .filter((cabinet) => baseType(cabinet.type) === "Loft")
      .reduce(
        (total, cabinet) => total + cabinet.width * cabinet.quantity,
        0
      );

    return {
      floor,
      wc,
      loft,
      upperAvailable: Math.max(0, wall.length - tc),
      remaining: Math.max(0, wall.length - floor),
    };
  };

  /**
   * Each wall has its own cabinet division.
   * Remaining-length cabinets are always displayed last.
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
              readOnly={cabinet.isRemaining || baseType(cabinet.type) === "Loft"}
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
              ["Hinges per door", "hingesPerDoor"],
              ["Drawers", "drawers"],
              ["Shelves", "shelves"],
              ["Aluminium corners", "aluminiumCorners"],
            ] as const
          ).filter(([label]) => label !== "Drawers" || baseType(cabinet.type) !== "Loft").map(([label, key]) => (
            <label key={key}>
              <span className={labelClass}>{label}</span>
              <input
                className={inputClass}
                type="number"
                min="0"
                value={key === "quantity" ? effectiveCabinetQuantity(activeSpace, cabinet) : cabinet[key]}
                readOnly={key === "quantity" && baseType(cabinet.type) === "Loft" && Boolean(cabinet.linkedCabinetId)}
                onChange={(event) =>
                  updateCabinet(activeSpace.id, cabinet.id, {
                    [key]: num(event.target.value),
                  })
                }
              />
            </label>
          ))}
        </div>

        {baseType(cabinet.type) === "Loft" && !isIsland(cabinet.type) && (
          <label className="mt-3 block max-w-sm">
            <span className={labelClass}>Link loft width to an upper WC cabinet</span>
            <select
              className={inputClass}
              value={cabinet.linkedCabinetId || ""}
              onChange={(event) => {
                const target = activeSpace.cabinets.find((item) => item.id === event.target.value && baseType(item.type) === "WC");
                updateCabinet(activeSpace.id, cabinet.id, target
                  ? { linkedCabinetId: target.id, wallId: target.wallId, width: target.width, quantity: target.quantity, isRemaining: false, name: `Loft above ${target.name}` }
                  : { linkedCabinetId: undefined, isRemaining: true, width: getRemainingWidth(activeSpace, cabinet.wallId, "loft"), name: "Loft – auto-fit remaining upper run" }
                );
              }}
            >
              <option value="">Auto-fit the remaining upper run after TC</option>
              {activeSpace.cabinets.filter((item) => baseType(item.type) === "WC" && item.wallId === cabinet.wallId && !item.isRemaining).map((item) => (
                <option key={item.id} value={item.id}>{item.name} – {item.width}cm wide</option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-neutral-500">The loft width follows the selected WC cabinet automatically; change the loft height and door/hinge/glass selections below.</span>
          </label>
        )}

        {!isIsland(cabinet.type) && (
          <label className="mt-3 block max-w-xs">
            <span className={labelClass}>Assigned wall</span>
            <select
              className={inputClass}
              value={cabinet.wallId}
              onChange={(event) =>
                updateCabinet(activeSpace.id, cabinet.id, {
                  wallId: event.target.value,
                  linkedCabinetId: baseType(cabinet.type) === "Loft" ? undefined : cabinet.linkedCabinetId,
                  isRemaining: baseType(cabinet.type) === "Loft",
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

          {baseType(cabinet.type) === "DC" && cabinet.drawers > 0 && (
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
              type="button"
              onClick={addSpace}
              className="rounded-lg bg-red-800 px-4 py-2.5 text-sm font-semibold text-white"
            >
              + Add space
            </button>

            <button
              type="button"
              onClick={saveQuotation}
              disabled={busy}
              className="rounded-lg bg-red-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Saving…" : editingQuotationId ? "Save Changes" : "Save Quotation"}
            </button>

            {editingQuotationId && (
              <button
                type="button"
                onClick={startNewQuotation}
                disabled={busy}
                className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                New quotation
              </button>
            )}

            <button
              type="button"
              onClick={() => generatePdf("internal")}
              disabled={busy}
              className="rounded-lg border bg-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              Internal costing PDF
            </button>

            <button
              type="button"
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

        <section className="rounded-xl border border-neutral-300 bg-white p-4 md:p-5">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
            <div>
              <h2 className="text-lg font-bold">Saved Quotations</h2>
              <p className="mt-1 text-sm text-neutral-500">Find a client, open an existing quotation, and continue editing its revision history.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={quotationSearch}
                onChange={(event) => setQuotationSearch(event.target.value)}
                placeholder="Search client or quotation number…"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm md:w-80"
              />
              <button
                type="button"
                onClick={() => void refreshSavedQuotations()}
                disabled={savedQuotationsLoading || busy}
                className="rounded-lg border border-neutral-300 px-3 py-2 text-sm font-semibold disabled:opacity-50"
              >
                {savedQuotationsLoading ? "Refreshing…" : "Refresh"}
              </button>
            </div>
          </div>
          <div className="mt-4 divide-y divide-neutral-200">
            {savedQuotationsLoading && savedQuotations.length === 0 ? (
              <p className="py-4 text-sm text-neutral-500">Loading saved quotations…</p>
            ) : savedQuotations.filter((item) => `${item.client_name || ""} ${item.quotation_number || ""} ${item.project_name || ""}`.toLowerCase().includes(quotationSearch.toLowerCase().trim())).length === 0 ? (
              <p className="py-4 text-sm text-neutral-500">No saved quotations match your search.</p>
            ) : (
              savedQuotations
                .filter((item) => `${item.client_name || ""} ${item.quotation_number || ""} ${item.project_name || ""}`.toLowerCase().includes(quotationSearch.toLowerCase().trim()))
                .map((item) => (
                  <div key={item.id} className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <p className="font-semibold">{item.client_name || "Unnamed client"}</p>
                      <p className="text-xs text-neutral-500">{item.quotation_number || "No quotation number"} · {item.project_name || "Untitled project"}</p>
                      <p className="mt-1 text-xs text-neutral-500">{item.status || "draft"} · Revision {item.current_revision_number ?? item.current_version ?? 0} · GH₵ {Number(item.grand_total || 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void openSavedQuotation(item.id)}
                      disabled={busy || !item.id}
                      className="shrink-0 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      Open / Edit
                    </button>
                  </div>
                ))
            )}
          </div>
        </section>

        {pdfDownload && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-900">
            <div>
              <strong>{pdfDownload.label} is ready.</strong>
              <p className="text-xs">{pdfDownload.filename}</p>
            </div>
            <a
              href={pdfDownload.url}
              download={pdfDownload.filename}
              className="rounded-lg bg-neutral-900 px-4 py-2 font-semibold text-white hover:bg-neutral-700"
            >
              Download PDF
            </a>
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
                          name: event.target.value,
                        }))
                      }
                    >
                      {(
                        [
                          "Kitchen",
                          "Wardrobe",
                          "TV Unit",
                          "Bed",
                          "Door",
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
            {(["TV Unit", "Wardrobe"].includes(activeSpace.projectType)) && activeSpace.walls.length > 0 && (
              <div className="rounded-xl border bg-white p-5">
                <h2 className="text-lg font-bold">Wall width and height capacity</h2>
                <p className="mt-1 text-xs text-neutral-500">Each wall is checked against its installed cabinet/component run and maximum height. Green means the dimensions fit; red means the layout exceeds the site dimensions.</p>
                <div className="mt-4 grid gap-3 lg:grid-cols-2">
                  {activeSpace.walls.map((wall) => {
                    const metrics = getSpaceCapacityMetrics(activeSpace, wall);
                    return (
                      <div key={wall.id} className="rounded-lg border p-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <strong className="text-sm">{wall.name}</strong>
                          <span className="text-xs text-neutral-500">{wall.length}cm × {wall.height}cm</span>
                        </div>
                        <div className="space-y-2">
                          {metrics.map((metric) => {
                            const fits = metric.used <= metric.total + 0.001;
                            const remaining = Math.max(0, metric.total - metric.used);
                            const ratio = metric.total > 0 ? Math.min(100, (metric.used / metric.total) * 100) : 0;
                            return (
                              <div key={metric.label} className={`rounded-lg border p-2 text-xs ${fits ? "border-green-300 bg-green-50 text-green-900" : "border-red-300 bg-red-50 text-red-900"}`}>
                                <div className="flex items-center justify-between gap-2">
                                  <strong>{metric.label}</strong>
                                  <span className="font-semibold">{fits ? "Fits" : "Exceeds"}</span>
                                </div>
                                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/80">
                                  <div className={`h-full rounded-full ${fits ? "bg-green-600" : "bg-red-600"}`} style={{ width: `${ratio}%` }} />
                                </div>
                                <p className="mt-1 tabular-nums">{metric.used.toFixed(1)}{metric.unit} used of {metric.total.toFixed(1)}{metric.unit} total · {remaining.toFixed(1)}{metric.unit} remaining</p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {activeSpace.projectType === "Kitchen" ? (<>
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
                  const heightUsage = getKitchenWallHeightUsage(wall, wallCabinets);

                  const wcExceeded =
                    usage.wc > usage.upperAvailable + 0.001;

                  const loftExceeded =
                    usage.loft > usage.upperAvailable + 0.001;

                  const floorExceeded =
                    usage.floor > wall.length + 0.001;

                  const upperExceeded = wcExceeded || loftExceeded;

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
                          floorExceeded || upperExceeded || heightUsage.exceeded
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
                          WC level: {usage.wc.toFixed(1)}cm
                        </span>

                        <span className="block text-xs">
                          Loft level: {usage.loft.toFixed(1)}cm
                        </span>
                        <span className="block text-xs">
                          Vertical arrangement: {heightUsage.used.toFixed(1)}cm used of {wall.height}cm total · {heightUsage.remaining.toFixed(1)}cm remaining
                        </span>

                        {floorExceeded && (
                          <p className="mt-2 font-semibold text-red-800">
                            Warning: Floor cabinets exceed this wall&apos;s available length.
                          </p>
                        )}

                        {wcExceeded && (
                          <p className="mt-2 font-semibold text-red-800">
                            Warning: WC cabinets exceed the available WC-level width after TC.
                          </p>
                        )}

                        {loftExceeded && (
                          <p className="mt-2 font-semibold text-red-800">
                            Warning: Loft cabinets exceed the available Loft-level width after TC.
                          </p>
                        )}
                      </div>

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
                            BC, DC and TC use the floor run. WC and Loft each
                            have an independent upper run; TC width is deducted
                            from both, but WC width does not reduce Loft width.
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
            </>) : activeSpace.projectType === "Door" ? (
              <div className="space-y-5">
                <div className="rounded-xl border bg-white p-5">
                  <h3 className="font-semibold">Door opening / site dimensions</h3>
                  {activeSpace.walls[0] && (() => {
                    const wall = activeSpace.walls[0];
                    const totalDoorWidth = activeSpace.door.width * Math.max(1, activeSpace.door.quantity);
                    const widthFits = totalDoorWidth <= wall.length + 0.001;
                    const heightFits = activeSpace.door.height <= wall.height + 0.001;
                    const fits = widthFits && heightFits;
                    return <>
                      <div className="mt-3 grid gap-3 sm:grid-cols-3">
                        <label><span className={labelClass}>Opening width / wall length (cm)</span><input className={inputClass} type="number" min="1" value={wall.length} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(item => item.id === wall.id ? { ...item, length: num(e.target.value) } : item) }))} /></label>
                        <label><span className={labelClass}>Opening / wall height (cm)</span><input className={inputClass} type="number" min="1" value={wall.height} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(item => item.id === wall.id ? { ...item, height: num(e.target.value) } : item) }))} /></label>
                        <label><span className={labelClass}>Wall / opening name</span><input className={inputClass} value={wall.name} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(item => item.id === wall.id ? { ...item, name: e.target.value } : item) }))} /></label>
                      </div>
                      <div className={`mt-3 rounded-lg border p-3 text-sm ${fits ? "border-green-300 bg-green-50 text-green-800" : "border-red-300 bg-red-50 text-red-800"}`}>
                        <strong>{fits ? "Door dimensions fit" : "Door dimensions exceed the site opening"}</strong>
                        <p className="mt-1">Width: {totalDoorWidth.toFixed(1)}cm used ({activeSpace.door.quantity} × {activeSpace.door.width}cm) of {wall.length}cm total · {Math.max(0, wall.length - totalDoorWidth).toFixed(1)}cm remaining. Height: {activeSpace.door.height.toFixed(1)}cm used of {wall.height}cm total · {Math.max(0, wall.height - activeSpace.door.height).toFixed(1)}cm remaining.</p>
                      </div>
                    </>;
                  })()}
                </div>
                <div className="rounded-xl border bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">{activeSpace.name} – door leaf specification</h2><button type="button" onClick={() => addConstructionSpace("Door")} className="rounded-lg bg-red-800 px-3 py-2 text-xs font-semibold text-white">+ Add another door construction</button></div>
                  <p className="mt-2 text-sm text-neutral-600">Choose the actual leaf construction. 36mm uses two bonded 18mm boards. 40mm uses the same two 18mm boards plus one selected black 4mm back layer. The selected back-panel board in Default materials is used for that third layer.</p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <label><span className={labelClass}>Door leaf width (cm)</span><input className={inputClass} type="number" min="1" value={activeSpace.door.width} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, width: num(e.target.value) } }))} /></label>
                    <label><span className={labelClass}>Door leaf height (cm)</span><input className={inputClass} type="number" min="1" value={activeSpace.door.height} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, height: num(e.target.value) } }))} /></label>
                    <label><span className={labelClass}>Number of doors</span><input className={inputClass} type="number" min="1" step="1" value={activeSpace.door.quantity} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, quantity: Math.max(1, Math.floor(num(e.target.value, 1))) } }))} /></label>
                    <label><span className={labelClass}>Door leaf construction</span><select className={inputClass} value={activeSpace.door.leafConstruction} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, leafConstruction: e.target.value as DoorSpec["leafConstruction"] } }))}><option value="36mm">36mm – 2 × 18mm boards</option><option value="40mm">40mm – 2 × 18mm + black 4mm layer</option></select></label>
                    <label><span className={labelClass}>Door leaf board type (18mm)</span><select className={inputClass} value={activeSpace.door.leafMaterialId || activeSpace.doorMaterialId || activeSpace.carcassMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, leafMaterialId: e.target.value } }))}><option value="">Use default door board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>
                    {activeSpace.door.leafConstruction === "40mm" && <label><span className={labelClass}>Black 4mm backing board</span><select className={inputClass} value={activeSpace.door.leafBackMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, leafBackMaterialId: e.target.value } }))}><option value="">Select black 4mm board</option>{doorBackingItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>}
                    <label><span className={labelClass}>Door hinge type</span><select className={inputClass} value={activeSpace.door.hingeMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, hingeMaterialId: e.target.value } }))}><option value="">Select door hinge from catalogue</option>{doorHingeItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))} / {item.unit || "piece(s)"}</option>)}</select></label>
                    <label><span className={labelClass}>Door handle / handle set</span><select className={inputClass} value={activeSpace.door.handleMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, handleMaterialId: e.target.value } }))}><option value="">Select door handle from catalogue</option>{doorHandleItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))} / {item.unit || "piece(s)"}</option>)}</select></label>
                    <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" checked={activeSpace.door.slidingDoor} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, slidingDoor: e.target.checked, slidingSets: e.target.checked ? Math.max(1, space.door.slidingSets || 1) : 0 } }))} />Sliding door mechanism</label>
                    {activeSpace.door.slidingDoor && <label><span className={labelClass}>Sliding mechanism sets</span><input className={inputClass} type="number" min="1" step="1" value={activeSpace.door.slidingSets} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, slidingSets: Math.max(1, Math.floor(num(e.target.value, 1))) } }))} /></label>}
                  </div>
                  <div className="mt-4 rounded-lg bg-neutral-50 p-3 text-sm text-neutral-700">
                    <strong>Automatic leaf schedule:</strong> {activeSpace.door.quantity * (activeSpace.door.leafConstruction === "40mm" ? 3 : 2)} board panels total. Each leaf is {activeSpace.door.width}W × {activeSpace.door.height}H cm and {activeSpace.door.leafConstruction} thick.
                    {activeSpace.door.leafConstruction === "40mm" && <p className="mt-1 text-red-700">Select a black 4mm material in Default materials for the extra layer. The selected material is used in the cost and cut list.</p>}
                  </div>
                </div>

                <div className="rounded-xl border bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Architrave sizes and lengths</h3><p className="mt-1 text-xs text-neutral-500">Enter every architrave length separately, with its face width, thickness, quantity and price per metre.</p></div><button onClick={addArchitrave} className="rounded-lg bg-red-800 px-3 py-2 text-xs font-semibold text-white">+ Add architrave size</button></div>
                  <div className="mt-4 space-y-3">
                    {(activeSpace.architraves || []).map((item, index) => (
                      <div key={item.id} className="rounded-lg border p-3">
                        <div className="mb-2 flex items-center justify-between"><strong className="text-sm">Architrave section {index + 1}</strong><button onClick={() => removeArchitrave(item.id)} className="text-xs text-red-700">Remove</button></div>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                          <label><span className={labelClass}>Face width (cm)</span><input className={inputClass} type="number" min="0" step="0.1" value={item.faceWidth} onChange={e => updateArchitrave(item.id, { faceWidth: num(e.target.value) })} /></label>
                          <label><span className={labelClass}>Length (cm)</span><input className={inputClass} type="number" min="0" step="0.1" value={item.length} onChange={e => updateArchitrave(item.id, { length: num(e.target.value) })} /></label>
                          <label><span className={labelClass}>Quantity</span><input className={inputClass} type="number" min="0" step="1" value={item.quantity} onChange={e => updateArchitrave(item.id, { quantity: Math.max(0, Math.floor(num(e.target.value))) })} /></label>
                          <label><span className={labelClass}>Thickness (mm)</span><input className={inputClass} type="number" min="0" step="0.1" value={item.thickness} onChange={e => updateArchitrave(item.id, { thickness: num(e.target.value) })} /></label>
                          <label><span className={labelClass}>Architrave stock board</span><select className={inputClass} value={item.materialId || ""} onChange={e => updateArchitrave(item.id, { materialId: e.target.value })}><option value="">Manual price / metre</option>{backItems.map(board => <option key={board.id} value={board.id}>{itemName(board)} – {money(itemPrice(board))}</option>)}</select></label>
                          {!item.materialId && <label><span className={labelClass}>Price / metre (GH₵)</span><input className={inputClass} type="number" min="0" step="0.01" value={item.unitPricePerMetre} onChange={e => updateArchitrave(item.id, { unitPricePerMetre: num(e.target.value) })} /></label>}
                        </div>
                        <p className="mt-2 text-xs text-neutral-500">Calculated length: {(item.length * item.quantity / 100).toFixed(2)} linear metres. When a stock board is selected, sheet quantity and board cost are calculated by nesting this section ({item.length} × {item.faceWidth}cm, quantity {item.quantity}).</p>
                      </div>
                    ))}
                    {(activeSpace.architraves || []).length === 0 && <p className="rounded-lg border border-dashed p-3 text-sm text-neutral-500">No architrave sections added. Add each required length and quantity.</p>}
                  </div>
                </div>
                <div className="rounded-xl border bg-white p-5"><h3 className="font-bold">Door production hardware</h3><p className="mt-2 text-sm text-neutral-600">Door projects use the selected entrance/door hinge and handle catalogue items, not cabinet hinges or cabinet push-to-open mechanisms. The estimator plans three hinges per leaf, converting the quantity into catalogue pairs or packs where the unit specifies them. One selected handle or handle set is costed per door leaf. Sliding mechanisms remain separate.</p></div>
              </div>
            ) : activeSpace.projectType === "Wardrobe" ? (
              <div className="space-y-5">
                <div className="rounded-xl border bg-white p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">Wardrobe site walls</h3>
                      <p className="mt-1 text-xs text-neutral-500">Each wall is estimated independently. Boxes are listed under their assigned wall, and their quantities are included in wall usage and material take-off.</p>
                    </div>
                    <button onClick={addWall} className="rounded-lg border px-3 py-2 text-xs font-semibold">+ Add wall</button>
                  </div>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    {activeSpace.walls.map((wall) => (
                      <div key={wall.id} className="rounded-lg border p-3">
                        <div className="mb-2 flex items-center justify-between"><strong className="text-sm">{wall.name}</strong><button onClick={() => removeWall(wall.id)} className="text-xs text-red-700">Remove wall</button></div>
                        <div className="grid grid-cols-3 gap-2">
                          <label><span className={labelClass}>Wall name</span><input className={inputClass} value={wall.name} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(w => w.id === wall.id ? { ...w, name: e.target.value } : w) }))} /></label>
                          <label><span className={labelClass}>Length (cm)</span><input className={inputClass} type="number" min="0" value={wall.length} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(w => w.id === wall.id ? { ...w, length: num(e.target.value) } : w) }))} /></label>
                          <label><span className={labelClass}>Height (cm)</span><input className={inputClass} type="number" min="0" value={wall.height} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(w => w.id === wall.id ? { ...w, height: num(e.target.value) } : w) }))} /></label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border bg-white p-5">
                  <h2 className="text-lg font-bold">{activeSpace.name} – wardrobe box planner</h2>
                  <p className="mt-1 text-sm text-neutral-600">A wardrobe box is a carcass with its own door, back-panel and optional drawer-case and loft selections. Drawer cases are separate inserts and automatically use the wardrobe box internal width. Loft width follows the wardrobe box width.</p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-neutral-50 p-3">
                    <span className="text-xs font-semibold text-neutral-700">Separate wardrobe wall sections: {activeSpace.walls.length}</span>
                    <button onClick={addWall} className="rounded-lg border border-red-800 px-3 py-2 text-xs font-bold text-red-800">+ Add another wardrobe wall</button>
                  </div>
                </div>

                {activeSpace.walls.map((wall) => {
                  const wallBoxes = (activeSpace.wardrobeBoxes || []).filter(box => box.wallId === wall.id);
                  const usedWidth = wallBoxes.reduce((sum, box) => sum + box.width * Math.max(1, Math.floor(box.quantity || 1)), 0);
                  return (
                    <div key={wall.id} className="rounded-xl border-2 border-neutral-200 bg-neutral-50 p-4">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div><h3 className="text-base font-bold">{wall.name} – wardrobe box section</h3><div className={`mt-1 rounded-lg border px-3 py-2 text-xs ${usedWidth <= wall.length + 0.001 ? "border-green-300 bg-green-50 text-green-800" : "border-red-300 bg-red-50 text-red-800"}`}><strong>{usedWidth <= wall.length + 0.001 ? "Wardrobe width fits" : "Wardrobe width exceeds wall"}</strong><p>{usedWidth.toFixed(1)}cm used of {wall.length}cm total · {Math.max(0, wall.length - usedWidth).toFixed(1)}cm remaining · wall height {wall.height}cm</p></div></div>
                        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold">{wallBoxes.length} wardrobe box(es)</span>
                      </div>

                      {wallBoxes.map((box, index) => {
                        const carcassItem = catalogue.find(item => item.id === (box.materialId || activeSpace.carcassMaterialId));
                        const carcassThickness = boardThicknessCm(carcassItem, 1.8);
                        const internalWidth = Math.max(0, box.width - 2 * carcassThickness);
                        const totalHeight = box.height + (box.loftEnabled ? box.loftHeight : 0);
                        const exceedsWallHeight = totalHeight > wall.height + 0.001;
                        const bodyHeight = Math.max(0, box.height);
                        const drawerTooTall = box.drawerCaseEnabled && box.drawerCaseHeight > bodyHeight + 0.001;
                        return (
                          <div key={box.id} className="mb-4 rounded-xl border bg-white p-4">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                              <div><strong>Wardrobe box {index + 1}</strong><p className="text-xs text-neutral-500">Assigned to {wall.name} · Internal width approximately {internalWidth.toFixed(1)}cm</p></div>
                              <div className="flex items-center gap-3">
                                <select aria-label="Move wardrobe box to wall" className="rounded-lg border px-2 py-2 text-xs" value={box.wallId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, wallId: e.target.value } : item) }))}>{activeSpace.walls.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                                <button onClick={() => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.filter(item => item.id !== box.id) }))} className="text-xs font-semibold text-red-700">Remove box</button>
                              </div>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                              {([ ["Width (cm)", "width"], ["Height (cm)", "height"], ["Depth incl. doors (cm)", "depth"], ["Quantity", "quantity"], ["Wooden doors", "doors"], ["Glass doors", "glassDoors"], ["Hinges per door (wooden / glass)", "hingesPerDoor"], ["Internal shelves", "shelves"], ["Hanger rails", "hangerRails"] ] as const).map(([label, key]) => (
                                <label key={key}><span className={labelClass}>{label}</span><input className={inputClass} type="number" min="0" step="1" value={box[key]} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, [key]: key === "quantity" ? Math.max(1, Math.floor(num(e.target.value, 1))) : key === "hingesPerDoor" ? Math.max(0, Math.floor(num(e.target.value))) : Math.max(0, num(e.target.value)) } : item) }))} /></label>
                              ))}
                              <label><span className={labelClass}>Carcass board</span><select className={inputClass} value={box.materialId || activeSpace.carcassMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, materialId: e.target.value } : item) }))}><option value="">Select carcass board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>
                              <label><span className={labelClass}>Door / drawer-front board</span><select className={inputClass} value={box.doorMaterialId || activeSpace.doorMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, doorMaterialId: e.target.value } : item) }))}><option value="">Use default door board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>
                              <label><span className={labelClass}>Back-panel board type</span><select className={inputClass} value={box.backMaterialId || activeSpace.backMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, backMaterialId: e.target.value } : item) }))}><option value="">Select back-panel board</option>{backItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>
                              <label className="flex items-center gap-2 rounded-lg border p-3 text-sm"><input type="checkbox" checked={!!box.topCompartment50Enabled} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, topCompartment50Enabled: e.target.checked } : item) }))} />Add 50cm top shelf compartment (within wardrobe height)</label>
                            </div>

                            {box.topCompartment50Enabled && <p className="mt-2 rounded-lg bg-neutral-50 p-3 text-xs text-neutral-600">One horizontal shelf is added 50cm below the top. For a 240cm wardrobe box, the upper compartment is 50cm and the remaining lower space is 190cm. No extra height or loft is added.</p>}
                            <div className="mt-4">
                              <label className="flex items-center gap-2 rounded-lg border p-3 text-sm"><input type="checkbox" checked={box.drawerCaseEnabled} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, drawerCaseEnabled: e.target.checked } : item) }))} />Include separate drawer case insert</label>
                            </div>

                            {box.drawerCaseEnabled && (
                              <div className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                                <h4 className="font-semibold">Drawer case insert</h4>
                                <p className="mt-1 text-xs text-neutral-600">The drawer case is a separate box fitted inside the wardrobe. Its width automatically follows the internal wardrobe width ({internalWidth.toFixed(1)}cm).</p>
                                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                                  <label><span className={labelClass}>Drawer-case height (cm)</span><input className={inputClass} type="number" min="1" value={box.drawerCaseHeight} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, drawerCaseHeight: Math.max(0, num(e.target.value)) } : item) }))} /></label>
                                  <label><span className={labelClass}>Drawer-case / drawer-box board type</span><select className={inputClass} value={box.drawerCaseMaterialId || box.materialId || activeSpace.carcassMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, drawerCaseMaterialId: e.target.value } : item) }))}><option value="">Use carcass board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>
                                  <label><span className={labelClass}>Number of drawers</span><input className={inputClass} type="number" min="0" step="1" value={box.drawerCaseDrawers} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, drawerCaseDrawers: Math.max(0, Math.floor(num(e.target.value))) } : item) }))} /></label>
                                  {box.drawerCaseDrawers > 0 && <label><span className={labelClass}>Drawer rail type</span><select className={inputClass} value={box.drawerRail} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, drawerRail: e.target.value as DrawerRail } : item) }))}><option value="undermount">Undermount – GH₵230 / pair</option><option value="push">Push-to-open – GH₵60 / pair</option><option value="standard">Standard – GH₵50 / pair</option></select></label>}
                                </div>
                                <p className="mt-2 text-xs text-neutral-600">The {box.drawerCaseHeight}cm case is divided into {Math.max(1, Math.floor(box.drawerCaseDrawers))} equal drawer openings with 4mm reveals between fronts. Each drawer box is sized from the case&apos;s clear internal width, less 21mm runner clearance on each side.</p>
                                {drawerTooTall && <p className="mt-2 rounded-lg border border-red-300 bg-red-50 p-2 text-sm font-semibold text-red-700">Drawer-case height exceeds the available wardrobe body height ({bodyHeight}cm).</p>}
                              </div>
                            )}

                            <div className="mt-4 rounded-lg border p-3">
                              <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={box.loftEnabled} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, loftEnabled: e.target.checked } : item) }))} />Add loft above this wardrobe box</label>
                              {box.loftEnabled && (
                                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                  <label><span className={labelClass}>Loft height (cm)</span><input className={inputClass} type="number" min="1" value={box.loftHeight} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, loftHeight: Math.max(0, num(e.target.value)) } : item) }))} /></label>
                                  <label><span className={labelClass}>Loft wooden doors</span><input className={inputClass} type="number" min="0" value={box.loftDoors} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, loftDoors: Math.max(0, num(e.target.value)) } : item) }))} /></label>
                                  <label><span className={labelClass}>Loft glass doors</span><input className={inputClass} type="number" min="0" value={box.loftGlassDoors} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, loftGlassDoors: Math.max(0, num(e.target.value)) } : item) }))} /></label>
                                  <label><span className={labelClass}>Loft hinges per door</span><input className={inputClass} type="number" min="0" value={box.loftHingesPerDoor} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, loftHingesPerDoor: Math.max(0, num(e.target.value)) } : item) }))} /></label>
                                </div>
                              )}
                              <p className="mt-2 text-xs text-neutral-500">Loft width is automatically {box.width}cm, matching the main wardrobe box. Loft drawers are not included.</p>
                            </div>

                            <div className={`mt-3 rounded-lg border p-3 text-sm ${exceedsWallHeight ? "border-red-300 bg-red-50 text-red-800" : "border-green-300 bg-green-50 text-green-800"}`}>
                              <strong>{exceedsWallHeight ? "Wardrobe / loft height exceeds wall" : "Wardrobe / loft height fits"}</strong>
                              <p className="mt-1">{totalHeight.toFixed(1)}cm used of {wall.height}cm total · {Math.max(0, wall.height - totalHeight).toFixed(1)}cm remaining.</p>
                              {exceedsWallHeight && <p className="mt-1 font-semibold">Reduce the loft height or wardrobe body height.</p>}
                            </div>
                            <p className="mt-3 rounded-lg bg-neutral-50 p-3 text-xs text-neutral-600">Estimated hanger rail: {((internalWidth / 100) * box.hangerRails * box.quantity).toFixed(2)}m for this box quantity. Main doors: {box.doors + box.glassDoors}; loft doors: {box.loftEnabled ? box.loftDoors + box.loftGlassDoors : 0}. Example: 2 doors × 4 hinges per door = 8 individual hinges = 4 packs at GH₵50 per 2-hinge pack. Back panels are costed using the selected board type.</p>
                          </div>
                        );
                      })}

                      {wallBoxes.length === 0 && <p className="rounded-lg border border-dashed bg-white p-4 text-sm text-neutral-500">No wardrobe boxes assigned to {wall.name} yet.</p>}
                      <div className="flex justify-start pt-1">
                        <button onClick={() => addWardrobeBox(wall.id)} className="rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold text-white">+ Add wardrobe box to {wall.name}</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : activeSpace.projectType === "TV Unit" ? (
              <div className="space-y-5">
                <div className="rounded-xl border bg-white p-5">
                  <div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold">TV media-wall dimensions</h3><p className="mt-1 text-xs text-neutral-500">Use separate walls for corner or multi-wall media units.</p></div><button onClick={addWall} className="rounded-lg border px-3 py-2 text-xs font-semibold">+ Add wall</button></div>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">{activeSpace.walls.map(wall => {
                    const assigned = (activeSpace.tvComponents || []).filter(component => component.wallId === wall.id);
                    const cabinetRun = assigned.filter(component => ["Tall unit", "TV console"].includes(component.kind)).reduce((sum, component) => sum + component.width * component.quantity, 0);
                    const largestComponentWidth = assigned.reduce((max, component) => Math.max(max, component.width), 0);
                    const tallestComponentHeight = assigned.reduce((max, component) => Math.max(max, component.height), 0);
                    const fits = cabinetRun <= wall.length + 0.001 && largestComponentWidth <= wall.length + 0.001 && tallestComponentHeight <= wall.height + 0.001;
                    return <div key={wall.id} className="rounded-lg border p-3"><div className="mb-2 flex justify-between"><strong className="text-sm">{wall.name}</strong><button onClick={() => removeWall(wall.id)} className="text-xs text-red-700">Remove wall</button></div><div className="grid grid-cols-3 gap-2"><label><span className={labelClass}>Name</span><input className={inputClass} value={wall.name} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(x => x.id === wall.id ? { ...x, name: e.target.value } : x) }))} /></label><label><span className={labelClass}>Length (cm)</span><input className={inputClass} type="number" value={wall.length} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(x => x.id === wall.id ? { ...x, length: num(e.target.value) } : x) }))} /></label><label><span className={labelClass}>Height (cm)</span><input className={inputClass} type="number" value={wall.height} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(x => x.id === wall.id ? { ...x, height: num(e.target.value) } : x) }))} /></label></div><div className={`mt-3 rounded-lg border p-2 text-xs ${fits ? "border-green-300 bg-green-50 text-green-800" : "border-red-300 bg-red-50 text-red-800"}`}><strong>{fits ? "Components fit this wall" : "One or more components exceed this wall"}</strong><p className="mt-1">Cabinet run: {cabinetRun.toFixed(1)}cm used of {wall.length}cm ({Math.max(0, wall.length - cabinetRun).toFixed(1)}cm remaining). Largest component width: {largestComponentWidth.toFixed(1)}cm. Tallest component: {tallestComponentHeight.toFixed(1)}cm used of {wall.height}cm total · {Math.max(0, wall.height - tallestComponentHeight).toFixed(1)}cm remaining vertically.</p></div></div>;
                  })}</div>
                </div>

                <div className="rounded-xl border bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">{activeSpace.name} – TV media wall planner</h2><p className="mt-1 text-sm text-neutral-600">Plan each console, tall unit, backdrop, fluted panel, floating shelf and stone worktop as a separate component. Material selection is split into carcass, door/front and back-panel boards.</p></div></div>
                </div>

                {(activeSpace.tvComponents || []).map((component, index) => {
                  const isFloating = component.kind === "Floating shelf";
                  const isBackdrop = component.kind === "Backdrop";
                  const isFluted = component.kind === "Fluted panel";
                  const isStone = component.kind === "Stone worktop";
                  return (
                    <div key={component.id} className="rounded-xl border bg-white p-4">
                      <div className="mb-3 flex items-center justify-between"><div><strong>TV component {index + 1}: {component.name || component.kind}</strong><p className="text-xs text-neutral-500">{activeSpace.walls.find(w => w.id === component.wallId)?.name || "Wall not assigned"}</p></div><button onClick={() => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.filter(item => item.id !== component.id) }))} className="text-xs font-semibold text-red-700">Remove</button></div>

                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <label><span className={labelClass}>Component name</span><input className={inputClass} value={component.name} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, name: e.target.value } : item) }))} /></label>
                        <label><span className={labelClass}>Component type</span><select className={inputClass} value={component.kind} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, kind: e.target.value as TvComponent["kind"], name: e.target.value } : item) }))}>{["Tall unit", "TV console", "Backdrop", "Fluted panel", "Floating shelf", "Stone worktop"].map(value => <option key={value}>{value}</option>)}</select></label>
                        <label><span className={labelClass}>Assigned wall</span><select className={inputClass} value={component.wallId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, wallId: e.target.value } : item) }))}>{activeSpace.walls.map(wall => <option key={wall.id} value={wall.id}>{wall.name}</option>)}</select></label>
                        {([ [isFloating ? "Shelf length (cm)" : "Width (cm)", "width"], ...(!isFloating ? [["Height (cm)", "height"] as const] : []), ...(!isBackdrop ? [["Depth / width (cm)", "depth"] as const] : []), ...(!isFluted ? [["Quantity", "quantity"] as const] : []) ] as const).map(([label, key]) => <label key={key}><span className={labelClass}>{label}</span><input className={inputClass} type="number" min="0" value={component[key]} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, [key]: Math.max(0, num(e.target.value)) } : item) }))} /></label>)}
                        {isFluted && <div className="rounded-lg border bg-neutral-50 p-3 text-sm sm:col-span-2"><strong>Automatic fluted-panel take-off</strong><p className="mt-1 text-xs text-neutral-600">Stock panel: 16cm wide × 300cm high. Required quantity is calculated from the entered wall width and height; no door count or manual panel quantity is required.</p><p className="mt-2">Calculated panels: <strong>{Math.ceil(Math.max(0, component.width) / 16) * Math.ceil(Math.max(0, component.height) / 300)}</strong></p></div>}
                        {!isFloating && !isBackdrop && !isFluted && !isStone && <><label><span className={labelClass}>Internal divisions</span><input className={inputClass} type="number" min="0" value={component.divisions} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, divisions: num(e.target.value) } : item) }))} /></label><label><span className={labelClass}>Internal shelves</span><input className={inputClass} type="number" min="0" value={component.shelves} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, shelves: num(e.target.value) } : item) }))} /></label><label><span className={labelClass}>Drawers</span><input className={inputClass} type="number" min="0" value={component.drawers} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, drawers: num(e.target.value) } : item) }))} /></label><label><span className={labelClass}>Wooden doors</span><input className={inputClass} type="number" min="0" value={component.doors} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, doors: num(e.target.value) } : item) }))} /></label><label><span className={labelClass}>Glass doors</span><input className={inputClass} type="number" min="0" value={component.glassDoors} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, glassDoors: num(e.target.value) } : item) }))} /></label><label><span className={labelClass}>Hinges per door</span><input className={inputClass} type="number" min="0" value={component.hingesPerDoor} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, hingesPerDoor: num(e.target.value) } : item) }))} /></label>{component.drawers > 0 && <label><span className={labelClass}>Drawer rail type</span><select className={inputClass} value={component.drawerRail} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, drawerRail: e.target.value as DrawerRail } : item) }))}><option value="undermount">Undermount – GH₵230 / pair</option><option value="push">Push-to-open – GH₵60 / pair</option><option value="standard">Standard – GH₵50 / pair</option></select></label>}</>}
                      </div>

                      {!isFluted && !isStone && <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {isBackdrop && <label><span className={labelClass}>Backdrop Wood Panel</span><select className={inputClass} value={component.materialId || ""} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, materialId: e.target.value } : item) }))}><option value="">Select backdrop wood board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>}
                        {isBackdrop && <label><span className={labelClass}>Backdrop colour / finish</span><input className={inputClass} value={component.colour || ""} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, colour: e.target.value } : item) }))} placeholder="e.g. walnut, matte black" /></label>}
                        {!isFloating && !isBackdrop && <label><span className={labelClass}>Carcass board</span><select className={inputClass} value={component.materialId || activeSpace.carcassMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, materialId: e.target.value } : item) }))}><option value="">Select carcass board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>}
                        {!isFloating && !isBackdrop && <label><span className={labelClass}>Door / drawer-front board</span><select className={inputClass} value={component.doorMaterialId || activeSpace.doorMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, doorMaterialId: e.target.value } : item) }))}><option value="">Use default door board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>}
                        {!isBackdrop && !isFloating && <label><span className={labelClass}>Back-panel board</span><select className={inputClass} value={component.backMaterialId || activeSpace.backMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, backMaterialId: e.target.value } : item) }))}><option value="">Select back-panel material</option>{backItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>}
                      </div>}

                      {isFloating && <div className="mt-4 rounded-lg border p-3"><label className="mb-3 block max-w-sm"><span className={labelClass}>Shelf colour / finish</span><input className={inputClass} value={component.colour || ""} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, colour: e.target.value } : item) }))} placeholder="e.g. matte white, walnut" /></label><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={component.doubleThickness} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, doubleThickness: e.target.checked } : item) }))} />Double-fluted 18mm shelf</label><p className="mt-2 text-xs text-neutral-600">{component.doubleThickness ? "36mm total thickness (2 × 18mm boards)." : "18mm total thickness (1 × 18mm board)."} Enter the shelf length and depth above; the cut list uses those exact dimensions.</p><label className="mt-3 block max-w-sm"><span className={labelClass}>Shelf board</span><select className={inputClass} value={component.materialId || activeSpace.carcassMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, materialId: e.target.value } : item) }))}><option value="">Select shelf board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label></div>}

                      {!isStone && <div className="mt-4 rounded-lg border p-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={component.ledEnabled} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, ledEnabled: e.target.checked } : item) }))} />Include LED lighting on this component (customer accessory)</label>{component.ledEnabled && <label className="mt-3 block max-w-xs"><span className={labelClass}>LED run length (metres)</span><input className={inputClass} type="number" min="0" step="0.1" value={component.ledLength} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, ledLength: num(e.target.value) } : item) }))} /></label>}</div>}
                    </div>
                  );
                })}
                <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => addConstructionSpace("TV Unit")} className="rounded-lg border border-red-800 px-4 py-2 text-sm font-semibold text-red-800">+ Add another TV Unit construction</button><button onClick={() => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: [...(space.tvComponents || []), { id: uid(), wallId: space.walls[0]?.id || "", name: "TV console", kind: "TV console", width: 180, height: 45, depth: 45, quantity: 1, divisions: 3, panelWidth: 16, panelLength: 305, panelUnitPrice: 95, hingesPerDoor: 2, drawers: 2, doors: 0, glassDoors: 0, shelves: 1, drawerRail: "undermount", doubleThickness: false, ledEnabled: false, ledLength: 0, materialId: space.carcassMaterialId, doorMaterialId: space.doorMaterialId, backMaterialId: space.backMaterialId, colour: "" }] }))} className="rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold text-white">+ Add TV Unit Component</button></div>
                <div className="rounded-xl border bg-white p-4"><h3 className="font-semibold">Media equipment, ventilation and installation notes</h3><textarea className={`${inputClass} mt-3`} rows={4} value={activeSpace.notes} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, notes: e.target.value }))} placeholder="TV width/height, soundbar, decoder, console, router, ventilation openings, cable routes, access panels, wall construction and fixing requirements…" /></div>
              </div>
            ) : activeSpace.projectType === "Bed" ? (
              <div className="space-y-5">
                <div className="rounded-xl border bg-white p-5">
                  <h3 className="font-semibold">Bed / headboard wall capacity</h3>
                  {activeSpace.walls[0] && (() => {
                    const wall = activeSpace.walls[0];
                    const bedInstalledWidth = Math.max(
                      activeSpace.bed.width,
                      activeSpace.bed.wallCladding ? activeSpace.bed.wallCladdingWidth : 0
                    );
                    const widthFits = bedInstalledWidth <= wall.length + 0.001;
                    const bedVerticalUsed = Math.max(
                      activeSpace.bed.frameHeight,
                      activeSpace.bed.headboardHeight,
                      activeSpace.bed.wallCladding ? activeSpace.bed.wallCladdingHeight : 0
                    );
                    const heightFits = bedVerticalUsed <= wall.height + 0.001;
                    const fits = widthFits && heightFits;
                    return <>
                      <div className="mt-3 grid gap-3 sm:grid-cols-3">
                        <label><span className={labelClass}>Wall width / length (cm)</span><input className={inputClass} type="number" min="1" value={wall.length} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(item => item.id === wall.id ? { ...item, length: num(e.target.value) } : item) }))} /></label>
                        <label><span className={labelClass}>Wall height (cm)</span><input className={inputClass} type="number" min="1" value={wall.height} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(item => item.id === wall.id ? { ...item, height: num(e.target.value) } : item) }))} /></label>
                        <label><span className={labelClass}>Wall name</span><input className={inputClass} value={wall.name} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(item => item.id === wall.id ? { ...item, name: e.target.value } : item) }))} /></label>
                      </div>
                      <div className={`mt-3 rounded-lg border p-3 text-sm ${fits ? "border-green-300 bg-green-50 text-green-800" : "border-red-300 bg-red-50 text-red-800"}`}>
                        <strong>{fits ? "Bed dimensions fit" : "Bed / headboard exceeds available wall dimensions"}</strong>
                        <p className="mt-1">Width: {bedInstalledWidth.toFixed(1)}cm used of {wall.length}cm total · {Math.max(0, wall.length - bedInstalledWidth).toFixed(1)}cm remaining. Vertical envelope: {bedVerticalUsed.toFixed(1)}cm used of {wall.height}cm total · {Math.max(0, wall.height - bedVerticalUsed).toFixed(1)}cm remaining.</p>
                        {activeSpace.bed.wallCladding && <p>Cladding: {activeSpace.bed.wallCladdingWidth}W × {activeSpace.bed.wallCladdingHeight}H cm.</p>}
                      </div>
                    </>;
                  })()}
                </div>
                <div className="rounded-xl border bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">{activeSpace.name} – bed frame estimator</h2><button type="button" onClick={() => addConstructionSpace("Bed")} className="rounded-lg bg-red-800 px-3 py-2 text-xs font-semibold text-white">+ Add another bed construction</button></div>
                  <p className="mt-1 text-sm text-neutral-600">Select the construction thickness of each bed component. A 36mm member is calculated as two bonded 18mm boards. Slat quantities are calculated from the bed length and clear spacing.</p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {([ ["Bed width (cm)", "width"], ["Bed length (cm)", "length"], ["Frame height (cm)", "frameHeight"], ["Headboard height (cm)", "headboardHeight"], ["Slat width (cm)", "slatWidth"], ["Clear slat spacing (cm)", "slatSpacing"], ["Slats centre support legs (4 per set)", "supportLegs"], ["Bed frame legs (4 per set)", "frameLegs"], ["Bedside drawer count", "bedsideDrawers"], ["Bedside width (cm)", "bedsideWidth"], ["Bedside height (cm)", "bedsideHeight"], ["Bedside depth (cm)", "bedsideDepth"] ] as const).map(([label, key]) => <label key={key}><span className={labelClass}>{label}</span><input className={inputClass} type="number" min="0" value={activeSpace.bed[key]} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, [key]: Math.max(0, num(e.target.value)) } }))} /></label>)}
                    <label><span className={labelClass}>Bed frame thickness</span><select className={inputClass} value={activeSpace.bed.frameThickness} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, frameThickness: Number(e.target.value) as 18 | 36 } }))}><option value="18">18mm</option><option value="36">36mm – double 18mm</option></select></label>
                    <label><span className={labelClass}>Slat thickness</span><select className={inputClass} value={activeSpace.bed.slatThickness} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, slatThickness: Number(e.target.value) as 18 | 36 } }))}><option value="18">18mm</option><option value="36">36mm – double 18mm</option></select></label>
                    <label><span className={labelClass}>Bed frame board type</span><select className={inputClass} value={activeSpace.bed.frameMaterialId || activeSpace.carcassMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, frameMaterialId: e.target.value } }))}><option value="">Use default carcass board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>
                    <label><span className={labelClass}>Headboard board type</span><select className={inputClass} value={activeSpace.bed.headboardMaterialId || activeSpace.bed.frameMaterialId || activeSpace.carcassMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, headboardMaterialId: e.target.value } }))}><option value="">Use bed frame board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>
                    <label><span className={labelClass}>Bed slat board type</span><select className={inputClass} value={activeSpace.bed.slatMaterialId || activeSpace.carcassMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, slatMaterialId: e.target.value } }))}><option value="">Use bed frame board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>
                    <label><span className={labelClass}>Headboard thickness</span><select className={inputClass} value={activeSpace.bed.headboardThickness} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, headboardThickness: Number(e.target.value) as 18 | 36 } }))}><option value="18">18mm</option><option value="36">36mm – double 18mm</option></select></label>
                  </div>
                  <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={activeSpace.bed.centreRail} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, centreRail: e.target.checked } }))} />Include longitudinal centre support rail</label>
                  <div className="mt-4 rounded-lg bg-neutral-50 p-3 text-sm">Calculated support slats: <strong>{Math.max(0, Math.floor((activeSpace.bed.length + activeSpace.bed.slatSpacing) / Math.max(.1, activeSpace.bed.slatWidth + activeSpace.bed.slatSpacing))) * (activeSpace.bed.centreRail ? 2 : 1)}</strong> at {activeSpace.bed.slatWidth}cm wide × {activeSpace.bed.slatThickness}mm thick. Frame: {activeSpace.bed.frameThickness}mm. Headboard: {activeSpace.bed.width}W × {activeSpace.bed.headboardHeight}H cm × {activeSpace.bed.headboardThickness}mm.</div>
                </div>

                <div className="rounded-xl border bg-white p-5">
                  <h3 className="font-semibold">Wall cladding</h3>
                  <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={activeSpace.bed.wallCladding} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, wallCladding: e.target.checked } }))} />Include wall cladding behind bed</label>
                  {activeSpace.bed.wallCladding && <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label><span className={labelClass}>Cladding width (cm)</span><input className={inputClass} type="number" min="0" value={activeSpace.bed.wallCladdingWidth} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, wallCladdingWidth: num(e.target.value) } }))} /></label>
                    <label><span className={labelClass}>Cladding height (cm)</span><input className={inputClass} type="number" min="0" value={activeSpace.bed.wallCladdingHeight} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, wallCladdingHeight: num(e.target.value) } }))} /></label>
                    <label><span className={labelClass}>Cladding material</span><select className={inputClass} value={activeSpace.bed.wallCladdingMaterial} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, wallCladdingMaterial: e.target.value as "wood" | "pvc" } }))}><option value="wood">Wood board</option><option value="pvc">PVC cladding</option></select></label>
                    {activeSpace.bed.wallCladdingMaterial === "pvc" ? <label><span className={labelClass}>Number of PVC cladding panels</span><input className={inputClass} type="number" min="0" value={activeSpace.bed.wallCladdingPvcQuantity} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, wallCladdingPvcQuantity: Math.max(0, Math.floor(num(e.target.value))) } }))} /></label> : <label><span className={labelClass}>Wood cladding board type</span><select className={inputClass} value={activeSpace.bed.wallCladdingMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, wallCladdingMaterialId: e.target.value } }))}><option value="">Select board</option>{backItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>}
                  </div>}
                  <p className="mt-3 text-xs text-neutral-500">For PVC, the cost is based on the quantity entered. For wood, panels are divided into selected board stock sizes and nested like other board panels.</p>
                </div>

                <div className="rounded-xl border bg-white p-5">
                  <h3 className="font-semibold">Bed frame fasteners and brackets</h3>
                  <p className="mt-1 text-xs text-neutral-600">One pack contains four physical fasteners and costs GH₵400. The estimator charges one pack per bed.</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border bg-neutral-50 p-3"><span className={labelClass}>Pack quantity</span><strong className="block text-lg">1 pack</strong><span className="text-xs text-neutral-500">4 physical pieces in the pack</span></div>
                    <div className="rounded-lg border bg-neutral-50 p-3"><span className={labelClass}>Fastener cost</span><strong className="block text-lg">{money(400)}</strong><span className="text-xs text-neutral-500">GH₵400 per pack of four</span></div>
                  </div>
                </div>
              </div>
            ) : activeSpace.projectType === "Full Interior" ? (
              <div className="space-y-5"><div className="rounded-xl border bg-white p-5"><h2 className="text-lg font-bold">{activeSpace.name} – interior decoration and accessories</h2><p className="mt-2 text-sm text-neutral-600">Full Interior is an item-based decoration and accessories schedule, not a cabinet or carcass fabrication estimator. Add each room as a separate space and list furniture, lighting, décor, soft furnishings, mirrors, sanitary accessories, artwork and other supplied items under Additional materials. No generic panel cutting, board nesting or kitchen hardware is generated.</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{["Living room","Bedroom","Kitchen","Bathroom","Dining","Entrance / foyer","Office","Outdoor"].map(room=><button key={room} onClick={()=>updateSpace(activeSpace.id,space=>({...space,name:room}))} className="rounded-lg border px-3 py-2 text-left text-sm hover:border-red-700">Set room: {room}</button>)}</div></div><div className="rounded-xl border bg-white p-5"><h3 className="font-semibold">Decoration / accessory items</h3><p className="mt-2 text-sm text-neutral-600">Use the Additional materials section below to select catalogue items or enter a manual description, quantity, unit and price. These lines will be itemized in both internal costing and the customer quotation.</p></div></div>
            ) : (
              <div className="space-y-5">
                <div className="rounded-xl border bg-white p-5">
                  <h2 className="text-lg font-bold">{activeSpace.name} – {activeSpace.projectType} component and panel schedule</h2>
                  <p className="mt-2 text-sm text-neutral-600">Enter the actual cut dimensions for each component in centimetres. The estimator groups panels by selected board and finish, then estimates stock sheets using the existing nesting routine. It does not assume undocumented construction dimensions.</p>
                </div>
                {(activeSpace.fabricationPanels || []).length === 0 && <div className="rounded-xl border border-dashed bg-white p-5 text-sm text-neutral-500">No component panels added yet. Add each required side, top, bottom, shelf, door, drawer front, back, rail, headboard or decorative panel with its actual cut size.</div>}
                {(activeSpace.fabricationPanels || []).map((panel, index) => (
                  <div key={panel.id} className="rounded-xl border bg-white p-4">
                    <div className="mb-3 flex items-center justify-between gap-3"><strong className="text-sm">Component {index + 1}</strong><button onClick={() => updateSpace(activeSpace.id, (space) => ({ ...space, fabricationPanels: (space.fabricationPanels || []).filter((item) => item.id !== panel.id) }))} className="text-xs font-semibold text-red-700">Remove</button></div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <label><span className={labelClass}>Component name</span><input className={inputClass} value={panel.component} onChange={(event) => updateFabricationPanel(panel.id, { component: event.target.value })} placeholder="e.g. Wardrobe left side" /></label>
                      <label><span className={labelClass}>Board / material</span><select className={inputClass} value={panel.materialId} onChange={(event) => updateFabricationPanel(panel.id, { materialId: event.target.value })}><option value="">Select catalogue material</option>{backItems.map((item) => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>
                      <label><span className={labelClass}>Finish / colour</span><input className={inputClass} value={panel.colour} onChange={(event) => updateFabricationPanel(panel.id, { colour: event.target.value })} placeholder="e.g. matte white" /></label>
                      <label><span className={labelClass}>Cut width (cm)</span><input className={inputClass} type="number" min="0" step="0.1" value={panel.width} onChange={(event) => updateFabricationPanel(panel.id, { width: num(event.target.value) })} /></label>
                      <label><span className={labelClass}>Cut height / length (cm)</span><input className={inputClass} type="number" min="0" step="0.1" value={panel.height} onChange={(event) => updateFabricationPanel(panel.id, { height: num(event.target.value) })} /></label>
                      <label><span className={labelClass}>Number of identical panels</span><input className={inputClass} type="number" min="0" step="1" value={panel.quantity} onChange={(event) => updateFabricationPanel(panel.id, { quantity: num(event.target.value) })} /></label>
                    </div>
                  </div>
                ))}
                <div className="flex justify-start">
                  <button onClick={addFabricationPanel} className="rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold text-white">+ Add component / panel row</button>
                </div>
                <div className="rounded-xl border bg-white p-5"><h3 className="font-bold">Component schedule guidance</h3><p className="mt-2 text-sm text-neutral-600">Wardrobe: enter carcass sides, top/bottom, dividers, shelves, doors, drawer parts, backs, fillers and end panels. TV Unit: enter base/wall cabinet panels, shelves, T-shelves, drawer parts and backdrop panels. Bed: enter side rails, headboard, footboard, support/slat panels and storage components. Full Interior: create a separate named space for each room, then enter that room’s joinery and panel schedule.</p></div>
              </div>
            )}
            {activeSpace.projectType !== "Kitchen" && (calculations.find((item) => item.space.id === activeSpace.id)?.layoutWarnings.length || 0) > 0 && (
              <div className="mt-4 space-y-2">
                {calculations.find((item) => item.space.id === activeSpace.id)?.layoutWarnings.map((warning) => (
                  <p key={warning} className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800">{warning}</p>
                ))}
              </div>
            )}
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
                  ["Back-panel board (select thickness / wood type)", "backMaterialId", backItems],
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
              </p>
            </div>
            <div className="rounded-xl border bg-white p-5 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Additional materials & extra boards – {activeSpace.name}</h2><p className="mt-1 text-xs text-neutral-500">Add extra full sheets outside the main cutting-list calculation, including end panels, fillers, decorative boards, wastage allowance and replacement sheets. This section is available for every project type. Select the board, enter the number of sheets and set the unit to sheet(s). These are added on top of the main cutting-list requirement and are not merged into its nesting calculation.</p></div></div>
              {(activeSpace.additionalMaterials || []).length === 0 && <p className="mt-3 rounded-lg bg-neutral-50 p-3 text-sm text-neutral-500">No additional materials added.</p>}
              <div className="mt-3 space-y-3">{(activeSpace.additionalMaterials || []).map((item) => <div key={item.id} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2 lg:grid-cols-5"><label className="lg:col-span-2"><span className={labelClass}>Catalogue board / material / item</span><select className={inputClass} value={item.catalogueId} onChange={(event) => { const selected = catalogue.find((entry) => entry.id === event.target.value); updateAdditionalMaterial(item.id, { catalogueId: event.target.value, description: selected ? itemName(selected) : item.description, unit: selected && boardItems.some((board) => board.id === selected.id) ? "sheet(s)" : (selected?.unit || item.unit), unitPrice: selected ? itemPrice(selected) : item.unitPrice }); }}><option value="">Manual item / choose catalogue</option>{catalogue.filter((entry) => entry.is_active !== false).map((entry) => <option key={entry.id} value={entry.id}>{itemName(entry)} – {money(itemPrice(entry))}</option>)}</select></label><label><span className={labelClass}>Description</span><input className={inputClass} value={item.description} onChange={(event) => updateAdditionalMaterial(item.id, { description: event.target.value })} /></label><label><span className={labelClass}>Quantity</span><input className={inputClass} type="number" min="0" step="0.01" value={item.quantity} onChange={(event) => updateAdditionalMaterial(item.id, { quantity: num(event.target.value) })} /></label><label><span className={labelClass}>Unit</span><select className={inputClass} value={item.unit} onChange={(event) => updateAdditionalMaterial(item.id, { unit: event.target.value })}><option value="sheet(s)">Sheet(s)</option><option value="board(s)">Board(s)</option><option value="piece(s)">Piece(s)</option><option value="set(s)">Set(s)</option><option value="length(s)">Length(s)</option><option value="item(s)">Item(s)</option></select></label><div className="flex items-end gap-2"><label className="min-w-0 flex-1"><span className={labelClass}>Unit price (GH₵)</span><input className={inputClass} type="number" min="0" value={item.unitPrice} onChange={(event) => updateAdditionalMaterial(item.id, { unitPrice: num(event.target.value) })} /></label><button onClick={() => updateSpace(activeSpace.id, (space) => ({ ...space, additionalMaterials: (space.additionalMaterials || []).filter((entry) => entry.id !== item.id) }))} className="mb-1 text-xs font-semibold text-red-700">Remove</button></div><p className="text-xs text-neutral-500 sm:col-span-2 lg:col-span-5">Line total: <strong>{money(item.quantity * item.unitPrice)}</strong></p></div>)}</div>
              <div className="mt-4 flex justify-start">
                <button onClick={addAdditionalMaterial} className="rounded-lg bg-red-800 px-3 py-2 text-xs font-bold text-white">+ Add extra board / item</button>
              </div>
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

                  {calculation.cutList.length === 0 && ["Wardrobe", "TV Unit", "Bed", "Door"].includes(calculation.space.projectType) && (
                    <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                      No automatic panel cut list was produced for this space. Check that the carcass, door/front, back-panel and project-specific board selections are complete. A board sheet count cannot be priced until a valid board is assigned to the required panels.
                    </div>
                  )}
                  {calculation.cutList.length > 0 && (
                    <div className="mt-4 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-semibold">Automatic panel cutting list</h4>
                        <span className="text-xs text-neutral-500">{calculation.cutList.reduce((sum, panel) => sum + panel.quantity, 0)} panels</span>
                      </div>
                      <p className="mb-3 text-xs text-neutral-500">These actual component dimensions are used for sheet nesting. The material costing lines above show the number of stock sheets, the catalogue price per sheet and the total board cost. The same panel schedule and sheet purchase summary are included in the internal PDF.</p>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px] text-left text-xs">
                          <thead className="bg-white uppercase text-neutral-500"><tr><th className="p-2">Panel / component</th><th className="p-2">Material</th><th className="p-2 text-right">Cut size (cm)</th><th className="p-2 text-right">Qty</th></tr></thead>
                          <tbody>{calculation.cutList.map((panel) => {
                            const material = catalogue.find((item) => item.id === panel.materialId);
                            return <tr key={panel.id} className="border-t"><td className="p-2">{panel.component}</td><td className="p-2">{material ? itemName(material) : "Material not selected"}</td><td className="p-2 text-right tabular-nums">{panel.width.toFixed(1)} × {panel.height.toFixed(1)}</td><td className="p-2 text-right tabular-nums">{panel.quantity}</td></tr>;
                          })}</tbody>
                        </table>
                      </div>
                    </div>
                  )}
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
                type="button"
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
                Materials, hardware, processing and accessories <strong>{money(contractBase)}</strong>
              </p>
              <p className="flex justify-between">
                Markup <strong>{money(markup)}</strong>
              </p>
              <p className="flex justify-between">
                Discount <strong>- {money(discount)}</strong>
              </p>
              <p className="flex justify-between">
                Labour, transport and other services <strong>{money(labourTotal + transportTotal + serviceTotal)}</strong>
              </p>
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
                type="button"
                onClick={() => generatePdf("internal")}
                disabled={busy}
                className="rounded-lg border px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                Generate internal costing PDF
              </button>

              <button
                type="button"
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
          specified colour within each space. It tests six panel orders, three
          free-rectangle fit heuristics and two guillotine split directions,
          reserves 1cm edge trim and 4mm saw kerf, and permits panel rotation.
          Grain direction, edge-banding constraints and the workshop saw
          sequence are not stored in the catalogue, so this remains a planning
          estimate rather than a guaranteed global optimum. Review oversized
          panel warnings before procurement. Glass sheets and aluminium
          glass-door profiles are calculated separately.
        </p>
      </div>
    </main>
  );
}
