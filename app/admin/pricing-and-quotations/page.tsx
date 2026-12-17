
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
  width: number; height: number; quantity: number; hingesPerDoor: number;
  architraveWidth: number; architraveThickness: number; architraveUnitPrice: number;
  slidingDoor: boolean; slidingSets: number;
};

type WardrobeBox = {
  id: string; wallId: string; width: number; height: number; depth: number;
  doors: number; glassDoors: number; drawers: number; shelves: number;
  hangerRails: number; topCompartment: boolean; loft: boolean; hingesPerDoor: number;
  drawerRail: DrawerRail; materialId: string; doorMaterialId: string; backMaterialId: string;
};
type TvComponent = {
  id: string; wallId: string; name: string; kind: "Tall unit" | "TV console" | "Backdrop" | "Fluted panel" | "Floating shelf" | "Stone worktop";
  width: number; height: number; depth: number; quantity: number; divisions: number; panelWidth: number; panelLength: number; panelUnitPrice: number; hingesPerDoor: number;
  drawers: number; doors: number; glassDoors: number; shelves: number; doubleThickness: boolean;
  materialId: string; doorMaterialId: string; backMaterialId: string;
};
type BedSpec = {
  width: number; length: number; frameHeight: number; headboardHeight: number;
  slatWidth: number; slatSpacing: number; centreRail: boolean; supportLegs: number;
  bedsideDrawers: number; bedsideWidth: number; bedsideHeight: number; bedsideDepth: number;
  wallCladding: boolean; wallCladdingWidth: number; wallCladdingHeight: number;
  wallCladdingMaterial: "wood" | "pvc";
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
    fabricationPanels: [],
    additionalMaterials: [],
    door: { width: 90, height: 210, quantity: 1, hingesPerDoor: 2,
      architraveWidth: 7, architraveThickness: 1.8, architraveUnitPrice: 0,
      slidingDoor: false, slidingSets: 0 },
    wardrobeBoxes: [],
    tvComponents: [],
    bed: { width: 160, length: 200, frameHeight: 35, headboardHeight: 110,
      slatWidth: 8, slatSpacing: 6, centreRail: true, supportLegs: 2,
      bedsideDrawers: 0, bedsideWidth: 45, bedsideHeight: 45, bedsideDepth: 40,
      wallCladding: false, wallCladdingWidth: 300, wallCladdingHeight: 240, wallCladdingMaterial: "wood" },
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
  level: "floor" | "wc" | "loft"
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
 * Conservative first-fit decreasing guillotine nesting.
 * Dimensions are centimetres. A 10mm perimeter trim is removed from each
 * stock sheet edge and 4mm saw kerf is reserved between every pair of cuts.
 * Each panel is inflated by one kerf allowance so the estimator does not
 * silently assume zero-width cuts. Grain direction is not assumed; rotation
 * remains available because the current catalogue has no grain-direction field.
 */
function countSheets(
  rectangles: Array<{ w: number; h: number }>,
  rawSheetWidth: number,
  rawSheetHeight: number
): { sheets: number; unplaceable: Array<{ w: number; h: number }> } {
  const trim = 1;
  const kerf = 0.4;
  const sheetWidth = rawSheetWidth - trim * 2;
  const sheetHeight = rawSheetHeight - trim * 2;
  const remaining = rectangles
    .map((piece) => ({ w: piece.w + kerf, h: piece.h + kerf }))
    .sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h);

  const sheets: Array<{ free: Array<{ x: number; y: number; w: number; h: number }> }> = [];
  const unplaceable: Array<{ w: number; h: number }> = [];

  for (const piece of remaining) {
    const orientations = [
      { w: piece.w, h: piece.h },
      { w: piece.h, h: piece.w },
    ];
    if (!orientations.some((o) => o.w <= sheetWidth && o.h <= sheetHeight)) {
      unplaceable.push({ w: piece.w - kerf, h: piece.h - kerf });
      continue;
    }

    let placed = false;
    for (const sheet of sheets) {
      for (let index = 0; index < sheet.free.length; index++) {
        const free = sheet.free[index];
        const orientation = orientations.find(
          (o) => o.w <= free.w + 0.001 && o.h <= free.h + 0.001
        );
        if (!orientation) continue;

        sheet.free.splice(index, 1);
        const rightWidth = free.w - orientation.w;
        const bottomHeight = free.h - orientation.h;
        if (rightWidth > 0.1) {
          sheet.free.push({ x: free.x + orientation.w, y: free.y, w: rightWidth, h: orientation.h });
        }
        if (bottomHeight > 0.1) {
          sheet.free.push({ x: free.x, y: free.y + orientation.h, w: free.w, h: bottomHeight });
        }
        placed = true;
        break;
      }
      if (placed) break;
    }
    if (placed) continue;

    const orientation = orientations.find((o) => o.w <= sheetWidth && o.h <= sheetHeight)!;
    const nextSheet = { free: [] as Array<{ x: number; y: number; w: number; h: number }> };
    const rightWidth = sheetWidth - orientation.w;
    const bottomHeight = sheetHeight - orientation.h;
    if (rightWidth > 0.1) nextSheet.free.push({ x: orientation.w, y: 0, w: rightWidth, h: orientation.h });
    if (bottomHeight > 0.1) nextSheet.free.push({ x: 0, y: orientation.h, w: sheetWidth, h: bottomHeight });
    sheets.push(nextSheet);
  }

  return { sheets: sheets.length, unplaceable };
}

