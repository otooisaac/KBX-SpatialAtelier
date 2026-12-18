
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
  hingesPerDoor: number;
  leafConstruction: "36mm" | "40mm";
  leafBackMaterialId: string;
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
  drawerRail: DrawerRail;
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
};
type BedSpec = {
  width: number;
  length: number;
  frameHeight: number;
  headboardHeight: number;
  frameThickness: 18 | 36;
  slatThickness: 18 | 36;
  headboardThickness: 18 | 36;
  slatWidth: number;
  slatSpacing: number;
  centreRail: boolean;
  supportLegs: number;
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

const findGlassSheet = (items: CatalogueItem[]) => {
  const glassItems = items.filter((item) => {
    const searchable = `${itemName(item)} ${item.category || ""} ${item.dimensions || ""}`.toLowerCase();
    return /glass/.test(searchable) && !/profile|aluminium|aluminum|extrusion|channel/.test(searchable);
  });
  // The estimator's glass nesting is based on the stocked 40 × 240cm sheet.
  // Do not silently cost a different or unknown glass format as that stock.
  return glassItems.find((item) => /40\s*(?:x|×|by)\s*240|240\s*(?:x|×|by)\s*40/i.test(`${itemName(item)} ${item.dimensions || ""}`));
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
    door: { width: 90, height: 210, quantity: 1, hingesPerDoor: 2, leafConstruction: "36mm", leafBackMaterialId: "",
      architraveWidth: 7, architraveThickness: 18, architraveUnitPrice: 0,
      slidingDoor: false, slidingSets: 0 },
    architraves: [
      { id: uid(), faceWidth: 7, length: 210, quantity: 2, thickness: 18, unitPricePerMetre: 0 },
      { id: uid(), faceWidth: 7, length: 90, quantity: 1, thickness: 18, unitPricePerMetre: 0 },
    ],
    wardrobeBoxes: [],
    tvComponents: [],
    bed: { width: 160, length: 200, frameHeight: 35, headboardHeight: 110,
      frameThickness: 18, slatThickness: 18, headboardThickness: 36,
      slatWidth: 8, slatSpacing: 6, centreRail: true, supportLegs: 2,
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

const packCountForHinges = (doors: number, hingesPerDoor: number) =>
  Math.ceil(Math.max(0, doors) * Math.max(0, hingesPerDoor) / 2);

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
  const pieces = rectangles
    .filter((piece) => piece.w > 0 && piece.h > 0)
    .map((piece) => ({ w: piece.w + kerf, h: piece.h + kerf, originalW: piece.w, originalH: piece.h }))
    .sort((a, b) => (b.w * b.h) - (a.w * a.h) || Math.max(b.w, b.h) - Math.max(a.w, a.h));

  type FreeRect = { x: number; y: number; w: number; h: number };
  type Sheet = { free: FreeRect[] };
  const sheets: Sheet[] = [];
  const unplaceable: Array<{ w: number; h: number }> = [];
  const fits = (piece: { w: number; h: number }, free: FreeRect) =>
    piece.w <= free.w + 0.001 && piece.h <= free.h + 0.001;

  const splitFreeRect = (free: FreeRect, placedW: number, placedH: number): FreeRect[] => {
    const right = free.w - placedW;
    const top = free.h - placedH;
    if (right > top) {
      return [
        ...(right > 0.1 ? [{ x: free.x + placedW, y: free.y, w: right, h: free.h }] : []),
        ...(top > 0.1 ? [{ x: free.x, y: free.y + placedH, w: placedW, h: top }] : []),
      ];
    }
    return [
      ...(right > 0.1 ? [{ x: free.x + placedW, y: free.y, w: right, h: placedH }] : []),
      ...(top > 0.1 ? [{ x: free.x, y: free.y + placedH, w: free.w, h: top }] : []),
    ];
  };

  for (const piece of pieces) {
    const orientations = [
      { w: piece.w, h: piece.h },
      { w: piece.h, h: piece.w },
    ].filter((orientation, index, all) =>
      all.findIndex((candidate) => candidate.w === orientation.w && candidate.h === orientation.h) === index
    );

    if (!orientations.some((orientation) => orientation.w <= sheetWidth && orientation.h <= sheetHeight)) {
      unplaceable.push({ w: piece.originalW, h: piece.originalH });
      continue;
    }

    let best: { sheetIndex: number; freeIndex: number; orientation: { w: number; h: number }; short: number; long: number } | null = null;
    for (let sheetIndex = 0; sheetIndex < sheets.length; sheetIndex++) {
      const sheet = sheets[sheetIndex];
      for (let freeIndex = 0; freeIndex < sheet.free.length; freeIndex++) {
        const free = sheet.free[freeIndex];
        for (const orientation of orientations) {
          if (!fits(orientation, free)) continue;
          const dw = free.w - orientation.w;
          const dh = free.h - orientation.h;
          const short = Math.min(dw, dh);
          const long = Math.max(dw, dh);
          if (!best || short < best.short || (short === best.short && long < best.long)) {
            best = { sheetIndex, freeIndex, orientation, short, long };
          }
        }
      }
    }

    if (best) {
      const sheet = sheets[best.sheetIndex];
      const free = sheet.free.splice(best.freeIndex, 1)[0];
      sheet.free.push(...splitFreeRect(free, best.orientation.w, best.orientation.h));
      continue;
    }

    const newSheetOrientations = orientations
      .filter((candidate) => candidate.w <= sheetWidth && candidate.h <= sheetHeight)
      .sort((a, b) => {
        const aShort = Math.min(sheetWidth - a.w, sheetHeight - a.h);
        const bShort = Math.min(sheetWidth - b.w, sheetHeight - b.h);
        const aLong = Math.max(sheetWidth - a.w, sheetHeight - a.h);
        const bLong = Math.max(sheetWidth - b.w, sheetHeight - b.h);
        return aShort - bShort || aLong - bLong;
      });
    const orientation = newSheetOrientations[0];
    const newSheet: Sheet = { free: [] };
    newSheet.free.push(...splitFreeRect({ x: 0, y: 0, w: sheetWidth, h: sheetHeight }, orientation.w, orientation.h));
    sheets.push(newSheet);
  }

  return { sheets: sheets.length, unplaceable };
}

function generatedProjectPanels(space: Space, catalogue: CatalogueItem[]): FabricationPanel[] {
  const panels: FabricationPanel[] = [];
  const add = (component: string, materialId: string, width: number, height: number, quantity = 1) => {
    if (width > 0 && height > 0 && quantity > 0 && materialId) {
      panels.push({ id: uid(), component, materialId, width, height, quantity, colour: "" });
    }
  };
  const addWallCovering = (component: string, materialId: string, width: number, height: number, quantity = 1) => {
    if (!materialId || width <= 0 || height <= 0 || quantity <= 0) return;
    const material = catalogue.find(item => item.id === materialId);
    const stock = parseBoardDimensions(material?.dimensions);
    // Leave the same 10mm edge trim and 4mm saw allowance used by countSheets.
    const maxW = Math.max(1, stock.width - 2 - 0.4);
    const maxH = Math.max(1, stock.height - 2 - 0.4);
    for (let unit = 0; unit < quantity; unit++) {
      for (let y = 0; y < height; y += maxH) {
        for (let x = 0; x < width; x += maxW) {
          add(component, materialId, Math.min(maxW, width - x), Math.min(maxH, height - y), 1);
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
        add(`${tag} drawer case outer sides`, carcassId, caseDepth, caseHeight, 2 * quantity);
        add(`${tag} drawer case top and base`, carcassId, Math.max(0, caseWidth - 2 * thickness), caseDepth, 2 * quantity);
        add(`${tag} drawer case back panel`, backId, caseWidth, caseHeight, quantity);
        add(`${tag} drawer case drawer fronts`, doorId, Math.max(0, caseWidth - 0.4), drawerFrontHeight, drawerCount * quantity);
        add(`${tag} drawer box sides`, carcassId, drawerBoxDepth, drawerSideHeight, 2 * drawerCount * quantity);
        add(`${tag} drawer box front and back`, carcassId, Math.max(0, drawerBoxWidth - 2 * thickness), drawerSideHeight, 2 * drawerCount * quantity);
        add(`${tag} drawer box bottoms`, carcassId, Math.max(0, drawerBoxWidth - 2 * thickness), Math.max(0, drawerBoxDepth - 2 * thickness), drawerCount * quantity);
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
        addWallCovering(`${tag} back panel`, backMat, c.width, c.height, quantity);
        return;
      }
      if (c.kind === "Fluted panel" || c.kind === "Stone worktop") return;
      if (c.kind === "Floating shelf") {
        // Length is width; depth is depth. A doubled 18mm shelf consumes two panels and is 36mm thick.
        add(tag, mat, c.width, c.depth, quantity * (c.doubleThickness ? 2 : 1));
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

  if (space.projectType === "Bed") {
    const b = space.bed;
    const mat = space.carcassMaterialId;
    const frameThicknessCm = b.frameThickness / 10;
    const internalBedWidth = Math.max(0, b.width - 2 * frameThicknessCm);
    const sideRailLength = Math.max(0, b.length);
    const slatsPerSide = Math.max(0, Math.floor((b.length + Math.max(0, b.slatSpacing)) / Math.max(0.1, b.slatWidth + Math.max(0, b.slatSpacing))));
    const frameLayerMultiplier = b.frameThickness === 36 ? 2 : 1;
    const slatLayerMultiplier = b.slatThickness === 36 ? 2 : 1;
    add("Bed frame side rails", mat, sideRailLength, b.frameHeight, 2 * frameLayerMultiplier);
    add("Bed frame head and foot rails (between side rails)", mat, internalBedWidth, b.frameHeight, 2 * frameLayerMultiplier);
    add("Bed support slats", mat, b.centreRail ? internalBedWidth / 2 : internalBedWidth, b.slatWidth, slatsPerSide * (b.centreRail ? 2 : 1) * slatLayerMultiplier);
    add("Bed headboard panels", mat, b.width, b.headboardHeight, b.headboardThickness === 36 ? 2 : 1);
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
  const boardGroups = new Map<string, { item: CatalogueItem; panels: Array<{ w: number; h: number }>; label: string }>();
  const cutList: FabricationPanel[] = [];
  const glassPanels: Array<{ w: number; h: number }> = [];
  let glassProfileMetres = 0;
  let physicalHinges = 0;
  let pushDoorMechanisms = 0;
  const drawerRailCounts: Record<DrawerRail, number> = { undermount: 0, push: 0, standard: 0 };

  const addBoard = (item: CatalogueItem | undefined, component: string, width: number, height: number, quantity: number, colour = "") => {
    if (!item || width <= 0 || height <= 0 || quantity <= 0) return;
    const finish = colour.trim() || item.colour?.trim() || "Unspecified colour";
    // Nest together by actual stock item and finish. The cut-list still keeps
    // each panel's role (carcass, door/front or back) visible line by line.
    const key = `${item.id}::${finish.toLowerCase()}`;
    const group = boardGroups.get(key) || {
      item,
      panels: [],
      label: `${itemName(item)} – ${finish}`,
    };
    const panelQuantity = Math.floor(quantity);
    for (let index = 0; index < panelQuantity; index++) group.panels.push({ w: width, h: height });
    if (panelQuantity > 0) {
      cutList.push({ id: uid(), component, materialId: item.id, width, height, quantity: panelQuantity, colour: finish });
    }
    boardGroups.set(key, group);
  };

  if (space.projectType === "Door") {
    const door = space.door;
    const count = Math.max(0, Math.floor(num(door?.quantity, 1)));
    const leafMaterial = catalogue.find(item => item.id === space.doorMaterialId) || findItem(catalogue, ["18mm"]);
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

    physicalHinges += count * Math.max(0, Math.floor(num(door?.hingesPerDoor, 2)));
    pushDoorMechanisms += count;
    if (door?.slidingDoor && num(door.slidingSets) > 0) {
      lines.push(makeLine("Sliding door mechanism set", num(door.slidingSets), "set(s)", 1500, "hardware"));
    }

    const architraves = space.architraves || [];
    if (architraves.length) {
      architraves.forEach((item, index) => {
        const runMetres = Math.max(0, num(item.length)) * Math.max(0, num(item.quantity)) / 100;
        if (runMetres <= 0) return;
        if (num(item.unitPricePerMetre) > 0) {
          lines.push(makeLine(
            `Architrave section ${index + 1} (${num(item.faceWidth)}cm face × ${num(item.thickness)}mm thick; ${num(item.length)}cm length)`,
            Number(runMetres.toFixed(2)), "linear metre(s)", num(item.unitPricePerMetre), "materials"
          ));
        } else warnings.push(`Architrave section ${index + 1}: enter a price per linear metre.`);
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
      if (["Tall unit", "TV console", "Backdrop"].includes(component.kind) && !backMat) warnings.push(`${tag}: select a back-panel board. No 4mm default is assumed.`);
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
    let drawerCount = 0;
    (space.wardrobeBoxes || []).forEach((box, index) => {
      const quantity = Math.max(1, Math.floor(num(box.quantity, 1)));
      const mainDoors = Math.max(0, box.doors + box.glassDoors);
      const loftDoors = box.loftEnabled ? Math.max(0, box.loftDoors + box.loftGlassDoors) : 0;
      physicalHinges += mainDoors * Math.max(0, Math.floor(num(box.hingesPerDoor, 2))) * quantity;
      physicalHinges += loftDoors * Math.max(0, Math.floor(num(box.loftHingesPerDoor, 2))) * quantity;
      pushDoorMechanisms += (mainDoors + loftDoors) * quantity;
      drawerCount += box.drawerCaseEnabled ? Math.max(0, Math.floor(box.drawerCaseDrawers)) * quantity : 0;
      if (box.drawerCaseEnabled) drawerRailCounts[box.drawerRail] += Math.max(0, Math.floor(box.drawerCaseDrawers)) * quantity;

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
    if (drawerCount > 0) lines.push(makeLine("Wardrobe drawer case count", drawerCount, "drawer(s)", 0, "processing", "Drawer cases are sized to each wardrobe's inner width."));
  }

  if (space.projectType === "TV Unit") {
    let tvDrawerCount = 0;
    for (const component of space.tvComponents || []) {
      const quantity = Math.max(1, Math.floor(num(component.quantity, 1)));
      const doors = Math.max(0, component.doors + component.glassDoors);
      physicalHinges += doors * Math.max(0, Math.floor(num(component.hingesPerDoor, 2))) * quantity;
      pushDoorMechanisms += doors * quantity;
      tvDrawerCount += Math.max(0, component.drawers) * quantity;
      if (component.drawers > 0) drawerRailCounts[component.drawerRail || "undermount"] += Math.max(0, component.drawers) * quantity;

      if (component.kind === "Stone worktop") {
        const stone = findItem(catalogue, ["stone"]);
        const sheets = Math.ceil(Math.max(0, component.width) / 840);
        if (sheets > 0) lines.push(makeLine("TV unit stone worktop (60cm strip yield; approx. 180 × 280cm sheet)", sheets, "sheet(s)", stone ? itemPrice(stone) : 3500, "materials", `${component.width}cm worktop run; approx. 840cm strip coverage per sheet.`));
      }
      if (component.kind === "Fluted panel") {
        const panelWidth = Math.max(1, component.panelWidth || 16);
        const panelLength = Math.max(1, component.panelLength || 305);
        const count = Math.ceil(component.width / panelWidth) * Math.ceil(component.height / panelLength) * quantity;
        if (count > 0) lines.push(makeLine(`TV fluted panel (${panelWidth} × ${panelLength}cm)`, count, "panel(s)", Math.max(0, component.panelUnitPrice ?? 95), "accessory", "Quoted as an individual TV media-wall accessory. Confirm supplier stock and pricing."));
      }
      if (component.glassDoors > 0) {
        const glassWidth = component.width / Math.max(1, doors);
        for (let i = 0; i < component.glassDoors * quantity; i++) glassPanels.push({ w: Math.max(0, glassWidth - 0.4), h: component.height });
        glassProfileMetres += 2 * (Math.max(0, glassWidth - 0.4) + component.height) * component.glassDoors * quantity / 100;
      }
      if (component.ledEnabled && component.ledLength > 0) {
        const units = Math.ceil(component.ledLength / 3) * quantity;
        lines.push(makeLine(`${component.name || "TV unit"} LED light strip (3m)`, units, "unit(s)", 80, "accessory", `${component.ledLength} linear metres per component.`));
      }
      const wall = space.walls.find(item => item.id === component.wallId);
      if (wall && component.height > wall.height && ["Tall unit", "TV console"].includes(component.kind)) {
        warnings.push(`${wall.name}: ${component.name} height ${component.height}cm exceeds wall height ${wall.height}cm.`);
      }
    }
    if (tvDrawerCount > 0) lines.push(makeLine("TV unit drawer count", tvDrawerCount, "drawer(s)", 0, "processing"));
    for (const wall of space.walls) {
      const wallRun = (space.tvComponents || []).filter(c => c.wallId === wall.id && ["Tall unit", "TV console"].includes(c.kind)).reduce((sum, c) => sum + c.width * c.quantity, 0);
      if (wallRun > wall.length + 0.001) warnings.push(`${wall.name}: TV console and tall units occupy ${wallRun.toFixed(1)}cm, exceeding the ${wall.length}cm wall length.`);
    }
  }

  if (space.projectType === "Bed") {
    const b = space.bed;
    const slats = Math.max(0, Math.floor((b.length + Math.max(0, b.slatSpacing)) / Math.max(0.1, b.slatWidth + Math.max(0, b.slatSpacing)))) * (b.centreRail ? 2 : 1);
    if (slats > 0) lines.push(makeLine("Bed support slats", slats, "piece(s)", 0, "processing", `${b.slatWidth}cm wide × ${b.slatThickness}mm thick; ${b.slatSpacing}cm clear spacing.`));
    if (!space.carcassMaterialId) warnings.push("Bed frame: select a suitable board or timber material in Default materials.");
    if (b.frameFastenerQuantity > 0) {
      const fastener = catalogue.find(item => item.id === b.frameFastenerMaterialId);
      if (fastener) lines.push(makeLine(`Bed frame fasteners / brackets – ${itemName(fastener)}`, b.frameFastenerQuantity, fastener.unit || "piece(s)", itemPrice(fastener), "hardware"));
      else warnings.push("Bed frame fasteners / brackets: select a catalogue item or add the correct fastener under Additional materials.");
    }
    if (b.centreRail) lines.push(makeLine("Bed centre support legs", Math.max(1, b.supportLegs), "piece(s)", 0, "hardware", "Centre longitudinal rail selected; add leg price under Additional materials when required."));
    if (b.bedsideDrawers > 0) lines.push(makeLine("Bedside drawer rail pairs", b.bedsideDrawers, "pair(s)", 230, "hardware"));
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
      lines.push(makeLine("Board grooving", nesting.sheets, "board(s)", 10, "processing"));
    }
  });

  if (glassPanels.length) {
    const glass = findGlassSheet(catalogue);
    const glassNesting = countSheets(glassPanels, 40, 240, 0, 0);
    if (glassNesting.unplaceable.length) warnings.push(`${glassNesting.unplaceable.length} glass door panel(s) exceed the 40 × 240cm glass stock size. Check the glass supplier's stock format or revise the door dimensions.`);
    if (glassNesting.sheets > 0) {
      if (glass) lines.push(makeLine("Glass door panels (40 × 240cm stock)", glassNesting.sheets, "sheet(s)", itemPrice(glass), space.projectType === "TV Unit" ? "accessory" : "glass", "Panels nested by actual cut size, not area-only estimation."));
      else warnings.push("Glass doors selected: add the 40 × 240cm glass sheet and price to the catalogue.");
    }
    const profile = findGlassProfile(catalogue);
    const profileLengths = Math.ceil(glassProfileMetres / 3);
    if (profileLengths > 0 && profile) {
      lines.push(makeLine("Aluminium glass-door frame profile (3m lengths)", profileLengths, "3m length(s)", itemPrice(profile), space.projectType === "TV Unit" ? "accessory" : "glass-profile", `${glassProfileMetres.toFixed(2)}m total perimeter; profile quantity is rounded up to 3m stock lengths.`));
    } else if (profileLengths > 0) {
      warnings.push("Glass doors selected: add the correct aluminium glass-door frame profile as a separate catalogue item with its 3m stock price. No fallback price is assumed.");
    }
  }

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

  if (includeScrews) {
    lines.push(makeLine("Project screw allowance", 1, "project pack", 200, "hardware", "One default screw allowance is included for this project space; adjust under Additional materials for a special fixing specification."));
  }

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
    const item = catalogue.find(catalogueItem => catalogueItem.id === id);
    if (!item) continue;
    const category = (item.category || "").toLowerCase();
    const group = category.includes("hardware") ? "hardware" : "accessory";
    lines.push(makeLine(itemName(item), quantity, item.unit || "piece(s)", itemPrice(item), group));
  }

  const edgingPanels = scheduledPanels;
  if (["Wardrobe", "TV Unit", "Bed"].includes(space.projectType) && edgingPanels.length > 0) {
    const edgingMetres = edgingPanels.reduce((sum, panel) => sum + (2 * (panel.width + panel.height) / 100) * Math.max(0, panel.quantity), 0);
    if (edgingMetres > 0) lines.push(makeLine("PVC edge banding (estimated panel perimeter)", Math.ceil(edgingMetres), "metre(s)", 8, "processing", "Planning allowance based on full panel perimeter; revise to exposed edges in the final cut list."));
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
      { w: carcassDepth, h: height },
      { w: carcassDepth, h: height },
      { w: internalWidth, h: carcassDepth },
      { w: internalWidth, h: carcassDepth },
    ];

    for (
      let shelf = 0;
      shelf < Math.max(0, Math.floor(cabinet.shelves));
      shelf++
    ) {
      carcassPanels.push({ w: Math.max(0, internalWidth - 0.2), h: Math.max(0, carcassDepth - 2) });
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
    wallCabinets.filter(cabinet => baseType(cabinet.type) === "TC").forEach(cabinet => {
      if (cabinet.height > wall.height + 0.001) layoutWarnings.push(`${wall.name}: ${cabinet.name} height ${cabinet.height}cm exceeds the ${wall.height}cm wall height.`);
    });
    const wcHeight = wallCabinets.filter(cabinet => baseType(cabinet.type) === "WC").reduce((max, cabinet) => Math.max(max, cabinet.height), 0);
    const loftHeight = wallCabinets.filter(cabinet => baseType(cabinet.type) === "Loft").reduce((max, cabinet) => Math.max(max, cabinet.height), 0);
    const floorHeight = wallCabinets.filter(cabinet => ["BC", "DC"].includes(baseType(cabinet.type))).reduce((max, cabinet) => Math.max(max, cabinet.height), 0);
    if (loftHeight > 0) {
      const verticalStack = (wcHeight > 0 ? floorHeight + (floorHeight > 0 ? 55 : 0) + wcHeight : 0) + loftHeight;
      if (verticalStack > wall.height + 0.001) layoutWarnings.push(`${wall.name}: kitchen upper + loft height is ${verticalStack.toFixed(1)}cm, exceeding the ${wall.height}cm wall height. Reduce the loft or upper cabinet height.`);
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
        makeLine("Board grooving", sheets, "board(s)", 10, "processing")
      );
    }
  });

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
    if (glass && glassNesting.sheets > 0) {
      lines.push(makeLine("Glass door panels (40 × 240cm stock)", glassNesting.sheets, "sheet(s)", itemPrice(glass), "glass", "Counted by actual panel nesting on 40 × 240cm sheets."));
    } else if (!glass) {
      layoutWarnings.push("Glass doors selected: add a 40 × 240cm glass sheet and price to the catalogue.");
    }
    const profile = findGlassProfile(catalogue);
    const profileLengths = Math.ceil(glassProfileMetres / 3);
    if (profileLengths > 0 && profile) {
      lines.push(makeLine("Aluminium glass-door frame profile (3m lengths)", profileLengths, "3m length(s)", itemPrice(profile), "glass-profile", `${glassProfileMetres.toFixed(2)}m total around individual glass doors.`));
    } else if (profileLengths > 0) {
      layoutWarnings.push("Glass doors selected: add the correct aluminium glass-door frame profile as a separate catalogue item with its 3m stock price. No fallback price is assumed.");
    }
  }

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

  if (settings.includeScrews) {
    lines.push(
      makeLine("Project screw allowance", 1, "project pack", 200, "hardware", "One standard screw allowance per project space.")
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
 * Keep every calculated item as its own quotation line.
 * The customer quotation is ordered by category, with materials first.
 * Commercial adjustments are also shown separately rather than hidden
 * inside a single cabinetry package amount.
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
      spaces.map((space, index) =>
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
    const space = defaultSpace(`Space ${spaces.length + 1}`);
    space.projectType = activeSpace?.projectType || spaces[0]?.projectType || "Kitchen";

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
          drawerCaseDrawers: 3, drawerRail: "undermount", loftEnabled: false,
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
      architraves: [...(space.architraves || []), { id: uid(), faceWidth: 7, length: 210, quantity: 1, thickness: 18, unitPricePerMetre: 0 }],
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

  const stoneWorktopTotal = detailedCustomerLines
    .filter((line) => line.group === "worktop")
    .reduce((total, line) => total + line.quantity * line.unitPrice, 0);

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
          calculation.space.projectType === "Door" ? `Door specifications: ${calculation.space.door?.quantity || 1} door(s), ${calculation.space.door?.width || 90}W × ${calculation.space.door?.height || 210}H cm; ${calculation.space.door?.leafConstruction === "40mm" ? "two bonded 18mm boards plus one selected black 4mm layer (40mm total)" : "two bonded 18mm boards (36mm total)"}; ${calculation.space.door?.hingesPerDoor ?? 2} hinges per door; architraves: ${(calculation.space.architraves || []).map(a => `${a.length}cm × ${a.faceWidth}cm face × ${a.thickness}mm thick, Qty ${a.quantity}`).join("; ")}${calculation.space.door?.slidingDoor ? `; ${calculation.space.door?.slidingSets || 0} sliding mechanism set(s)` : ""}` : "",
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
      mainProjectCost: contractBase,
      markup,
      discount,
      accessoryTotal: selectedAccessoryTotal,
      subtotal: grandTotal,
      internalSubtotal:
        contractBase + markup + labourTotal + transportTotal + serviceTotal,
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
                          WC level: {usage.wc.toFixed(1)}cm
                        </span>

                        <span className="block text-xs">
                          Loft level: {usage.loft.toFixed(1)}cm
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
                  <h2 className="text-lg font-bold">{activeSpace.name} – door leaf specification</h2>
                  <p className="mt-2 text-sm text-neutral-600">Choose the actual leaf construction. 36mm uses two bonded 18mm boards. 40mm uses the same two 18mm boards plus one selected black 4mm back layer. The selected back-panel board in Default materials is used for that third layer.</p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <label><span className={labelClass}>Door leaf width (cm)</span><input className={inputClass} type="number" min="1" value={activeSpace.door.width} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, width: num(e.target.value) } }))} /></label>
                    <label><span className={labelClass}>Door leaf height (cm)</span><input className={inputClass} type="number" min="1" value={activeSpace.door.height} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, height: num(e.target.value) } }))} /></label>
                    <label><span className={labelClass}>Number of doors</span><input className={inputClass} type="number" min="1" step="1" value={activeSpace.door.quantity} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, quantity: Math.max(1, Math.floor(num(e.target.value, 1))) } }))} /></label>
                    <label><span className={labelClass}>Door leaf construction</span><select className={inputClass} value={activeSpace.door.leafConstruction} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, leafConstruction: e.target.value as DoorSpec["leafConstruction"] } }))}><option value="36mm">36mm – 2 × 18mm boards</option><option value="40mm">40mm – 2 × 18mm + black 4mm layer</option></select></label>
                    {activeSpace.door.leafConstruction === "40mm" && <label><span className={labelClass}>Black 4mm backing board</span><select className={inputClass} value={activeSpace.door.leafBackMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, leafBackMaterialId: e.target.value } }))}><option value="">Select black 4mm board</option>{doorBackingItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>}
                    <label><span className={labelClass}>Hinges per door</span><input className={inputClass} type="number" min="0" step="1" value={activeSpace.door.hingesPerDoor} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, door: { ...space.door, hingesPerDoor: Math.max(0, Math.floor(num(e.target.value))) } }))} /></label>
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
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                          <label><span className={labelClass}>Face width (cm)</span><input className={inputClass} type="number" min="0" step="0.1" value={item.faceWidth} onChange={e => updateArchitrave(item.id, { faceWidth: num(e.target.value) })} /></label>
                          <label><span className={labelClass}>Length (cm)</span><input className={inputClass} type="number" min="0" step="0.1" value={item.length} onChange={e => updateArchitrave(item.id, { length: num(e.target.value) })} /></label>
                          <label><span className={labelClass}>Quantity</span><input className={inputClass} type="number" min="0" step="1" value={item.quantity} onChange={e => updateArchitrave(item.id, { quantity: Math.max(0, Math.floor(num(e.target.value))) })} /></label>
                          <label><span className={labelClass}>Thickness (mm)</span><input className={inputClass} type="number" min="0" step="0.1" value={item.thickness} onChange={e => updateArchitrave(item.id, { thickness: num(e.target.value) })} /></label>
                          <label><span className={labelClass}>Price / metre (GH₵)</span><input className={inputClass} type="number" min="0" step="0.01" value={item.unitPricePerMetre} onChange={e => updateArchitrave(item.id, { unitPricePerMetre: num(e.target.value) })} /></label>
                        </div>
                        <p className="mt-2 text-xs text-neutral-500">Calculated length: {(item.length * item.quantity / 100).toFixed(2)} linear metres.</p>
                      </div>
                    ))}
                    {(activeSpace.architraves || []).length === 0 && <p className="rounded-lg border border-dashed p-3 text-sm text-neutral-500">No architrave sections added. Add each required length and quantity.</p>}
                  </div>
                </div>
                <div className="rounded-xl border bg-white p-5"><h3 className="font-bold">Door production hardware</h3><p className="mt-2 text-sm text-neutral-600">Door hinge packs are calculated from the number of leaves multiplied by hinges per door. Two physical hinges make one GH₵50 pack. One push-to-open mechanism is included for each door leaf. Sliding mechanisms are costed separately.</p></div>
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
                  const remainingWidth = Math.max(0, wall.length - usedWidth);
                  return (
                    <div key={wall.id} className="rounded-xl border-2 border-neutral-200 bg-neutral-50 p-4">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div><h3 className="text-base font-bold">{wall.name} – wardrobe box section</h3><p className="text-xs text-neutral-500">{usedWidth.toFixed(1)}cm allocated of {wall.length}cm · {remainingWidth.toFixed(1)}cm remaining · {wall.height}cm wall height</p></div>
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
                            </div>

                            <div className="mt-4">
                              <label className="flex items-center gap-2 rounded-lg border p-3 text-sm"><input type="checkbox" checked={box.drawerCaseEnabled} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, drawerCaseEnabled: e.target.checked } : item) }))} />Include separate drawer case insert</label>
                            </div>

                            {box.drawerCaseEnabled && (
                              <div className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                                <h4 className="font-semibold">Drawer case insert</h4>
                                <p className="mt-1 text-xs text-neutral-600">The drawer case is a separate box fitted inside the wardrobe. Its width automatically follows the internal wardrobe width ({internalWidth.toFixed(1)}cm).</p>
                                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                                  <label><span className={labelClass}>Drawer-case height (cm)</span><input className={inputClass} type="number" min="1" value={box.drawerCaseHeight} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, drawerCaseHeight: Math.max(0, num(e.target.value)) } : item) }))} /></label>
                                  <label><span className={labelClass}>Number of drawers</span><input className={inputClass} type="number" min="1" step="1" value={box.drawerCaseDrawers} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, drawerCaseDrawers: Math.max(1, Math.floor(num(e.target.value, 1))) } : item) }))} /></label>
                                  <label><span className={labelClass}>Drawer rail type</span><select className={inputClass} value={box.drawerRail} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, wardrobeBoxes: space.wardrobeBoxes.map(item => item.id === box.id ? { ...item, drawerRail: e.target.value as DrawerRail } : item) }))}><option value="undermount">Undermount – GH₵230 / pair</option><option value="push">Push-to-open – GH₵60 / pair</option><option value="standard">Standard – GH₵50 / pair</option></select></label>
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

                            {exceedsWallHeight && (
                              <p className="mt-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-700">Total height alert: wardrobe and loft total {totalHeight}cm, exceeding {wall.name} height of {wall.height}cm. Reduce the loft height or wardrobe height.</p>
                            )}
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
                  <div className="mt-4 grid gap-3 md:grid-cols-2">{activeSpace.walls.map(wall => <div key={wall.id} className="rounded-lg border p-3"><div className="mb-2 flex justify-between"><strong className="text-sm">{wall.name}</strong><button onClick={() => removeWall(wall.id)} className="text-xs text-red-700">Remove wall</button></div><div className="grid grid-cols-3 gap-2"><label><span className={labelClass}>Name</span><input className={inputClass} value={wall.name} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(x => x.id === wall.id ? { ...x, name: e.target.value } : x) }))} /></label><label><span className={labelClass}>Length (cm)</span><input className={inputClass} type="number" value={wall.length} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(x => x.id === wall.id ? { ...x, length: num(e.target.value) } : x) }))} /></label><label><span className={labelClass}>Height (cm)</span><input className={inputClass} type="number" value={wall.height} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, walls: space.walls.map(x => x.id === wall.id ? { ...x, height: num(e.target.value) } : x) }))} /></label></div></div>)}</div>
                </div>

                <div className="rounded-xl border bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">{activeSpace.name} – TV media wall planner</h2><p className="mt-1 text-sm text-neutral-600">Plan each console, tall unit, backdrop, fluted panel, floating shelf and stone worktop as a separate component. Material selection is split into carcass, door/front and back-panel boards.</p></div><button onClick={() => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: [...(space.tvComponents || []), { id: uid(), wallId: space.walls[0]?.id || "", name: "TV console", kind: "TV console", width: 180, height: 45, depth: 45, quantity: 1, divisions: 3, panelWidth: 16, panelLength: 305, panelUnitPrice: 95, hingesPerDoor: 2, drawers: 2, doors: 0, glassDoors: 0, shelves: 1, drawerRail: "undermount", doubleThickness: false, ledEnabled: false, ledLength: 0, materialId: space.carcassMaterialId, doorMaterialId: space.doorMaterialId, backMaterialId: space.backMaterialId }] }))} className="rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold text-white">+ Add TV component</button></div>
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
                        <label><span className={labelClass}>Component type</span><select className={inputClass} value={component.kind} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, kind: e.target.value as TvComponent["kind"] } : item) }))}>{["Tall unit", "TV console", "Backdrop", "Fluted panel", "Floating shelf", "Stone worktop"].map(value => <option key={value}>{value}</option>)}</select></label>
                        <label><span className={labelClass}>Assigned wall</span><select className={inputClass} value={component.wallId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, wallId: e.target.value } : item) }))}>{activeSpace.walls.map(wall => <option key={wall.id} value={wall.id}>{wall.name}</option>)}</select></label>
                        {([ [isFloating ? "Shelf length (cm)" : "Width (cm)", "width"], ["Height (cm)", "height"], ["Depth / width (cm)", "depth"], ["Quantity", "quantity"] ] as const).map(([label, key]) => <label key={key}><span className={labelClass}>{label}</span><input className={inputClass} type="number" min="0" value={component[key]} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, [key]: Math.max(0, num(e.target.value)) } : item) }))} /></label>)}
                        {isFluted && <><label><span className={labelClass}>Fluted panel width (cm)</span><input className={inputClass} type="number" min="1" value={component.panelWidth} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, panelWidth: num(e.target.value) } : item) }))} /></label><label><span className={labelClass}>Fluted panel length (cm)</span><input className={inputClass} type="number" min="1" value={component.panelLength} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, panelLength: num(e.target.value) } : item) }))} /></label><label><span className={labelClass}>Unit price per panel (GH₵)</span><input className={inputClass} type="number" min="0" value={component.panelUnitPrice} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, panelUnitPrice: num(e.target.value) } : item) }))} /></label></>}
                        {!isFloating && !isBackdrop && !isFluted && !isStone && <><label><span className={labelClass}>Internal divisions</span><input className={inputClass} type="number" min="0" value={component.divisions} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, divisions: num(e.target.value) } : item) }))} /></label><label><span className={labelClass}>Internal shelves</span><input className={inputClass} type="number" min="0" value={component.shelves} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, shelves: num(e.target.value) } : item) }))} /></label><label><span className={labelClass}>Drawers</span><input className={inputClass} type="number" min="0" value={component.drawers} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, drawers: num(e.target.value) } : item) }))} /></label><label><span className={labelClass}>Wooden doors</span><input className={inputClass} type="number" min="0" value={component.doors} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, doors: num(e.target.value) } : item) }))} /></label><label><span className={labelClass}>Glass doors</span><input className={inputClass} type="number" min="0" value={component.glassDoors} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, glassDoors: num(e.target.value) } : item) }))} /></label><label><span className={labelClass}>Hinges per door</span><input className={inputClass} type="number" min="0" value={component.hingesPerDoor} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, hingesPerDoor: num(e.target.value) } : item) }))} /></label><label><span className={labelClass}>Drawer rail type</span><select className={inputClass} value={component.drawerRail} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, drawerRail: e.target.value as DrawerRail } : item) }))}><option value="undermount">Undermount – GH₵230 / pair</option><option value="push">Push-to-open – GH₵60 / pair</option><option value="standard">Standard – GH₵50 / pair</option></select></label></>}
                      </div>

                      {!isFluted && !isStone && <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {!isFloating && <label><span className={labelClass}>Carcass board</span><select className={inputClass} value={component.materialId || activeSpace.carcassMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, materialId: e.target.value } : item) }))}><option value="">Select carcass board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>}
                        {!isFloating && !isBackdrop && <label><span className={labelClass}>Door / drawer-front board</span><select className={inputClass} value={component.doorMaterialId || activeSpace.doorMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, doorMaterialId: e.target.value } : item) }))}><option value="">Use default door board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>}
                        <label><span className={labelClass}>Back-panel board</span><select className={inputClass} value={component.backMaterialId || activeSpace.backMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, backMaterialId: e.target.value } : item) }))}><option value="">Select back-panel material</option>{backItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>
                      </div>}

                      {isFloating && <div className="mt-4 rounded-lg border p-3"><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={component.doubleThickness} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, doubleThickness: e.target.checked } : item) }))} />Double-fluted 18mm shelf</label><p className="mt-2 text-xs text-neutral-600">{component.doubleThickness ? "36mm total thickness (2 × 18mm boards)." : "18mm total thickness (1 × 18mm board)."} Enter the shelf length and depth above; the cut list uses those exact dimensions.</p><label className="mt-3 block max-w-sm"><span className={labelClass}>Shelf board</span><select className={inputClass} value={component.materialId || activeSpace.carcassMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, materialId: e.target.value } : item) }))}><option value="">Select shelf board</option>{boardItems.map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label></div>}

                      {!isStone && <div className="mt-4 rounded-lg border p-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={component.ledEnabled} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, ledEnabled: e.target.checked } : item) }))} />Include LED lighting on this component (customer accessory)</label>{component.ledEnabled && <label className="mt-3 block max-w-xs"><span className={labelClass}>LED run length (metres)</span><input className={inputClass} type="number" min="0" step="0.1" value={component.ledLength} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, tvComponents: space.tvComponents.map(item => item.id === component.id ? { ...item, ledLength: num(e.target.value) } : item) }))} /></label>}</div>}
                    </div>
                  );
                })}
                <div className="rounded-xl border bg-white p-4"><h3 className="font-semibold">Media equipment, ventilation and installation notes</h3><textarea className={`${inputClass} mt-3`} rows={4} value={activeSpace.notes} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, notes: e.target.value }))} placeholder="TV width/height, soundbar, decoder, console, router, ventilation openings, cable routes, access panels, wall construction and fixing requirements…" /></div>
              </div>
            ) : activeSpace.projectType === "Bed" ? (
              <div className="space-y-5">
                <div className="rounded-xl border bg-white p-5">
                  <h2 className="text-lg font-bold">{activeSpace.name} – bed frame estimator</h2>
                  <p className="mt-1 text-sm text-neutral-600">Select the construction thickness of each bed component. A 36mm member is calculated as two bonded 18mm boards. Slat quantities are calculated from the bed length and clear spacing.</p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {([ ["Bed width (cm)", "width"], ["Bed length (cm)", "length"], ["Frame height (cm)", "frameHeight"], ["Headboard height (cm)", "headboardHeight"], ["Slat width (cm)", "slatWidth"], ["Clear slat spacing (cm)", "slatSpacing"], ["Centre support legs", "supportLegs"], ["Bedside drawer count", "bedsideDrawers"], ["Bedside width (cm)", "bedsideWidth"], ["Bedside height (cm)", "bedsideHeight"], ["Bedside depth (cm)", "bedsideDepth"] ] as const).map(([label, key]) => <label key={key}><span className={labelClass}>{label}</span><input className={inputClass} type="number" min="0" value={activeSpace.bed[key]} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, [key]: Math.max(0, num(e.target.value)) } }))} /></label>)}
                    <label><span className={labelClass}>Bed frame thickness</span><select className={inputClass} value={activeSpace.bed.frameThickness} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, frameThickness: Number(e.target.value) as 18 | 36 } }))}><option value="18">18mm</option><option value="36">36mm – double 18mm</option></select></label>
                    <label><span className={labelClass}>Slat thickness</span><select className={inputClass} value={activeSpace.bed.slatThickness} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, slatThickness: Number(e.target.value) as 18 | 36 } }))}><option value="18">18mm</option><option value="36">36mm – double 18mm</option></select></label>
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
                  <p className="mt-1 text-xs text-neutral-500">Select the correct bed connector, frame bracket or fastener from the hardware catalogue and enter the quantity required for this bed.</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label><span className={labelClass}>Fastener / bracket item</span><select className={inputClass} value={activeSpace.bed.frameFastenerMaterialId} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, frameFastenerMaterialId: e.target.value } }))}><option value="">Select bed fastener / bracket</option>{catalogue.filter(item => /hardware|fastener|bracket|connector|bed fitting|bed frame/i.test(`${item.category || ""} ${itemName(item)}`)).map(item => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))} / {item.unit || "piece"}</option>)}</select></label>
                    <label><span className={labelClass}>Fastener / bracket quantity</span><input className={inputClass} type="number" min="0" value={activeSpace.bed.frameFastenerQuantity} onChange={e => updateSpace(activeSpace.id, space => ({ ...space, bed: { ...space.bed, frameFastenerQuantity: Math.max(0, Math.floor(num(e.target.value))) } }))} /></label>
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
              <div className="mt-3 space-y-3">{(activeSpace.additionalMaterials || []).map((item, index) => <div key={item.id} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2 lg:grid-cols-5"><label className="lg:col-span-2"><span className={labelClass}>Catalogue board / material / item</span><select className={inputClass} value={item.catalogueId} onChange={(event) => { const selected = catalogue.find((entry) => entry.id === event.target.value); updateAdditionalMaterial(item.id, { catalogueId: event.target.value, description: selected ? itemName(selected) : item.description, unit: selected && boardItems.some((board) => board.id === selected.id) ? "sheet(s)" : (selected?.unit || item.unit), unitPrice: selected ? itemPrice(selected) : item.unitPrice }); }}><option value="">Manual item / choose catalogue</option>{catalogue.filter((entry) => entry.is_active !== false).map((entry) => <option key={entry.id} value={entry.id}>{itemName(entry)} – {money(itemPrice(entry))}</option>)}</select></label><label><span className={labelClass}>Description</span><input className={inputClass} value={item.description} onChange={(event) => updateAdditionalMaterial(item.id, { description: event.target.value })} /></label><label><span className={labelClass}>Quantity</span><input className={inputClass} type="number" min="0" step="0.01" value={item.quantity} onChange={(event) => updateAdditionalMaterial(item.id, { quantity: num(event.target.value) })} /></label><label><span className={labelClass}>Unit</span><select className={inputClass} value={item.unit} onChange={(event) => updateAdditionalMaterial(item.id, { unit: event.target.value })}><option value="sheet(s)">Sheet(s)</option><option value="board(s)">Board(s)</option><option value="piece(s)">Piece(s)</option><option value="set(s)">Set(s)</option><option value="length(s)">Length(s)</option><option value="item(s)">Item(s)</option></select></label><div className="flex items-end gap-2"><label className="min-w-0 flex-1"><span className={labelClass}>Unit price (GH₵)</span><input className={inputClass} type="number" min="0" value={item.unitPrice} onChange={(event) => updateAdditionalMaterial(item.id, { unitPrice: num(event.target.value) })} /></label><button onClick={() => updateSpace(activeSpace.id, (space) => ({ ...space, additionalMaterials: (space.additionalMaterials || []).filter((entry) => entry.id !== item.id) }))} className="mb-1 text-xs font-semibold text-red-700">Remove</button></div><p className="text-xs text-neutral-500 sm:col-span-2 lg:col-span-5">Line total: <strong>{money(item.quantity * item.unitPrice)}</strong></p></div>)}</div>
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
          specified colour within each space. The estimate
          reserves 1cm edge trim and 4mm saw kerf, but does not yet enforce
          grain direction or workshop-specific cutting constraints. Review
          any oversized-panel warnings before procurement. Worktop estimation assumes 840cm of 60cm-deep strips
          per sheet. Glass sheet nesting is calculated separately from aluminium glass-door profile lengths; each individual glass door has its own perimeter allowance.
        </p>
      </div>
    </main>
  );
}
