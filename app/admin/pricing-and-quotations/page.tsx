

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
type CabinetType =
  | "BC" | "DC" | "WC" | "TC" | "Loft"
  | "IslandBC" | "IslandDC" | "IslandWC" | "IslandTC" | "IslandLoft";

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
  drawerRail: "standard" | "push";
  aluminiumCorners: number;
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
const baseType = (type: CabinetType) =>
  type.replace("Island", "") as "BC" | "DC" | "WC" | "TC" | "Loft";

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
  return {
    id: uid(),
    name: `${type} Cabinet`,
    type,
    wallId: wallId || space?.walls[0]?.id || "",
    width: 60,
    height: base === "BC" || base === "DC" ? 85 : 72,
    depth: base === "BC" || base === "DC" ? 60 : 35,
    quantity: 1,
    doors: base === "DC" ? 0 : 2,
    glassDoors: 0,
    drawers: base === "DC" ? 3 : 0,
    shelves: 1,
    materialId: space?.carcassMaterialId || "",
    doorMaterialId: space?.doorMaterialId || "",
    backMaterialId: space?.backMaterialId || "",
    drawerRail: "standard",
    aluminiumCorners: 4,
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

const parseBoardDimensions = (raw?: string) => {
  if (!raw) return { width: 244, height: 122 };
  const value = raw.toLowerCase().replace(/×/g, "x");
  const match = value.match(/([\d.]+)\s*(ft|feet)?\s*x\s*([\d.]+)\s*(ft|feet)?/);

  if (match) {
    const first = Number(match[1]);
    const second = Number(match[3]);
    const feet = Boolean(match[2] || match[4] || (first <= 10 && second <= 10));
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
 * First-fit decreasing guillotine nesting.
 * Panels are centimetres. Offcuts are reused within each material group.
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
        ].find((option) =>
          option.w <= free.w + 0.001 && option.h <= free.h + 0.001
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
    ].find((option) =>
      option.w <= sheetWidth && option.h <= sheetHeight
    );

    if (!orientation) continue;

    const nextSheet = {
      free: [] as Array<{ x: number; y: number; w: number; h: number }>,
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
    includeScrews: boolean;
  }
): SpaceCalculation {
  const lines: CostLine[] = [];
  const cabinets = space.cabinets.filter(
    (cabinet) =>
      cabinet.width > 0 &&
      cabinet.height > 0 &&
      cabinet.depth > 0 &&
      cabinet.quantity > 0
  );

  const boardGroups = new Map<
    string,
    { item: CatalogueItem; panels: Array<{ w: number; h: number }>; label: string }
  >();

  const addPanel = (
    item: CatalogueItem | undefined,
    width: number,
    height: number,
    label: string,
    quantity: number
  ) => {
    if (!item || width <= 0 || height <= 0) return;
    const key = item.id;
    const group = boardGroups.get(key) || {
      item,
      panels: [],
      label: `${label}${item.colour ? ` – ${item.colour}` : ""}`,
    };

    for (let index = 0; index < quantity; index++) {
      group.panels.push({ w: width, h: height });
    }
    boardGroups.set(key, group);
  };

  let baseRun = 0;
  let drawerRun = 0;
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

  for (const cabinet of cabinets) {
    const quantity = Math.floor(cabinet.quantity);
    const width = cabinet.width;
    const height = cabinet.height;
    const depth = cabinet.depth;
    const type = baseType(cabinet.type);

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

    for (let shelf = 0; shelf < Math.max(0, Math.floor(cabinet.shelves)); shelf++) {
      carcassPanels.push({ w: depth, h: width });
    }

    for (const panel of carcassPanels) {
      addPanel(carcass, panel.w, panel.h, "18mm carcass boards", quantity);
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
        quantity
      );
    }

    for (let drawer = 0; drawer < drawers; drawer++) {
      addPanel(
        fronts,
        width / Math.max(1, drawers),
        22,
        "18mm drawer fronts",
        quantity
      );
    }

    addPanel(back, width, height, "4mm back panels", quantity);

    if (type === "BC" || type === "DC") {
      baseRun += width * quantity;
      drawerRun += width * quantity;
    }
    if (type === "DC") dcDrawerCount += drawers * quantity;
    if (type === "TC") tcRun += width * quantity;
    if (type === "WC" || type === "Loft") upperRun += width * quantity;

    if (type === "BC" || type === "DC") legSets += quantity;

    shelfPins += Math.max(0, Math.floor(cabinet.shelves)) * 4 * quantity;
    cornerCount += Math.max(0, Math.floor(cabinet.aluminiumCorners)) * quantity;

    if (type === "DC" || type === "WC" || type === "TC") {
      pushDoorMechanisms += (woodenDoors + glassDoors) * quantity;
    }

    if (type === "BC" || type === "WC" || type === "Loft") {
      hingePacks += (woodenDoors + glassDoors) * quantity;
    }
    if (type === "TC") {
      hingePacks += 2 * (woodenDoors + glassDoors) * quantity;
    }

    glassDoorCount += glassDoors * quantity;

    if (glassDoors > 0) {
      const glassWidth = width / Math.max(1, woodenDoors + glassDoors);
      glassArea += (glassWidth * height * glassDoors * quantity) / 10000;
      glassProfileMetres +=
        glassDoors * quantity * 2 * ((glassWidth + height) / 100);
    }
  }

  const layoutWarnings: string[] = [];

  for (const wall of space.walls) {
    const wallCabinets = cabinets.filter(
      (cabinet) => !isIsland(cabinet.type) && cabinet.wallId === wall.id
    );
    const floorRun = wallCabinets
      .filter((cabinet) => ["BC", "DC", "TC"].includes(baseType(cabinet.type)))
      .reduce((total, cabinet) => total + cabinet.width * cabinet.quantity, 0);

    const tcWallRun = wallCabinets
      .filter((cabinet) => baseType(cabinet.type) === "TC")
      .reduce((total, cabinet) => total + cabinet.width * cabinet.quantity, 0);

    const upperWallRun = wallCabinets
      .filter((cabinet) => ["WC", "Loft"].includes(baseType(cabinet.type)))
      .reduce((total, cabinet) => total + cabinet.width * cabinet.quantity, 0);

    if (floorRun > wall.length) {
      layoutWarnings.push(
        `${wall.name}: floor cabinets occupy ${floorRun}cm, exceeding the ${wall.length}cm wall length.`
      );
    }

    if (upperWallRun > Math.max(0, wall.length - tcWallRun)) {
      layoutWarnings.push(
        `${wall.name}: upper cabinets exceed the available upper wall run.`
      );
    }
  }

  for (const group of Array.from(boardGroups.values())) {
    const dimensions = parseBoardDimensions(group.item.dimensions);
    const sheets = countSheets(
      group.panels,
      dimensions.width,
      dimensions.height
    );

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

    if (sheets > 0) {
      lines.push(
        makeLine("Board cutting", sheets, "board(s)", 20, "processing"),
        makeLine("Board grooving", sheets, "board(s)", 10, "processing")
      );
    }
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

  if (dcDrawerCount > 0) {
    const rail = findItem(catalogue, ["drawer", "rail"]);
    lines.push(
      makeLine(
        "Undermount drawer rail pairs",
        dcDrawerCount,
        "pair(s)",
        rail ? itemPrice(rail) : 230,
        "hardware"
      )
    );
  }

  const pushRails = cabinets
    .filter((cabinet) => cabinet.drawerRail === "push")
    .reduce(
      (total, cabinet) => total + cabinet.drawers * cabinet.quantity,
      0
    );

  if (pushRails > 0) {
    lines.push(
      makeLine("Push-to-open drawer rail pairs", pushRails, "pair(s)", 60, "hardware")
    );
  }

  if (shelfPins > 0) {
    lines.push(makeLine("Shelf support pins", shelfPins, "piece(s)", 1, "hardware"));
  }

  if (legSets > 0) {
    lines.push(makeLine("Cabinet legs (sets of four)", legSets, "set(s)", 50, "hardware"));
  }

  if (pushDoorMechanisms > 0) {
    lines.push(
      makeLine("Push-to-open door mechanisms", pushDoorMechanisms, "piece(s)", 10, "hardware")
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
    .filter((cabinet) => ["BC", "DC"].includes(baseType(cabinet.type)))
    .reduce((total, cabinet) => total + cabinet.width * cabinet.quantity, 0);

  if (lProfileRun > 0) {
    lines.push(
      makeLine("L profile", Math.ceil(lProfileRun / 300), "3m length(s)", 170, "hardware")
    );
  }

  const dcProfileRun = cabinets
    .filter((cabinet) => baseType(cabinet.type) === "DC")
    .reduce((total, cabinet) => total + cabinet.width * cabinet.quantity, 0);

  if (dcProfileRun > 0) {
    lines.push(
      makeLine("U profile for DC drawer fronts", Math.ceil(dcProfileRun / 300), "3m length(s)", 250, "hardware")
    );
  }

  const skirtingRun = cabinets
    .filter((cabinet) => ["BC", "DC", "TC"].includes(baseType(cabinet.type)))
    .reduce((total, cabinet) => total + cabinet.width * cabinet.quantity, 0);

  if (skirtingRun > 0) {
    lines.push(
      makeLine("Cabinet skirting", Math.ceil(skirtingRun / 300), "3m length(s)", 120, "hardware")
    );
  }

  if (glassDoorCount > 0) {
    const glass = findItem(catalogue, ["glass", "40"]) || findItem(catalogue, ["glass"]);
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
        "glass"
      )
    );
  }

  const ledUnits = Math.ceil(settings.ledLength / 3);
  if (settings.ledStrip && ledUnits > 0) {
    lines.push(makeLine("LED light strip (3m)", ledUnits, "unit(s)", 80, "hardware"));
  }
  if (settings.ledCase && ledUnits > 0) {
    lines.push(makeLine("LED strip case (3m)", ledUnits, "unit(s)", 80, "hardware"));
  }
  if (settings.ledCable && ledUnits > 0) {
    lines.push(makeLine("LED cable (3m)", ledUnits, "unit(s)", 30, "hardware"));
  }

  if (settings.includeScrews) {
    lines.push(makeLine("Project screws allowance", 1, "project", 200, "hardware"));
  }

  if (
    space.projectType === "Kitchen" &&
    space.includeWorktop &&
    settings.includeStone
  ) {
    const stone = findItem(catalogue, ["stone"]) || findItem(catalogue, ["worktop"]);
    const stoneRun = cabinets
      .filter((cabinet) => ["BC", "DC"].includes(baseType(cabinet.type)))
      .reduce((total, cabinet) => total + cabinet.width * cabinet.quantity, 0);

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
    const item = catalogue.find((catalogueItem) => catalogueItem.id === id);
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
    .reduce((total, line) => total + line.quantity * line.unitPrice, 0);

  const accessoryTotal = lines
    .filter((line) => line.group === "accessory")
    .reduce((total, line) => total + line.quantity * line.unitPrice, 0);

  return { space, lines, mainProjectCost, accessoryTotal, layoutWarnings };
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
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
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
    if (!activeSpaceId && spaces[0]) setActiveSpaceId(spaces[0].id);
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
          throw new Error(result.error || "Unable to load material catalogue.");
        }

        const rows = Array.isArray(result)
          ? result
          : result.materials || result.data || result.items || [];

        if (mounted) {
          setCatalogue(
            rows.filter((item: CatalogueItem) => item.is_active !== false)
          );
        }
      } catch (error) {
        if (mounted) {
          setCatalogueError(
            error instanceof Error ? error.message : "Unable to load material catalogue."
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
    [spaces, catalogue, includeStone, ledStrip, ledCase, ledCable, ledLength]
  );

  const mainTotal = calculations.reduce((total, item) => total + item.mainProjectCost, 0);
  const accessoryTotal = calculations.reduce((total, item) => total + item.accessoryTotal, 0);
  const contractBase = mainTotal + accessoryTotal;
  const markup = contractBase * Math.max(0, markupPercent) / 100;
  const discount =
    (contractBase + markup) * Math.min(100, Math.max(0, discountPercent)) / 100;
  const labourTotal = Math.max(0, labour);
  const transportTotal = Math.max(0, transport);
  const serviceTotal = Math.max(0, otherService);
  const grandTotal = Math.max(
    0,
    contractBase + markup - discount + labourTotal + transportTotal + serviceTotal
  );

  const updateSpace = useCallback(
    (id: string, update: (space: Space) => Space) => {
      setSpaces((current) =>
        current.map((space) => (space.id === id ? update(space) : space))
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
        cabinet.id === cabinetId ? { ...cabinet, ...updates } : cabinet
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
    if (activeSpaceId === id) setActiveSpaceId(next[0].id);
  };

  const addCabinet = (type: CabinetType, wallId?: string) => {
    if (!activeSpace) return;
    const cabinet = defaultCabinet(type, activeSpace, wallId);
    updateSpace(activeSpace.id, (space) => ({
      ...space,
      cabinets: [...space.cabinets, cabinet],
    }));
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
          ? { ...cabinet, wallId: space.walls.find((wall) => wall.id !== wallId)!.id }
          : cabinet
      ),
    }));
  };

  const updateAccessory = (spaceId: string, id: string, quantity: number) => {
    updateSpace(spaceId, (space) => {
      const accessories = { ...space.accessories };
      if (quantity <= 0) delete accessories[id];
      else accessories[id] = quantity;
      return { ...space, accessories };
    });
  };

  const boardItems = catalogue.filter((item) =>
    `${itemName(item)} ${item.thickness || ""}`.toLowerCase().includes("18")
  );
  const backItems = catalogue.filter((item) =>
    `${itemName(item)} ${item.thickness || ""}`.toLowerCase().includes("4mm")
  );

  const accessoryItems = catalogue.filter((item) => {
    const category = (item.category || "").toLowerCase();
    const name = itemName(item).toLowerCase();
    return (
      category.includes("access") ||
      category.includes("hardware") ||
      ["rack", "bin", "basket", "tray", "lazy susan", "sink", "pull", "pvc panel"]
        .some((term) => name.includes(term))
    );
  });

  const customerLines: KBXQuotationLine[] = calculations.flatMap((calculation) =>
    calculation.lines.map((item) => ({
      ...item,
      description: `${calculation.space.name}: ${item.description}`,
    }))
  );

  const quotationData = (): KBXQuotationData => {
    const quotationSpaces: KBXQuotationSpace[] = calculations.map((calculation) => {
      const wallDescription = calculation.space.walls
        .map(
          (wall) =>
            `${wall.name}: ${wall.length}cm length × ${wall.height}cm height`
        )
        .join("; ");

      const cabinetDescription = calculation.space.cabinets
        .map((cabinet) => {
          const wall = calculation.space.walls.find((item) => item.id === cabinet.wallId);
          return `${cabinet.name} (${cabinet.type}) – ${cabinet.width}W × ${cabinet.height}H × ${cabinet.depth}D cm, Qty ${cabinet.quantity}${isIsland(cabinet.type) ? " – Island" : ` – ${wall?.name || "Wall"}`}`;
        })
        .join("\n");

      const spaceNotes = [
        calculation.space.notes,
        `Wall specifications: ${wallDescription}`,
        `Cabinet specifications:\n${cabinetDescription}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      return {
        id: calculation.space.id,
        name: calculation.space.name,
        projectType: calculation.space.projectType,
        lines: calculation.lines,
        mainProjectCost: calculation.mainProjectCost,
        markup: 0,
        discount: 0,
        accessoryTotal: calculation.accessoryTotal,
        labourTotal: 0,
        transportTotal: 0,
        serviceTotal: 0,
        subtotal: calculation.mainProjectCost + calculation.accessoryTotal,
        grandTotal: calculation.mainProjectCost + calculation.accessoryTotal,
        notes: spaceNotes,
      };
    });

    return {
      quotationNumber,
      issueDate,
      clientName,
      clientPhone,
      clientEmail,
      projectName,
      projectType: spaces.map((space) => space.projectType).join(", "),
      projectLocation,
      preparedBy,
      lines: customerLines,
      spaces: quotationSpaces,
      mainProjectCost: mainTotal,
      markup,
      discount,
      accessoryTotal,
      grandTotal,
      labourTotal,
      transportTotal,
      notes: [notes, `Other services: ${money(serviceTotal)}`].filter(Boolean).join("\n"),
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
      if (type === "customer") await generateCustomerQuotationPdf(data);
      else await generateInternalCostingPdf(data);

      setMessage(
        type === "customer"
          ? "Customer quotation PDF generated."
          : "Internal costing PDF generated."
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to generate PDF."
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
  ] as const;

  const tabIndex = tabs.findIndex(([key]) => key === tab);
  const goNext = () => setTab(tabs[Math.min(tabs.length - 1, tabIndex + 1)][0]);
  const goBack = () => setTab(tabs[Math.max(0, tabIndex - 1)][0]);

  const wallUsage = (wall: Wall) => {
    if (!activeSpace) return { floor: 0, upper: 0, upperAvailable: wall.length, remaining: wall.length };

    const assigned = activeSpace.cabinets.filter(
      (cabinet) => !isIsland(cabinet.type) && cabinet.wallId === wall.id
    );
    const floor = assigned
      .filter((cabinet) => ["BC", "DC", "TC"].includes(baseType(cabinet.type)))
      .reduce((total, cabinet) => total + cabinet.width * cabinet.quantity, 0);
    const tc = assigned
      .filter((cabinet) => baseType(cabinet.type) === "TC")
      .reduce((total, cabinet) => total + cabinet.width * cabinet.quantity, 0);
    const upper = assigned
      .filter((cabinet) => ["WC", "Loft"].includes(baseType(cabinet.type)))
      .reduce((total, cabinet) => total + cabinet.width * cabinet.quantity, 0);

    return {
      floor,
      upper,
      upperAvailable: Math.max(0, wall.length - tc),
      remaining: Math.max(0, wall.length - floor),
    };
  };

  return (
    <main className="min-h-screen bg-neutral-100 px-4 py-6 text-neutral-900 md:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col justify-between gap-4 border-b border-neutral-300 pb-5 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-red-800">
              KBX Spatial Atelier
            </p>
            <h1 className="mt-2 text-2xl font-bold md:text-3xl">Pricing & Quotations</h1>
            <p className="mt-1 text-sm text-neutral-500">
              Cabinetry estimation, internal costing and client quotations.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={addSpace} className="rounded-lg bg-red-800 px-4 py-2.5 text-sm font-semibold text-white">
              + Add space
            </button>
            <button onClick={() => generatePdf("internal")} disabled={busy} className="rounded-lg border bg-white px-4 py-2.5 text-sm font-semibold">
              Internal costing PDF
            </button>
            <button onClick={() => generatePdf("customer")} disabled={busy} className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white">
              Customer quotation PDF
            </button>
          </div>
        </header>

        {message && <div className="rounded-lg border bg-white px-4 py-3 text-sm">{message}</div>}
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
            <div key={label} className={`rounded-xl border p-4 ${index === 3 ? "bg-neutral-900 text-white" : "bg-white"}`}>
              <p className={`text-xs font-semibold uppercase ${index === 3 ? "text-neutral-300" : "text-neutral-500"}`}>{label}</p>
              <p className="mt-2 text-xl font-bold">{value}</p>
            </div>
          ))}
        </section>

        <section className="rounded-xl border bg-white p-4">
          <h2 className="mb-3 text-sm font-bold uppercase">Contract spaces</h2>
          <div className="flex flex-wrap gap-2">
            {spaces.map((space) => (
              <div key={space.id} className={`flex overflow-hidden rounded-lg border ${activeSpace?.id === space.id ? "border-red-800 bg-red-50" : ""}`}>
                <button onClick={() => setActiveSpaceId(space.id)} className="px-3 py-2 text-sm font-semibold">{space.name}</button>
                <button onClick={() => removeSpace(space.id)} className="border-l px-2 text-neutral-500" aria-label={`Remove ${space.name}`}>×</button>
              </div>
            ))}
          </div>
        </section>

        <nav className="flex gap-1 overflow-x-auto rounded-xl border bg-white p-1">
          {tabs.map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)} className={`shrink-0 rounded-lg px-4 py-3 text-sm font-semibold ${tab === key ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-100"}`}>
              {label}
            </button>
          ))}
        </nav>

        {tab === "project" && (
          <section className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">Client information</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  ["Client name *", clientName, setClientName],
                  ["Phone number", clientPhone, setClientPhone],
                  ["Email address", clientEmail, setClientEmail],
                  ["Project name", projectName, setProjectName],
                  ["Project location", projectLocation, setProjectLocation],
                  ["Prepared by", preparedBy, setPreparedBy],
                ].map(([label, value, setter]) => (
                  <label key={label as string}>
                    <span className={labelClass}>{label as string}</span>
                    <input className={inputClass} value={value as string} onChange={(event) => (setter as (value: string) => void)(event.target.value)} />
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-xl border bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">Quotation information</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label><span className={labelClass}>Quotation number</span><input className={inputClass} value={quotationNumber} onChange={(event) => setQuotationNumber(event.target.value)} /></label>
                <label><span className={labelClass}>Issue date</span><input className={inputClass} type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} /></label>
                <label><span className={labelClass}>Expected commencement</span><input className={inputClass} value={commencement} onChange={(event) => setCommencement(event.target.value)} /></label>
                <label><span className={labelClass}>Estimated duration</span><input className={inputClass} value={duration} onChange={(event) => setDuration(event.target.value)} /></label>
              </div>
              <label className="mt-4 block">
                <span className={labelClass}>Quotation notes</span>
                <textarea className={inputClass} rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} />
              </label>
            </div>

            {activeSpace && (
              <div className="rounded-xl border bg-white p-5 lg:col-span-2">
                <h2 className="mb-4 text-lg font-bold">Current space configuration</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label>
                    <span className={labelClass}>Space name</span>
                    <input className={inputClass} value={activeSpace.name} onChange={(event) => updateSpace(activeSpace.id, (space) => ({ ...space, name: event.target.value }))} />
                  </label>
                  <label>
                    <span className={labelClass}>Project type</span>
                    <select className={inputClass} value={activeSpace.projectType} onChange={(event) => updateSpace(activeSpace.id, (space) => ({ ...space, projectType: event.target.value as ProjectType }))}>
                      {(["Kitchen", "Wardrobe", "TV Unit", "Bed", "Full Interior"] as ProjectType[]).map((type) => <option key={type}>{type}</option>)}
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
                  <h2 className="text-lg font-bold">{activeSpace.name} – cabinet layout</h2>
                  <p className="text-sm text-neutral-500">
                    All dimensions are in centimetres. Island cabinets are independent of wall lengths.
                  </p>
                </div>
                <button onClick={addWall} className="rounded-lg bg-red-800 px-3 py-2 text-xs font-bold text-white">+ Add wall</button>
              </div>

              <div className="mt-5 space-y-4">
                {activeSpace.walls.map((wall) => {
                  const usage = wallUsage(wall);
                  return (
                    <div key={wall.id} className="rounded-xl border p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <input className="border-b px-1 py-1 font-semibold" value={wall.name} onChange={(event) => updateSpace(activeSpace.id, (space) => ({ ...space, walls: space.walls.map((item) => item.id === wall.id ? { ...item, name: event.target.value } : item) }))} />
                        <button onClick={() => removeWall(wall.id)} className="text-xs text-red-700">Remove wall</button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label><span className={labelClass}>Wall length (cm)</span><input className={inputClass} type="number" min="0" value={wall.length} onChange={(event) => updateSpace(activeSpace.id, (space) => ({ ...space, walls: space.walls.map((item) => item.id === wall.id ? { ...item, length: num(event.target.value) } : item) }))} /></label>
                        <label><span className={labelClass}>Wall height (cm)</span><input className={inputClass} type="number" min="0" value={wall.height} onChange={(event) => updateSpace(activeSpace.id, (space) => ({ ...space, walls: space.walls.map((item) => item.id === wall.id ? { ...item, height: num(event.target.value) } : item) }))} /></label>
                      </div>

                      <div className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-900">
                        <strong>{wall.name} remaining floor run:</strong> {usage.remaining.toFixed(1)}cm
                        <span className="block text-xs">Used: {usage.floor.toFixed(1)}cm of {wall.length}cm</span>
                        <span className="block text-xs">Upper-level available after TC: {usage.upperAvailable.toFixed(1)}cm; WC/Loft allocated: {usage.upper.toFixed(1)}cm</span>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        {(["BC", "DC", "WC", "TC", "Loft"] as CabinetType[]).map((type) => (
                          <button key={type} onClick={() => addCabinet(type, wall.id)} className="rounded-lg border px-3 py-2 text-xs font-bold">+ {type}</button>
                        ))}
                        <select className={`${inputClass} max-w-48`} defaultValue="" onChange={(event) => { if (event.target.value) addCabinet(event.target.value as CabinetType, wall.id); event.target.value = ""; }}>
                          <option value="">Use remaining space for…</option>
                          {(["BC", "DC", "WC", "TC", "Loft"] as CabinetType[]).map((type) => <option key={type} value={type}>{type}</option>)}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 rounded-xl border border-dashed p-4">
                <h3 className="mb-2 font-bold">Island cabinets</h3>
                <p className="mb-3 text-xs text-neutral-500">Island cabinets do not occupy wall length. Their base run is included in the worktop calculation.</p>
                <div className="flex flex-wrap gap-2">
                  {(["IslandBC", "IslandDC", "IslandWC", "IslandTC", "IslandLoft"] as CabinetType[]).map((type) => (
                    <button key={type} onClick={() => addCabinet(type)} className="rounded-lg border px-3 py-2 text-xs font-bold">+ {type}</button>
                  ))}
                </div>
              </div>

              <div className="mt-5 space-y-4">
                {activeSpace.cabinets.map((cabinet, index) => (
                  <div key={cabinet.id} className="rounded-xl border p-4">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="rounded bg-neutral-900 px-2 py-1 text-xs font-bold text-white">{cabinet.type}</span>
                        <input className="border-b px-1 py-1 text-sm font-semibold" value={cabinet.name} onChange={(event) => updateCabinet(activeSpace.id, cabinet.id, { name: event.target.value })} />
                        <span className="text-xs text-neutral-400">Cabinet {index + 1}</span>
                      </div>
                      <button onClick={() => updateSpace(activeSpace.id, (space) => ({ ...space, cabinets: space.cabinets.filter((item) => item.id !== cabinet.id) }))} className="text-xs text-red-700">Remove</button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4 lg:grid-cols-8">
                      {([
                        ["Width (cm)", "width"],
                        ["Height (cm)", "height"],
                        ["Depth (cm)", "depth"],
                        ["Quantity", "quantity"],
                        ["Wooden doors", "doors"],
                        ["Glass doors", "glassDoors"],
                        ["Drawers", "drawers"],
                        ["Shelves", "shelves"],
                        ["Aluminium corners", "aluminiumCorners"],
                      ] as const).map(([label, key]) => (
                        <label key={key}>
                          <span className={labelClass}>{label}</span>
                          <input className={inputClass} type="number" min="0" value={cabinet[key]} onChange={(event) => updateCabinet(activeSpace.id, cabinet.id, { [key]: num(event.target.value) })} />
                        </label>
                      ))}
                    </div>

                    {!isIsland(cabinet.type) && (
                      <label className="mt-3 block max-w-xs">
                        <span className={labelClass}>Assigned wall</span>
                        <select className={inputClass} value={cabinet.wallId} onChange={(event) => updateCabinet(activeSpace.id, cabinet.id, { wallId: event.target.value })}>
                          {activeSpace.walls.map((wall) => <option key={wall.id} value={wall.id}>{wall.name}</option>)}
                        </select>
                      </label>
                    )}

                    <div className="mt-4 grid gap-3 sm:grid-cols-4">
                      <label>
                        <span className={labelClass}>Drawer rail</span>
                        <select className={inputClass} value={cabinet.drawerRail} onChange={(event) => updateCabinet(activeSpace.id, cabinet.id, { drawerRail: event.target.value as Cabinet["drawerRail"] })}>
                          <option value="standard">Standard undermount</option>
                          <option value="push">Push-to-open</option>
                        </select>
                      </label>

                      {([
                        ["Carcass board", "materialId", boardItems],
                        ["Door / front board", "doorMaterialId", boardItems],
                        ["Back panel", "backMaterialId", backItems],
                      ] as const).map(([label, key, items]) => (
                        <label key={key}>
                          <span className={labelClass}>{label}</span>
                          <select className={inputClass} value={cabinet[key]} onChange={(event) => updateCabinet(activeSpace.id, cabinet.id, { [key]: event.target.value })}>
                            <option value="">Use space default</option>
                            {items.map((item) => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}
                          </select>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {calculations.find((item) => item.space.id === activeSpace.id)?.layoutWarnings.map((warning) => (
                <p key={warning} className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{warning}</p>
              ))}
            </div>

            <div className="rounded-xl border bg-white p-5">
              <h3 className="font-bold">Worktop and space notes</h3>
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={activeSpace.includeWorktop} onChange={(event) => updateSpace(activeSpace.id, (space) => ({ ...space, includeWorktop: event.target.checked }))} />
                Include stone worktop for this space
              </label>
              <label className="mt-4 block">
                <span className={labelClass}>Space-specific notes</span>
                <textarea className={inputClass} rows={3} value={activeSpace.notes} onChange={(event) => updateSpace(activeSpace.id, (space) => ({ ...space, notes: event.target.value }))} />
              </label>
            </div>
          </section>
        )}

        {tab === "materials" && activeSpace && (
          <section className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">Default materials – {activeSpace.name}</h2>
              {catalogueLoading && <p className="text-sm text-neutral-500">Loading catalogue…</p>}
              {([
                ["18mm carcass board", "carcassMaterialId", boardItems],
                ["18mm door / drawer front board", "doorMaterialId", boardItems],
                ["4mm back panel", "backMaterialId", backItems],
              ] as const).map(([label, key, items]) => (
                <label className="mb-4 block" key={key}>
                  <span className={labelClass}>{label}</span>
                  <select className={inputClass} value={activeSpace[key]} onChange={(event) => updateSpace(activeSpace.id, (space) => ({ ...space, [key]: event.target.value }))}>
                    <option value="">Select material</option>
                    {items.map((item) => <option key={item.id} value={item.id}>{itemName(item)} – {money(itemPrice(item))}</option>)}
                  </select>
                </label>
              ))}
            </div>

            <div className="rounded-xl border bg-white p-5">
              <h2 className="mb-2 text-lg font-bold">Accessories – {activeSpace.name}</h2>
              <p className="mb-4 text-xs text-neutral-500">Only selected accessories are included in the quotation.</p>
              <div className="max-h-[520px] space-y-2 overflow-y-auto">
                {accessoryItems.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                    <div>
                      <p className="text-sm font-semibold">{itemName(item)}</p>
                      <p className="text-xs text-neutral-500">{money(itemPrice(item))} / {item.unit || "item"}</p>
                    </div>
                    <input className={`${inputClass} max-w-24 text-right`} type="number" min="0" value={activeSpace.accessories[item.id] || 0} onChange={(event) => updateAccessory(activeSpace.id, item.id, num(event.target.value))} />
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border bg-white p-5 lg:col-span-2">
              <h2 className="mb-4 font-bold">Lighting options</h2>
              <p className="mb-3 text-xs text-neutral-500">Each component is priced per 3 metres. Select any combination required for the installation.</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="flex items-center gap-2 rounded-lg border p-3 text-sm">
                  <input type="checkbox" checked={ledStrip} onChange={(event) => setLedStrip(event.target.checked)} />
                  LED light strip – GH₵80 / 3m
                </label>
                <label className="flex items-center gap-2 rounded-lg border p-3 text-sm">
                  <input type="checkbox" checked={ledCase} onChange={(event) => setLedCase(event.target.checked)} />
                  LED strip case – GH₵80 / 3m
                </label>
                <label className="flex items-center gap-2 rounded-lg border p-3 text-sm">
                  <input type="checkbox" checked={ledCable} onChange={(event) => setLedCable(event.target.checked)} />
                  LED cable – GH₵30 / 3m
                </label>
              </div>
              <label className="mt-4 block max-w-xs">
                <span className={labelClass}>Required LED installation length (metres)</span>
                <input className={inputClass} type="number" min="0" value={ledLength} onChange={(event) => setLedLength(num(event.target.value))} />
              </label>
              <p className="mt-2 text-xs text-neutral-500">The quantity is rounded up to complete 3m lengths.</p>
            </div>
          </section>
        )}

        {tab === "costing" && (
          <section className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {([
                ["Labour and installation", labour, setLabour],
                ["Transport", transport, setTransport],
                ["Other services", otherService, setOtherService],
                ["Markup (%) – internal", markupPercent, setMarkupPercent],
                ["Discount (%)", discountPercent, setDiscountPercent],
              ] as const).map(([label, value, setter]) => (
                <label key={label} className="rounded-xl border bg-white p-4">
                  <span className={labelClass}>{label}</span>
                  <input className={inputClass} type="number" min="0" value={value} onChange={(event) => setter(num(event.target.value))} />
                </label>
              ))}
            </div>

            <label className="flex items-center gap-2 rounded-xl border bg-white p-4 text-sm">
              <input type="checkbox" checked={includeStone} onChange={(event) => setIncludeStone(event.target.checked)} />
              Include stone worktop where enabled
            </label>

            <div className="rounded-xl border bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">Detailed costing by space</h2>
              {calculations.map((calculation) => (
                <div key={calculation.space.id} className="mb-7">
                  <div className="mb-2 flex justify-between">
                    <h3 className="font-bold">{calculation.space.name}</h3>
                    <strong>{money(calculation.mainProjectCost + calculation.accessoryTotal)}</strong>
                  </div>
                  <p className="mb-3 text-xs text-neutral-500">
                    {calculation.space.walls.map((wall) => `${wall.name}: ${wall.length} × ${wall.height}cm`).join(" · ")}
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
                            <td className="p-2">{item.description}<span className="block text-xs text-neutral-400">{item.group} {item.dimensions || ""}</span></td>
                            <td className="p-2 text-right">{item.quantity} {item.unit}</td>
                            <td className="p-2 text-right">{money(item.unitPrice)}</td>
                            <td className="p-2 text-right font-semibold">{money(item.quantity * item.unitPrice)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}

              <div className="ml-auto max-w-md space-y-2 border-t pt-4 text-sm">
                <p className="flex justify-between">Materials, fabrication and hardware <strong>{money(mainTotal)}</strong></p>
                <p className="flex justify-between">Accessories <strong>{money(accessoryTotal)}</strong></p>
                <p className="flex justify-between">Markup <strong>{money(markup)}</strong></p>
                <p className="flex justify-between">Discount <strong>- {money(discount)}</strong></p>
                <p className="flex justify-between">Labour and installation <strong>{money(labourTotal)}</strong></p>
                <p className="flex justify-between">Transport <strong>{money(transportTotal)}</strong></p>
                <p className="flex justify-between">Other services <strong>{money(serviceTotal)}</strong></p>
                <p className="flex justify-between border-t pt-3 text-lg font-bold">Contract total <strong>{money(grandTotal)}</strong></p>
              </div>
            </div>
          </section>
        )}

        {tab === "quotation" && (
          <section className="rounded-xl border bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-red-800">KBX Spatial Atelier</p>
                <h2 className="mt-2 text-xl font-bold">Customer quotation preview</h2>
                <p className="text-sm text-neutral-500">{quotationNumber} · {issueDate}</p>
              </div>
              <button onClick={() => generatePdf("customer")} disabled={busy} className="rounded-lg bg-red-800 px-4 py-2.5 text-sm font-semibold text-white">Generate final quotation PDF</button>
            </div>

            <div className="my-5 grid gap-3 border-y py-4 sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase text-neutral-500">Prepared for</p>
                <p className="font-semibold">{clientName || "Client name"}</p>
                <p className="text-sm">{clientPhone}</p>
                <p className="text-sm">{clientEmail}</p>
              </div>
              <div>
                <p className="text-xs uppercase text-neutral-500">Project</p>
                <p className="font-semibold">{projectName || "Project name"}</p>
                <p className="text-sm">{projectLocation}</p>
              </div>
            </div>

            {calculations.map((calculation) => (
              <div key={calculation.space.id} className="mb-5">
                <h3 className="mb-2 font-bold">{calculation.space.name}</h3>
                <p className="mb-2 text-xs text-neutral-500">
                  {calculation.space.walls.map((wall) => `${wall.name}: ${wall.length}cm long × ${wall.height}cm high`).join(" · ")}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[550px] text-sm">
                    <thead className="bg-neutral-100 text-xs uppercase">
                      <tr>
                        <th className="p-2 text-left">Description</th>
                        <th className="p-2 text-right">Qty</th>
                        <th className="p-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {calculation.lines.map((item) => (
                        <tr key={item.id} className="border-b">
                          <td className="p-2">{item.description}</td>
                          <td className="p-2 text-right">{item.quantity} {item.unit}</td>
                          <td className="p-2 text-right">{money(item.quantity * item.unitPrice)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

            <div className="ml-auto max-w-md space-y-2 border-t pt-4 text-sm">
              <p className="flex justify-between">Materials, fabrication and hardware <strong>{money(mainTotal)}</strong></p>
              <p className="flex justify-between">Accessories <strong>{money(accessoryTotal)}</strong></p>
              <p className="flex justify-between">Labour and installation <strong>{money(labourTotal)}</strong></p>
              <p className="flex justify-between">Transport <strong>{money(transportTotal)}</strong></p>
              <p className="flex justify-between">Other services <strong>{money(serviceTotal)}</strong></p>
              {markup > 0 && <p className="flex justify-between">Project adjustment <strong>{money(markup)}</strong></p>}
              {discount > 0 && <p className="flex justify-between">Discount <strong>- {money(discount)}</strong></p>}
              <p className="flex justify-between border-t pt-3 text-lg font-bold">Grand total <strong>{money(grandTotal)}</strong></p>
            </div>

            {notes && <div className="mt-5 rounded-lg bg-neutral-50 p-4"><h3 className="font-bold">Notes</h3><p className="whitespace-pre-wrap text-sm">{notes}</p></div>}

            <div className="mt-5 grid gap-4 border-t pt-4 sm:grid-cols-2">
              <p className="text-sm"><span className="block text-xs uppercase text-neutral-500">Expected commencement</span>{commencement || "To be agreed"}</p>
              <p className="text-sm"><span className="block text-xs uppercase text-neutral-500">Estimated duration</span>{duration || "To be agreed"}</p>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button onClick={() => generatePdf("internal")} disabled={busy} className="rounded-lg border px-4 py-2.5 text-sm font-semibold">Generate internal costing PDF</button>
              <button onClick={() => generatePdf("customer")} disabled={busy} className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white">Generate customer quotation PDF</button>
            </div>
          </section>
        )}

        <div className="flex items-center justify-between rounded-xl border bg-white p-4">
          <button onClick={goBack} disabled={tabIndex === 0} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-40">Back</button>
          <span className="text-xs text-neutral-500">Step {tabIndex + 1} of {tabs.length}</span>
          <button onClick={goNext} disabled={tabIndex === tabs.length - 1} className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Continue</button>
        </div>

        <p className="text-xs text-neutral-500">
          Board nesting uses first-fit offcut estimation by selected material. Saw kerf, grain direction and workshop-specific cutting constraints are not included. Worktop estimation assumes 840cm of 60cm-deep strips per sheet. Aluminium corners are estimated at four per cabinet and can be adjusted per cabinet above.
        </p>
      </div>
    </main>
  );
}