function generatedProjectPanels(space: Space, catalogue: CatalogueItem[]): FabricationPanel[] {
  const panels: FabricationPanel[] = [];
  const add = (component: string, materialId: string, width: number, height: number, quantity = 1) => {
    if (width > 0 && height > 0 && quantity > 0 && materialId) panels.push({ id: uid(), component, materialId, width, height, quantity, colour: "" });
  };
  const addWallCovering = (component: string, materialId: string, width: number, height: number) => {
    if (!materialId || width <= 0 || height <= 0) return;
    const material = catalogue.find(item => item.id === materialId);
    const stock = parseBoardDimensions(material?.dimensions);
    const maxW = Math.max(1,stock.width), maxH = Math.max(1,stock.height);
    for (let y=0; y<height; y+=maxH) for (let x=0; x<width; x+=maxW) {
      add(component,materialId,Math.min(maxW,width-x),Math.min(maxH,height-y),1);
    }
  };
  if (space.projectType === "Wardrobe") {
    for (const [index, box] of (space.wardrobeBoxes || []).entries()) {
      const tag = `Wardrobe box ${index + 1}`;
      const t = 1.8;
      const internalW = Math.max(0, box.width - 2*t);
      const carcassDepth = Math.max(0, box.depth - 3.6);
      const bodyHeight = Math.max(0, box.height - (box.topCompartment ? 50 : 0));
      add(`${tag} side panels`, box.materialId || space.carcassMaterialId, carcassDepth, bodyHeight, 2);
      add(`${tag} top and bottom`, box.materialId || space.carcassMaterialId, internalW, carcassDepth, 2);
      add(`${tag} internal shelves`, box.materialId || space.carcassMaterialId, internalW, carcassDepth, box.shelves);
      add(`${tag} 4mm back`, box.backMaterialId || space.backMaterialId, box.width, bodyHeight, 1);
      if (box.topCompartment) {
        add(`${tag} luggage compartment divider`, box.materialId || space.carcassMaterialId, internalW, carcassDepth, 1);
        add(`${tag} luggage compartment shelf`, box.materialId || space.carcassMaterialId, internalW, carcassDepth, 1);
      }
      add(`${tag} wooden doors`, box.doorMaterialId || space.doorMaterialId || box.materialId || space.carcassMaterialId, box.width / Math.max(1, box.doors + box.glassDoors), bodyHeight, box.doors);
      add(`${tag} drawer fronts`, box.doorMaterialId || space.doorMaterialId || box.materialId || space.carcassMaterialId, internalW, 22, box.drawers);
      add(`${tag} drawer sides`, box.materialId || space.carcassMaterialId, Math.max(0,carcassDepth-5), 15, box.drawers*2);
      add(`${tag} drawer backs and bottoms`, box.materialId || space.carcassMaterialId, Math.max(0,internalW-3.6), Math.max(0,carcassDepth-5), box.drawers*2);
      if (box.loft) {
        add(`${tag} separate loft sides`, box.materialId || space.carcassMaterialId, carcassDepth, 50, 2);
        add(`${tag} separate loft top and bottom`, box.materialId || space.carcassMaterialId, internalW, carcassDepth, 2);
        add(`${tag} separate loft back`, box.backMaterialId || space.backMaterialId, box.width, 50, 1);
      }
    }
  }
  if (space.projectType === "TV Unit") {
    for (const [index, c] of (space.tvComponents || []).entries()) {
      const tag = `${c.name || c.kind} ${index + 1}`;
      const mat = c.materialId || space.carcassMaterialId;
      const doorMat = c.doorMaterialId || space.doorMaterialId || mat;
      if (c.kind === "Backdrop") {
        for (let i=0;i<c.quantity;i++) addWallCovering(tag,mat,c.width,c.height);
        continue;
      }
      if (c.kind === "Fluted panel" || c.kind === "Stone worktop") continue;
      if (c.kind === "Floating shelf") {
        add(tag, mat, c.width, c.depth, c.doubleThickness ? c.quantity * 2 : c.quantity);
        continue;
      }
      const internalW = Math.max(0, c.width - 3.6);
      const bodyH = Math.max(0, c.height - 3.6);
      add(`${tag} sides`, mat, c.depth, bodyH, 2*c.quantity);
      add(`${tag} top and bottom`, mat, internalW, c.depth, 2*c.quantity);
      add(`${tag} divisions`, mat, c.depth, bodyH, Math.max(0,c.divisions-1)*c.quantity);
      add(`${tag} shelves`, mat, internalW, c.depth, c.shelves*c.quantity);
      add(`${tag} doors`, doorMat, c.width/Math.max(1,c.doors+c.glassDoors), bodyH, c.doors*c.quantity);
      add(`${tag} drawer fronts`, doorMat, internalW/Math.max(1,c.drawers), 20, c.drawers*c.quantity);
      add(`${tag} backs`, c.backMaterialId || space.backMaterialId, c.width, c.height, c.quantity);
    }
  }
  if (space.projectType === "Bed") {
    const b = space.bed;
    const mat = space.carcassMaterialId;
    const sideRailLength = Math.max(0, b.length - 2*1.8);
    const slats = Math.max(0, Math.floor((b.length + Math.max(0,b.slatSpacing)) / Math.max(0.1,b.slatWidth + Math.max(0,b.slatSpacing))));
    add("Bed side rails", mat, sideRailLength, b.frameHeight, 2);
    add("Bed head and foot rails", mat, Math.max(0,b.width-3.6), b.frameHeight, 2);
    add("Bed support slats", mat, b.centreRail ? Math.max(0,(b.width-3.6)/2) : b.width, b.slatWidth, slats * (b.centreRail ? 2 : 1));
    add("Double-thickness headboard (two bonded 18mm panels)", mat, b.width, b.headboardHeight, 2);
    if (b.centreRail) add("Longitudinal centre support rail", mat, sideRailLength, 8, 1);
    if (b.bedsideDrawers > 0) {
      add("Bedside drawer carcass sides", mat, b.bedsideDepth, b.bedsideHeight, 2*b.bedsideDrawers);
      add("Bedside drawer top and bottom", mat, b.bedsideWidth-3.6, b.bedsideDepth, 2*b.bedsideDrawers);
      add("Bedside drawer fronts", space.doorMaterialId || mat, b.bedsideWidth, 20, b.bedsideDrawers);
    }
    if (b.wallCladding && b.wallCladdingMaterial === "wood") addWallCovering("Bed wall cladding", mat, b.wallCladdingWidth, b.wallCladdingHeight);
  }
  return panels;
}

function calculateFabricationSpace(
  space: Space,
  catalogue: CatalogueItem[]
): SpaceCalculation {
  const lines: CostLine[] = [];
  const warnings: string[] = [];
  const groups = new Map<string, { item: CatalogueItem; panels: Array<{ w: number; h: number }>; label: string }>();

  if (space.projectType === "Door") {
    const door = space.door;
    const leafMaterial = findByIdOrName(catalogue, space.doorMaterialId || space.carcassMaterialId, ["18mm"]);
    if (!leafMaterial) warnings.push("Door leaf: select an 18mm board in Default materials before calculating the door.");
    else {
      const key = `${leafMaterial.id}::${(leafMaterial.colour || "").toLowerCase()}`;
      const group = groups.get(key) || { item: leafMaterial, panels: [], label: `Door leaf – ${leafMaterial.colour?.trim() || "Unspecified colour"}` };
      for (let i = 0; i < Math.max(0, Math.floor(num(door?.quantity, 1))) * 2; i++) group.panels.push({ w: num(door?.width, 90), h: num(door?.height, 210) });
      groups.set(key, group);
    }
  }

  const scheduledPanels = space.projectType === "Full Interior" ? [] : [...(space.fabricationPanels || []), ...generatedProjectPanels(space, catalogue)];
  for (const panel of scheduledPanels) {
    const width = Math.max(0, num(panel.width));
    const height = Math.max(0, num(panel.height));
    const quantity = Math.max(0, Math.floor(num(panel.quantity)));
    if (!panel.component.trim() || !width || !height || !quantity) continue;
    const material = catalogue.find((item) => item.id === panel.materialId);
    if (!material) {
      warnings.push(`${panel.component}: select a catalogue material before this panel can be costed.`);
      continue;
    }
    const colour = panel.colour.trim() || material.colour?.trim() || "Unspecified colour";
    const key = `${material.id}::${colour.toLowerCase()}`;
    const group = groups.get(key) || { item: material, panels: [], label: `${panel.component} – ${colour}` };
    for (let i = 0; i < quantity; i++) group.panels.push({ w: width, h: height });
    groups.set(key, group);
  }

  groups.forEach((group) => {
    const stock = parseBoardDimensions(group.item.dimensions);
    const nesting = countSheets(group.panels, stock.width, stock.height);
    const sheetCount = nesting.sheets + nesting.unplaceable.length;
    if (nesting.unplaceable.length) {
      warnings.push(`${group.label}: ${nesting.unplaceable.length} panel(s) exceed the selected sheet size. Check the panel dimensions and stock format.`);
    }
    if (sheetCount > 0) {
      lines.push(makeLine(`${group.label} – ${itemName(group.item)}`, sheetCount, "sheet(s)", itemPrice(group.item), "materials", `${stock.width} × ${stock.height}cm stock; nesting estimate includes 1cm edge trim and 4mm kerf`));
      lines.push(makeLine("Board cutting", sheetCount, "board(s)", 20, "processing"));
      lines.push(makeLine("Board grooving", sheetCount, "board(s)", 10, "processing"));
    }
  });

  if (["Wardrobe","TV Unit","Bed"].includes(space.projectType) && scheduledPanels.length > 0) {
    const edgingMetres = scheduledPanels.reduce((sum,panel)=>sum + (2*(panel.width+panel.height)/100)*Math.max(0,panel.quantity),0);
    if (edgingMetres > 0) lines.push(makeLine("PVC edge banding (estimated panel perimeter)",Math.ceil(edgingMetres),"metre(s)",8,"processing","Planning allowance based on full panel perimeter; revise to the actual exposed edges in the final cut list."));
  }

  if (space.projectType === "Door") {
    const door = space.door;
    const count = Math.max(0, Math.floor(num(door?.quantity, 1)));
    const hinges = Math.max(0, Math.floor(num(door?.hingesPerDoor, 2))) * count;
    if (hinges > 0) lines.push(makeLine("Door hinges (2 physical hinges per pack)", Math.ceil(hinges / 2), "pack(s)", 50, "hardware"));
    if (door?.slidingDoor && num(door.slidingSets) > 0) lines.push(makeLine("Sliding door mechanism set", num(door.slidingSets), "set(s)", 1500, "hardware"));
    const architraveRun = ((2 * num(door?.height, 210) + num(door?.width, 90)) * count) / 100;
    if (architraveRun > 0 && num(door?.architraveUnitPrice) > 0) {
      lines.push(makeLine(`Door architrave (${num(door?.architraveThickness, 1.8)}mm thick × ${num(door?.architraveWidth, 7)}cm face)`, architraveRun, "metre(s)", num(door?.architraveUnitPrice), "materials"));
    } else if (architraveRun > 0) warnings.push("Door architrave: enter its price per metre or add it as an additional material.");
  }

  if (space.projectType === "Wardrobe") {
    let railMetres = 0, hangerCorners = 0, hingeCount = 0, railPairs = 0;
    for (const box of space.wardrobeBoxes || []) {
      const internalWidth = Math.max(0, box.width - 3.6);
      railMetres += (internalWidth / 100) * Math.max(0, box.hangerRails);
      hangerCorners += Math.max(0, box.hangerRails) * 2;
      hingeCount += Math.max(0, box.doors + box.glassDoors) * Math.max(0, Math.floor(box.hingesPerDoor ?? 2));
      railPairs += Math.max(0, box.drawers);
      if (box.glassDoors > 0) {
        const glassWidth = box.width / Math.max(1, box.doors + box.glassDoors);
        const glassArea = glassWidth * box.height * box.glassDoors / 10000;
        const glassItem = findItem(catalogue,["glass"]);
        if (glassItem) lines.push(makeLine("Wardrobe glass panels (40 × 240cm stock planning)", Math.ceil(glassArea / 0.96), "sheet(s)", itemPrice(glassItem), "materials", `${glassArea.toFixed(2)}m² glass required; stock reference 40 × 240cm`));
        else warnings.push("Wardrobe glass doors selected; add the 40 × 240cm glass stock and price to the catalogue or Additional materials.");
        warnings.push("Wardrobe glass doors: add the selected aluminium frame/profile price under Additional materials; the estimator has calculated glass stock separately.");
      }
      if (box.width > 0 && box.wallId) {
        const wall = space.walls.find(w => w.id === box.wallId);
        if (wall) {
          const run = (space.wardrobeBoxes || []).filter(b => b.wallId === box.wallId).reduce((n,b) => n+b.width,0);
          if (run > wall.length + 0.001) warnings.push(`${wall.name}: wardrobe boxes occupy ${run.toFixed(1)}cm, exceeding the ${wall.length}cm wall length.`);
          if (box.height + (box.loft ? 50 : 0) > wall.height) warnings.push(`${wall.name}: wardrobe plus separate loft reaches ${box.height + (box.loft ? 50 : 0)}cm, exceeding wall height ${wall.height}cm.`);
        }
      }
    }
    if (railMetres > 0) lines.push(makeLine("Wardrobe hanger rail (GH₵120 per 3m stock length)", Math.ceil(railMetres/3), "3m length(s)", 120, "hardware", `${railMetres.toFixed(2)} linear metres required; internal width excludes 18mm side boards`));
    for (const box of space.wardrobeBoxes || []) {
      if (box.shelves > 0 && box.width > 75) warnings.push(`Wardrobe box ${box.width}cm wide: shelf span exceeds the 75cm planning range for an 18mm shelf; add a centre divider or specify thicker/reinforced shelving.`);
      if (box.hangerRails > 0 && box.width > 100) warnings.push(`Wardrobe box ${box.width}cm wide: provide an intermediate hanger-rail support; avoid unsupported spans over approximately 90–100cm.`);
    }
    const wardrobeScrews = findItem(catalogue,["screw"]);
    if ((space.wardrobeBoxes||[]).length > 0) {
      if (wardrobeScrews) lines.push(makeLine("Wardrobe assembly screws (provisional one catalogue pack per box)",(space.wardrobeBoxes||[]).length,wardrobeScrews.unit||"pack(s)",itemPrice(wardrobeScrews),"hardware","Confirm actual screw type, pack size and fixing schedule before fabrication."));
      else warnings.push("Wardrobe assembly screws: add the selected screw pack to the catalogue or Additional materials; quantity depends on the final fixing schedule.");
    }
    if (hangerCorners > 0) lines.push(makeLine("Wardrobe hanger rail end corners", hangerCorners, "piece(s)", 6, "hardware"));
    if (hingeCount > 0) lines.push(makeLine("Wardrobe hinges (2 physical hinges per pack)", Math.ceil(hingeCount/2), "pack(s)", 50, "hardware"));
    if (railPairs > 0) lines.push(makeLine("Wardrobe drawer rail pairs", railPairs, "pair(s)", 230, "hardware"));
    for (const box of space.wardrobeBoxes || []) if (box.height > 200 && (box.doors + box.glassDoors) > 0 && box.hingesPerDoor < 4) warnings.push(`Tall wardrobe door (${box.height}cm): ${box.hingesPerDoor} hinges selected per door. Consider 4 hinges for a 240cm door, subject to actual door weight and manufacturer guidance.`);
  }
  if (space.projectType === "Bed") {
    const b = space.bed;
    const slats = Math.max(0, Math.floor((b.length + Math.max(0,b.slatSpacing)) / Math.max(0.1,b.slatWidth + Math.max(0,b.slatSpacing)))) * (b.centreRail ? 2 : 1);
    if (slats > 0) lines.push(makeLine("Bed support slats", slats, "piece(s)", 0, "materials", `${b.slatWidth}cm slat width; ${b.slatSpacing}cm clear spacing; calculated across ${b.length}cm bed length. Select a priced timber/board material to cost these.`));
    if (!space.carcassMaterialId) warnings.push("Bed frame: select a suitable board/timber material in Default materials. No timber price has been assumed.");
    const bedScrews = findItem(catalogue,["screw"]);
    if (bedScrews) lines.push(makeLine("Bed frame assembly screws",1,bedScrews.unit||"pack(s)",itemPrice(bedScrews),"hardware","Confirm actual screw type and quantity against the final fixing schedule."));
    else warnings.push("Bed frame screws: add the selected screw pack to the catalogue or Additional materials.");
    if (b.centreRail) lines.push(makeLine("Bed centre support legs", Math.max(1,b.supportLegs), "piece(s)", 0, "hardware", "Centre longitudinal rail selected; enter leg cost under Additional materials if not in catalogue."));
    if (b.bedsideDrawers > 0) lines.push(makeLine("Bedside drawer rail pairs", b.bedsideDrawers, "pair(s)", 230, "hardware"));
    if (b.slatSpacing > 9) warnings.push("Bed slat gap exceeds 9cm. Check the mattress manufacturer's maximum permitted slat spacing before fabrication.");
    if (b.width >= 140 && !b.centreRail) warnings.push("Wide bed selected without a centre support rail. A centre rail and support legs are recommended for wider frames.");
    if (b.wallCladding && b.wallCladdingMaterial === "pvc") {
      const pvc = findItem(catalogue,["pvc","panel"]);
      if (pvc) lines.push(makeLine("PVC wall cladding panels (15 × 240cm catalogue item)", Math.ceil(b.wallCladdingWidth/15)*Math.ceil(b.wallCladdingHeight/240), "panel(s)", itemPrice(pvc), "materials"));
      else warnings.push("PVC wall cladding: add the 15 × 240cm PVC panel to the catalogue or enter it under Additional materials.");
    }
  }
  if (space.projectType === "TV Unit") {
    for (const c of space.tvComponents || []) {
      if (c.kind === "Stone worktop") {
        const stone = findItem(catalogue,["stone"]);
        const sheets = Math.ceil(Math.max(0,c.width)/840);
        if (sheets > 0) lines.push(makeLine("TV unit stone worktop (60cm strip yield; approx. 180 × 280cm sheet)",sheets,"sheet(s)",stone?itemPrice(stone):3500,"materials",`${c.width}cm worktop run; estimated coverage 840cm per sheet`));
      }
      if (c.kind === "Fluted panel") {
        const panelWidth = Math.max(1,c.panelWidth || 16), panelLength = Math.max(1,c.panelLength || 305);
        const count = Math.ceil(c.width / panelWidth) * Math.ceil(c.height / panelLength) * Math.max(1,c.quantity);
        lines.push(makeLine(`WPC fluted wall panels (${panelWidth} × ${panelLength}cm)`, count, "panel(s)", Math.max(0,c.panelUnitPrice ?? 95), "materials", "Editable planning dimensions and price; verify supplier specification before quotation."));
      }
      if (c.glassDoors > 0) {
        const glassArea = (c.width/Math.max(1,c.doors+c.glassDoors))*c.height*c.glassDoors*c.quantity/10000;
        const glassItem = findItem(catalogue,["glass"]);
        if (glassItem) lines.push(makeLine("TV unit glass panels (40 × 240cm stock)", Math.ceil(glassArea/0.96), "sheet(s)", itemPrice(glassItem), "materials", `${glassArea.toFixed(2)}m² required`));
        else warnings.push(`${c.name}: glass doors selected; add 40 × 240cm glass stock/price under Additional materials or catalogue.`);
      }
      const hinges = (c.doors+c.glassDoors)*c.quantity*Math.max(0,Math.floor(c.hingesPerDoor ?? 2));
      if (hinges>0) lines.push(makeLine(`${c.name} door hinges`,Math.ceil(hinges/2),"pack(s)",50,"hardware","Two physical hinges per GH₵50 pack; verify final count against door weight and hinge manufacturer guidance."));
      if (c.drawers>0) lines.push(makeLine(`${c.name} drawer rail pairs`,c.drawers*c.quantity,"pair(s)",230,"hardware"));
      if (c.height > 200 && c.kind === "Tall unit" && c.doors > 0 && c.hingesPerDoor < 4) warnings.push(`${c.name}: ${c.hingesPerDoor} hinges selected per door. Consider 4 for a door above 200cm, subject to door weight and the hinge manufacturer's chart.`);
      const wall = space.walls.find(w=>w.id===c.wallId);
      if (wall && c.height > wall.height) warnings.push(`${wall.name}: ${c.name} height ${c.height}cm exceeds wall height ${wall.height}cm.`);
      if (c.glassDoors > 0) warnings.push(`${c.name}: add the selected glass frame/profile price under Additional materials.`);
    }
    const tvCabinetCount = (space.tvComponents||[]).filter(c=>["Tall unit","TV console"].includes(c.kind)).reduce((n,c)=>n+c.quantity,0);
    const tvScrews = findItem(catalogue,["screw"]);
    if (tvCabinetCount > 0) {
      if (tvScrews) lines.push(makeLine("TV unit assembly screws (provisional one catalogue pack per cabinet component)",tvCabinetCount,tvScrews.unit||"pack(s)",itemPrice(tvScrews),"hardware","Confirm screw type, pack size and final fixing schedule."));
      else warnings.push("TV unit assembly screws: add the selected screw pack to the catalogue or Additional materials.");
    }
    for (const wall of space.walls) {
      const wallRun = (space.tvComponents||[]).filter(c=>c.wallId===wall.id && ["Tall unit","TV console"].includes(c.kind)).reduce((sum,c)=>sum+c.width*c.quantity,0);
      if (wallRun > wall.length + 0.001) warnings.push(`${wall.name}: TV console and tall units occupy ${wallRun.toFixed(1)}cm, exceeding the ${wall.length}cm wall length.`);
    }
  }

  for (const extra of space.additionalMaterials || []) {
    const quantity = Math.max(0, num(extra.quantity));
    const catalogueItem = catalogue.find((item) => item.id === extra.catalogueId);
    const unitPrice = catalogueItem ? itemPrice(catalogueItem) : Math.max(0, num(extra.unitPrice));
    const description = extra.description.trim() || (catalogueItem ? itemName(catalogueItem) : "Additional material");
    if (quantity > 0) {
      if (!catalogueItem && unitPrice <= 0) warnings.push(`${description}: add a catalogue item or enter a unit price.`);
      lines.push(makeLine(description, quantity, extra.unit || catalogueItem?.unit || "item(s)", unitPrice, "materials"));
    }
  }

  // Keep selected hardware and accessories itemised for every project type,
  // not only kitchens. Hardware remains part of the main project cost while
  // accessories are tracked separately for the quotation summary.
  for (const [id, quantityValue] of Object.entries(space.accessories || {})) {
    const quantity = Math.max(0, num(quantityValue));
    if (quantity <= 0) continue;

    const item = catalogue.find((catalogueItem) => catalogueItem.id === id);
    if (!item) continue;

    const category = (item.category || "").toLowerCase();
    const group = category.includes("hardware") ? "hardware" : "accessory";
    lines.push(
      makeLine(
        itemName(item),
        quantity,
        item.unit || "piece(s)",
        itemPrice(item),
        group
      )
    );
  }

  const mainProjectCost = lines
    .filter((line) => line.group !== "accessory")
    .reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
  const accessoryTotal = lines
    .filter((line) => line.group === "accessory")
    .reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);

  return { space, lines, mainProjectCost, accessoryTotal, layoutWarnings: warnings };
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
  if (space.projectType !== "Kitchen") return calculateFabricationSpace(space, catalogue);
  const lines: CostLine[] = [];

  const cabinets = space.cabinets
    .map((cabinet) => ({
      ...cabinet,
      width: effectiveCabinetWidth(space, cabinet),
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

  let baseRun = 0;
  let dcDrawerCount = 0;
  let tcRun = 0;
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

    const carcassPanels = [
      { w: depth, h: height },
      { w: depth, h: height },
      { w: depth, h: width },
      { w: depth, h: width },
    ];

    for (
      let shelf = 0;
      shelf < Math.max(0, Math.floor(cabinet.shelves));
      shelf++
    ) {
      carcassPanels.push({ w: depth, h: width });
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
        width / Math.max(1, woodenDoors + glassDoors),
        height,
        "18mm wooden doors",
        quantity,
        colour
      );
    }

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

    addPanel(
      back,
      width,
      height,
      "4mm back panels",
      quantity,
      colour
    );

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

      // One complete rectangular frame per cabinet, not one frame per door.
      // Example: 70cm wide × 90cm high = 3.2m per cabinet.
      // Quantity 2 = 6.4m, requiring 3 lengths of 3m.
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
    const sheets = nesting.sheets + nesting.unplaceable.length;

    if (nesting.unplaceable.length > 0) {
      layoutWarnings.push(
        `${group.label}: ${nesting.unplaceable.length} panel(s) cannot fit on a ${dimensions.width.toFixed(1)} × ${dimensions.height.toFixed(1)}cm sheet, even when rotated. Check the panel dimensions or select a larger stock board.`
      );
    }

    lines.push(
      makeLine(
        `${group.label} – ${itemName(group.item)}`,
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

    const glassSheets = Math.ceil(glassArea / 0.96);

    lines.push(
      makeLine(
        "Glass doors (40 × 240cm stock)",
        glassSheets,
        "sheet(s)",
        glass ? itemPrice(glass) : 350,
        "glass",
        "40 × 240 cm"
      )
    );

    const profile = findItem(catalogue, ["aluminium", "glass"]);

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
  } = {}
): CostLine[] {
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
          includeScrews: index === 0,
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

    const cabinet = defaultCabinet(type, activeSpace, wallId);

    updateSpace(activeSpace.id, (space) => ({
      ...space,
      cabinets: [...space.cabinets, cabinet],
    }));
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

  // The package absorbs all other project costs, commercial adjustments,
  // labour, transport and services. This keeps the client total reconciled.
  const customerLines: KBXQuotationLine[] = detailedCustomerLines;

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

            return `${cabinet.name} (${cabinet.type}) – ${width.toFixed(1)}W × ${cabinet.height}H × ${cabinet.depth}D cm, Qty ${cabinet.quantity}${isIsland(cabinet.type) ? " – Island" : ` – ${wall?.name || "Wall"}`}`;
          })
          .join("\n") : "";

        const panelDescription = (calculation.space.fabricationPanels || []).map((panel) => `${panel.component}: ${panel.width}W × ${panel.height}H cm, Qty ${panel.quantity}`).join("\n");
        const spaceNotes = [
          calculation.space.notes,
          calculation.space.projectType === "Kitchen" ? `Wall specifications: ${wallDescription}` : "",
          calculation.space.projectType === "Door" ? `Door specifications: ${calculation.space.door?.quantity || 1} door(s), ${calculation.space.door?.width || 90}W × ${calculation.space.door?.height || 210}H cm; two bonded 18mm boards per leaf; ${calculation.space.door?.hingesPerDoor ?? 2} hinges per door; architrave ${calculation.space.door?.architraveThickness ?? 1.8}mm thick × ${calculation.space.door?.architraveWidth ?? 7}cm face${calculation.space.door?.slidingDoor ? `; ${calculation.space.door?.slidingSets || 0} sliding mechanism set(s)` : ""}` : "",
          calculation.space.projectType === "Wardrobe" ? `Wardrobe boxes: ${(calculation.space.wardrobeBoxes||[]).map((b,i)=>`Box ${i+1} on ${calculation.space.walls.find(w=>w.id===b.wallId)?.name||"Wall"}: ${b.width}W × ${b.height}H × ${b.depth}D cm; ${b.doors} wooden doors, ${b.glassDoors} glass doors, ${b.drawers} drawers, ${b.shelves} shelves, ${b.hangerRails} hanger rails${b.topCompartment?", 50cm luggage compartment":""}${b.loft?", separate 50cm loft":""}`).join("; ")}` : "",
          calculation.space.projectType === "TV Unit" ? `TV components: ${(calculation.space.tvComponents||[]).map(c=>`${c.name} (${c.kind}) on ${calculation.space.walls.find(w=>w.id===c.wallId)?.name||"Wall"}: ${c.width}W × ${c.height}H × ${c.depth}D cm`).join("; ")}` : "",
          calculation.space.projectType === "Bed" ? `Bed: ${calculation.space.bed.width}W × ${calculation.space.bed.length}L cm; frame height ${calculation.space.bed.frameHeight}cm; headboard ${calculation.space.bed.headboardHeight}cm; slats ${calculation.space.bed.slatWidth}cm wide at ${calculation.space.bed.slatSpacing}cm gaps; centre rail ${calculation.space.bed.centreRail?"included":"not included"}` : "",

          cabinetDescription ? `Cabinet specifications:\n${cabinetDescription}` : "",
          panelDescription ? `Component panel schedule:\n${panelDescription}` : "",
        ]
          .filter(Boolean)
          .join("\n\n");

        const spaceCustomerLines = buildCustomerLines(
          calculation.lines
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

    const assigned = activeSpace.cabinets.filter(
      (cabinet) =>
        !isIsland(cabinet.type) &&
        cabinet.wallId === wall.id &&
        !cabinet.isRemaining
    );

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
          ).map(([label, key]) => (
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
                  <h2 className="text-lg font-bold">{activeSpace.name} – door specification</h2>
                  <p className="mt-2 text-sm text-neutral-600">Each door leaf is calculated as two full 18mm boards bonded together. Hinges default to two per door and can be adjusted. Architrave dimensions and price are editable.</p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <label><span className={labelClass}>Door leaf width (cm)</span><input className={inputClass} type="number" min="1" value={activeSpace.door?.width ?? 90} onChange={(e) => updateSpace(activeSpace.id, (space) => ({ ...space, door: { ...space.door, width: num(e.target.value) } }))} /></label>
                    <label><span className={labelClass}>Door leaf height (cm)</span><input className={inputClass} type="number" min="1" value={activeSpace.door?.height ?? 210} onChange={(e) => updateSpace(activeSpace.id, (space) => ({ ...space, door: { ...space.door, height: num(e.target.value) } }))} /></label>
                    <label><span className={labelClass}>Number of doors</span><input className={inputClass} type="number" min="1" step="1" value={activeSpace.door?.quantity ?? 1} onChange={(e) => updateSpace(activeSpace.id, (space) => ({ ...space, door: { ...space.door, quantity: Math.max(1, Math.floor(num(e.target.value))) } }))} /></label>
                    <label><span className={labelClass}>Hinges per door</span><input className={inputClass} type="number" min="0" step="1" value={activeSpace.door?.hingesPerDoor ?? 2} onChange={(e) => updateSpace(activeSpace.id, (space) => ({ ...space, door: { ...space.door, hingesPerDoor: Math.max(0, Math.floor(num(e.target.value))) } }))} /></label>
                    <label><span className={labelClass}>Architrave face width (cm)</span><input className={inputClass} type="number" min="0" step="0.1" value={activeSpace.door?.architraveWidth ?? 7} onChange={(e) => updateSpace(activeSpace.id, (space) => ({ ...space, door: { ...space.door, architraveWidth: num(e.target.value) } }))} /></label>
                    <label><span className={labelClass}>Architrave thickness (mm)</span><input className={inputClass} type="number" min="0" step="0.1" value={activeSpace.door?.architraveThickness ?? 1.8} onChange={(e) => updateSpace(activeSpace.id, (space) => ({ ...space, door: { ...space.door, architraveThickness: num(e.target.value) } }))} /></label>
                    <label><span className={labelClass}>Architrave price per metre (GH₵)</span><input className={inputClass} type="number" min="0" step="0.01" value={activeSpace.door?.architraveUnitPrice ?? 0} onChange={(e) => updateSpace(activeSpace.id, (space) => ({ ...space, door: { ...space.door, architraveUnitPrice: num(e.target.value) } }))} /></label>
                    <label className="flex items-center gap-2 pt-6"><input type="checkbox" checked={!!activeSpace.door?.slidingDoor} onChange={(e) => updateSpace(activeSpace.id, (space) => ({ ...space, door: { ...space.door, slidingDoor: e.target.checked, slidingSets: e.target.checked ? Math.max(1, space.door?.slidingSets || 1) : 0 } }))} /><span className="text-sm font-medium">Sliding door mechanism</span></label>
                    {activeSpace.door?.slidingDoor && <label><span className={labelClass}>Sliding mechanism sets</span><input className={inputClass} type="number" min="1" step="1" value={activeSpace.door?.slidingSets ?? 1} onChange={(e) => updateSpace(activeSpace.id, (space) => ({ ...space, door: { ...space.door, slidingSets: Math.max(1, Math.floor(num(e.target.value))) } }))} /></label>}
                  </div>
                  <div className="mt-4 rounded-lg bg-neutral-50 p-3 text-sm text-neutral-700">Automatic leaf schedule: {Math.max(0, Math.floor(activeSpace.door?.quantity || 0)) * 2} panels at {activeSpace.door?.width ?? 90}W × {activeSpace.door?.height ?? 210}H cm, using 18mm boards bonded in pairs.</div>
                </div>
                <div className="rounded-xl border bg-white p-5"><h3 className="font-bold">Door production notes</h3><p className="mt-2 text-sm text-neutral-600">Select the 18mm door board under Default materials. Hinges are GH₵50 per pack of two physical hinges. Sliding mechanisms are GH₵1,500 per set. Locks, handles and other hardware can be added under Additional materials.</p></div>
              </div>
            ) : activeSpace.projectType === "Wardrobe" ? (
              <div className="space-y-5">
                <div className="rounded-xl border bg-white p-5"><div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Site wall dimensions</h3><button onClick={addWall} className="rounded-lg border px-3 py-2 text-xs font-semibold">+ Add wall</button></div>{activeSpace.walls.map(w=><div key={w.id} className="mt-3 grid gap-2 sm:grid-cols-4"><label><span className={labelClass}>Wall name</span><input className={inputClass} value={w.name} onChange={e=>updateSpace(activeSpace.id,space=>({...space,walls:space.walls.map(x=>x.id===w.id?{...x,name:e.target.value}:x)}))}/></label><label><span className={labelClass}>Length (cm)</span><input className={inputClass} type="number" value={w.length} onChange={e=>updateSpace(activeSpace.id,space=>({...space,walls:space.walls.map(x=>x.id===w.id?{...x,length:num(e.target.value)}:x)}))}/></label><label><span className={labelClass}>Height (cm)</span><input className={inputClass} type="number" value={w.height} onChange={e=>updateSpace(activeSpace.id,space=>({...space,walls:space.walls.map(x=>x.id===w.id?{...x,height:num(e.target.value)}:x)}))}/></label><div className="flex items-end"><button onClick={()=>removeWall(w.id)} className="mb-1 text-xs text-red-700">Remove wall</button></div></div>)}</div>
                <div className="rounded-xl border bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">{activeSpace.name} – wardrobe wall and box planner</h2><p className="mt-1 text-sm text-neutral-600">Add individual wardrobe boxes to a selected wall. Default box dimensions are 60W × 240H × 60D cm. Depth includes the door; internal depth is reduced for the back and front construction. Top luggage compartment is 50cm high.</p></div><button onClick={() => updateSpace(activeSpace.id, space => ({...space, wardrobeBoxes:[...(space.wardrobeBoxes||[]), {id:uid(),wallId:space.walls[0]?.id||"",width:60,height:240,depth:60,doors:2,glassDoors:0,drawers:0,shelves:0,hangerRails:0,topCompartment:false,loft:false,hingesPerDoor:2,drawerRail:"undermount",materialId:space.carcassMaterialId,doorMaterialId:space.doorMaterialId,backMaterialId:space.backMaterialId}]}))} className="rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold text-white">+ Add wardrobe box</button></div>
                </div>
                {(activeSpace.wardrobeBoxes||[]).map((box,index)=><div key={box.id} className="rounded-xl border bg-white p-4"><div className="mb-3 flex items-center justify-between"><strong>Wardrobe box {index+1}</strong><button onClick={()=>updateSpace(activeSpace.id,space=>({...space,wardrobeBoxes:space.wardrobeBoxes.filter(b=>b.id!==box.id)}))} className="text-xs font-semibold text-red-700">Remove box</button></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label><span className={labelClass}>Wall</span><select className={inputClass} value={box.wallId} onChange={e=>updateSpace(activeSpace.id,space=>({...space,wardrobeBoxes:space.wardrobeBoxes.map(b=>b.id===box.id?{...b,wallId:e.target.value}:b)}))}>{activeSpace.walls.map(w=><option key={w.id} value={w.id}>{w.name} – {w.length}cm</option>)}</select></label>
                  {([["Width (cm)","width"],["Height (cm)","height"],["Depth incl. doors (cm)","depth"],["Wooden doors","doors"],["Glass doors","glassDoors"],["Drawers","drawers"],["Internal shelves","shelves"],["Hanger rails per box","hangerRails"],["Hinges per door","hingesPerDoor"]] as const).map(([label,key])=><label key={key}><span className={labelClass}>{label}</span><input className={inputClass} type="number" min="0" step="1" value={box[key]} onChange={e=>updateSpace(activeSpace.id,space=>({...space,wardrobeBoxes:space.wardrobeBoxes.map(b=>b.id===box.id?{...b,[key]:Math.max(0,num(e.target.value))}:b)}))}/></label>)}
                  <label><span className={labelClass}>Drawer rail type</span><select className={inputClass} value={box.drawerRail} onChange={e=>updateSpace(activeSpace.id,space=>({...space,wardrobeBoxes:space.wardrobeBoxes.map(b=>b.id===box.id?{...b,drawerRail:e.target.value as DrawerRail}:b)}))}><option value="undermount">Undermount</option><option value="standard">Standard</option><option value="push">Push-to-open</option></select></label>
                  <label><span className={labelClass}>Carcass board</span><select className={inputClass} value={box.materialId||activeSpace.carcassMaterialId} onChange={e=>updateSpace(activeSpace.id,space=>({...space,wardrobeBoxes:space.wardrobeBoxes.map(b=>b.id===box.id?{...b,materialId:e.target.value}:b)}))}><option value="">Select board</option>{boardItems.filter(i=>/18mm/i.test(`${itemName(i)} ${i.thickness||""}`)).map(i=><option key={i.id} value={i.id}>{itemName(i)} – {money(itemPrice(i))}</option>)}</select></label>
                  <label><span className={labelClass}>Door board</span><select className={inputClass} value={box.doorMaterialId||activeSpace.doorMaterialId} onChange={e=>updateSpace(activeSpace.id,space=>({...space,wardrobeBoxes:space.wardrobeBoxes.map(b=>b.id===box.id?{...b,doorMaterialId:e.target.value}:b)}))}><option value="">Use default door board</option>{boardItems.filter(i=>/18mm/i.test(`${itemName(i)} ${i.thickness||""}`)).map(i=><option key={i.id} value={i.id}>{itemName(i)} – {money(itemPrice(i))}</option>)}</select></label>
                  <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" checked={box.topCompartment} onChange={e=>updateSpace(activeSpace.id,space=>({...space,wardrobeBoxes:space.wardrobeBoxes.map(b=>b.id===box.id?{...b,topCompartment:e.target.checked}:b)}))}/>50cm top luggage compartment</label>
                  <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" checked={box.loft} onChange={e=>updateSpace(activeSpace.id,space=>({...space,wardrobeBoxes:space.wardrobeBoxes.map(b=>b.id===box.id?{...b,loft:e.target.checked}:b)}))}/>Separate 50cm loft cabinet above</label>
                </div><p className="mt-3 rounded-lg bg-neutral-50 p-3 text-xs text-neutral-600">Internal hanger width: {Math.max(0,box.width-3.6).toFixed(1)}cm. Estimated hanger rail: {((Math.max(0,box.width-3.6)/100)*box.hangerRails).toFixed(2)}m. Tall doors use a 4-hinge planning allowance; confirm against door weight and hinge maker&apos;s chart.</p></div>)}
                {!(activeSpace.wardrobeBoxes||[]).length&&<p className="rounded-xl border border-dashed p-5 text-sm text-neutral-500">No wardrobe boxes yet. Add a box to begin the wall layout.</p>}
                <div className="rounded-xl border bg-white p-4"><h3 className="font-semibold">Wall capacity</h3>{activeSpace.walls.map(w=>{const run=(activeSpace.wardrobeBoxes||[]).filter(b=>b.wallId===w.id).reduce((n,b)=>n+b.width,0);return <p key={w.id} className="mt-2 text-sm">{w.name}: {run.toFixed(1)}cm used of {w.length}cm ({Math.max(0,w.length-run).toFixed(1)}cm remaining)</p>})}<p className="mt-2 text-xs text-neutral-500">Hanger rails are aggregated across boxes and rounded up to 3m stock lengths. Hanger rail: GH₵120/3m; hanger corners: GH₵6 each.</p></div>
              </div>
            ) : activeSpace.projectType === "TV Unit" ? (
              <div className="space-y-5"><div className="rounded-xl border bg-white p-5"><div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Site wall dimensions</h3><button onClick={addWall} className="rounded-lg border px-3 py-2 text-xs font-semibold">+ Add wall</button></div>{activeSpace.walls.map(w=><div key={w.id} className="mt-3 grid gap-2 sm:grid-cols-4"><label><span className={labelClass}>Wall name</span><input className={inputClass} value={w.name} onChange={e=>updateSpace(activeSpace.id,space=>({...space,walls:space.walls.map(x=>x.id===w.id?{...x,name:e.target.value}:x)}))}/></label><label><span className={labelClass}>Length (cm)</span><input className={inputClass} type="number" value={w.length} onChange={e=>updateSpace(activeSpace.id,space=>({...space,walls:space.walls.map(x=>x.id===w.id?{...x,length:num(e.target.value)}:x)}))}/></label><label><span className={labelClass}>Height (cm)</span><input className={inputClass} type="number" value={w.height} onChange={e=>updateSpace(activeSpace.id,space=>({...space,walls:space.walls.map(x=>x.id===w.id?{...x,height:num(e.target.value)}:x)}))}/></label><div className="flex items-end"><button onClick={()=>removeWall(w.id)} className="mb-1 text-xs text-red-700">Remove wall</button></div></div>)}</div><div className="rounded-xl border bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">{activeSpace.name} – TV media wall planner</h2><p className="mt-1 text-sm text-neutral-600">Build the media wall from tall units, TV consoles, backdrops, fluted panels and floating shelves. Enter real equipment dimensions and keep ventilation, cable access and service clearances in the notes.</p></div><button onClick={()=>updateSpace(activeSpace.id,space=>({...space,tvComponents:[...(space.tvComponents||[]),{id:uid(),wallId:space.walls[0]?.id||"",name:"TV console",kind:"TV console",width:180,height:45,depth:45,quantity:1,divisions:3,panelWidth:16,panelLength:305,panelUnitPrice:95,hingesPerDoor:2,drawers:2,doors:0,glassDoors:0,shelves:1,doubleThickness:false,materialId:space.carcassMaterialId,doorMaterialId:space.doorMaterialId,backMaterialId:space.backMaterialId}]}))} className="rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold text-white">+ Add TV component</button></div></div>
                {(activeSpace.tvComponents||[]).map((c,index)=><div key={c.id} className="rounded-xl border bg-white p-4"><div className="mb-3 flex justify-between"><strong>Component {index+1}</strong><button onClick={()=>updateSpace(activeSpace.id,space=>({...space,tvComponents:space.tvComponents.filter(x=>x.id!==c.id)}))} className="text-xs text-red-700">Remove</button></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label><span className={labelClass}>Component name</span><input className={inputClass} value={c.name} onChange={e=>updateSpace(activeSpace.id,space=>({...space,tvComponents:space.tvComponents.map(x=>x.id===c.id?{...x,name:e.target.value}:x)}))}/></label><label><span className={labelClass}>Type</span><select className={inputClass} value={c.kind} onChange={e=>updateSpace(activeSpace.id,space=>({...space,tvComponents:space.tvComponents.map(x=>x.id===c.id?{...x,kind:e.target.value as TvComponent["kind"]}:x)}))}>{["Tall unit","TV console","Backdrop","Fluted panel","Floating shelf","Stone worktop"].map(v=><option key={v}>{v}</option>)}</select></label><label><span className={labelClass}>Wall</span><select className={inputClass} value={c.wallId} onChange={e=>updateSpace(activeSpace.id,space=>({...space,tvComponents:space.tvComponents.map(x=>x.id===c.id?{...x,wallId:e.target.value}:x)}))}>{activeSpace.walls.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label>{([["Width (cm)","width"],["Height (cm)","height"],["Depth (cm)","depth"],["Quantity","quantity"],["Fluted panel width (cm)","panelWidth"],["Fluted panel length (cm)","panelLength"],["Fluted panel unit price (GH₵)","panelUnitPrice"],["Hinges per door","hingesPerDoor"],["Internal divisions","divisions"],["Drawers","drawers"],["Wooden doors","doors"],["Glass doors","glassDoors"],["Shelves","shelves"]] as const).map(([label,key])=><label key={key}><span className={labelClass}>{label}</span><input className={inputClass} type="number" min="0" value={c[key]} onChange={e=>updateSpace(activeSpace.id,space=>({...space,tvComponents:space.tvComponents.map(x=>x.id===c.id?{...x,[key]:Math.max(0,num(e.target.value))}:x)}))}/></label>)}<label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" checked={c.doubleThickness} onChange={e=>updateSpace(activeSpace.id,space=>({...space,tvComponents:space.tvComponents.map(x=>x.id===c.id?{...x,doubleThickness:e.target.checked}:x)}))}/>Double 18mm floating shelf</label><label><span className={labelClass}>Material</span><select className={inputClass} value={c.materialId||activeSpace.carcassMaterialId} onChange={e=>updateSpace(activeSpace.id,space=>({...space,tvComponents:space.tvComponents.map(x=>x.id===c.id?{...x,materialId:e.target.value}:x)}))}><option value="">Select board</option>{boardItems.map(i=><option key={i.id} value={i.id}>{itemName(i)} – {money(itemPrice(i))}</option>)}</select></label></div></div>)}
                <div className="rounded-xl border bg-white p-4"><h3 className="font-semibold">Media equipment, ventilation and installation notes</h3><textarea className={`${inputClass} mt-3`} rows={4} value={activeSpace.notes} onChange={e=>updateSpace(activeSpace.id,space=>({...space,notes:e.target.value}))} placeholder="TV width/height, soundbar, decoder, console, router, ventilation openings, cable routes, access panels, wall construction and fixing requirements…"/><p className="mt-2 text-xs text-neutral-500">Fluted panel planning default: 16 × 305cm WPC at GH₵95 each. This is a provisional editable estimate; confirm exact supplier dimensions and price before issuing a quotation. PVC 15 × 240cm catalogue panels remain separate.</p></div>
              </div>
            ) : activeSpace.projectType === "Bed" ? (
              <div className="space-y-5"><div className="rounded-xl border bg-white p-5"><h2 className="text-lg font-bold">{activeSpace.name} – bed frame estimator</h2><p className="mt-1 text-sm text-neutral-600">Set the mattress/frame dimensions, bed height, double-thickness headboard and slat spacing. Slat count is calculated from bed length; use the mattress maker&apos;s spacing requirement where available.</p><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{([["Bed width (cm)","width"],["Bed length (cm)","length"],["Frame height (cm)","frameHeight"],["Headboard height (cm)","headboardHeight"],["Slat width (cm)","slatWidth"],["Clear slat spacing (cm)","slatSpacing"],["Centre support legs","supportLegs"],["Bedside drawer count","bedsideDrawers"],["Bedside width (cm)","bedsideWidth"],["Bedside height (cm)","bedsideHeight"],["Bedside depth (cm)","bedsideDepth"]] as const).map(([label,key])=><label key={key}><span className={labelClass}>{label}</span><input className={inputClass} type="number" min="0" value={activeSpace.bed[key]} onChange={e=>updateSpace(activeSpace.id,space=>({...space,bed:{...space.bed,[key]:Math.max(0,num(e.target.value))}}))}/></label>)}</div><label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={activeSpace.bed.centreRail} onChange={e=>updateSpace(activeSpace.id,space=>({...space,bed:{...space.bed,centreRail:e.target.checked}}))}/>Include longitudinal centre support rail</label><div className="mt-4 rounded-lg bg-neutral-50 p-3 text-sm">Calculated support slats: <strong>{Math.max(0,Math.floor((activeSpace.bed.length+activeSpace.bed.slatSpacing)/Math.max(.1,activeSpace.bed.slatWidth+activeSpace.bed.slatSpacing)))*(activeSpace.bed.centreRail?2:1)}</strong> at {activeSpace.bed.slatWidth}cm wide with {activeSpace.bed.slatSpacing}cm clear gaps. Headboard: {activeSpace.bed.width}W × {activeSpace.bed.headboardHeight}H cm, two bonded 18mm panels.</div></div>
                <div className="rounded-xl border bg-white p-5"><h3 className="font-semibold">Wall cladding</h3><label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={activeSpace.bed.wallCladding} onChange={e=>updateSpace(activeSpace.id,space=>({...space,bed:{...space.bed,wallCladding:e.target.checked}}))}/>Include wall cladding behind bed</label>{activeSpace.bed.wallCladding&&<div className="mt-3 grid gap-3 sm:grid-cols-3"><label><span className={labelClass}>Cladding width (cm)</span><input className={inputClass} type="number" value={activeSpace.bed.wallCladdingWidth} onChange={e=>updateSpace(activeSpace.id,space=>({...space,bed:{...space.bed,wallCladdingWidth:num(e.target.value)}}))}/></label><label><span className={labelClass}>Cladding height (cm)</span><input className={inputClass} type="number" value={activeSpace.bed.wallCladdingHeight} onChange={e=>updateSpace(activeSpace.id,space=>({...space,bed:{...space.bed,wallCladdingHeight:num(e.target.value)}}))}/></label><label><span className={labelClass}>Cladding material</span><select className={inputClass} value={activeSpace.bed.wallCladdingMaterial} onChange={e=>updateSpace(activeSpace.id,space=>({...space,bed:{...space.bed,wallCladdingMaterial:e.target.value as "wood"|"pvc"}}))}><option value="wood">Wood board</option><option value="pvc">PVC 15 × 240cm panels</option></select></label></div>}<p className="mt-3 text-xs text-neutral-500">No timber price is assumed for slats or centre rails. Select a suitable material or add the correct timber cost under Additional materials. Slat gap should follow the mattress manufacturer&apos;s specification; the default 6cm is conservative.</p></div>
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
                      <label><span className={labelClass}>Board / material</span><select className={inputClass} value={panel.materialId} onChange={(event) => updateFabricationPanel(panel.id, { materialId: event.target.value })}><option value="">Select catalogue material</option>{catalogue.filter((item) => item.is_active !== false && /18|4mm/i.test(`${itemName(item)} ${item.thickness || ""}`)).map((item) => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}</select></label>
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
          per sheet. Aluminium glass profile is calculated using the
          complete cabinet frame perimeter for each glass cabinet.
        </p>
      </div>
    </main>
  );
}
