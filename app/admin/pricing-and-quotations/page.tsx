
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  generateCustomerQuotationPdf,
  generateInternalCostingPdf,
  type KBXQuotationData,
  type KBXQuotationLine,
} from "@/app/lib/kbx-quotation-pdf";

type ProjectType =
  | "Kitchen"
  | "Wardrobe"
  | "TV Unit"
  | "Bed"
  | "Full Interior";

type CabinetType = "BC" | "DC" | "WC" | "TC" | "Loft";

type CatalogueItem = {
  id: string;
  material_name: string;
  category: string;
  item_type: string;
  thickness: string | null;
  dimensions: string | null;
  colour: string | null;
  unit: string;
  description: string | null;
  image_path: string | null;
  signed_image_url?: string | null;
  unit_price: number;
  is_active: boolean;
};

type Cabinet = {
  id: string;
  type: CabinetType;
  width: number;
  height: number;
  depth: number;
  quantity: number;
  woodenDoors: number;
  glassDoors: number;
  drawers: number;
  shelves: number;
  glassShelves: number;
  doorColour: string;
  carcassColour: string;
  carcassMaterialId: string;
  doorMaterialId: string;
  backMaterialId: string;
};

type Wall = {
  id: string;
  name: string;
  length: number;
  height: number;
  cabinets: Cabinet[];
};

type CostLine = KBXQuotationLine & {
  category?: string;
};

type Panel = {
  description: string;
  width: number;
  height: number;
  thickness: number;
  colour: string;
  material: string;
  quantity: number;
  cabinetId: string;
  catalogueItemId?: string;
};

const CATALOGUE_API = "/api/admin/cabinetry-materials";

const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const money = (value: number) =>
  `GH₵ ${value.toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const numberValue = (value: string | number, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const defaultCabinet = (type: CabinetType): Cabinet => ({
  id: uid(),
  type,
  width: type === "BC" ? 60 : type === "DC" ? 60 : 60,
  height:
    type === "BC" ? 76 : type === "WC" ? 70 : type === "TC" ? 220 : 60,
  depth: type === "BC" ? 60 : type === "WC" ? 35 : 60,
  quantity: 1,
  woodenDoors: type === "DC" ? 0 : 2,
  glassDoors: 0,
  drawers: type === "DC" ? 3 : 0,
  shelves: 1,
  glassShelves: 0,
  doorColour: "White",
  carcassColour: "White",
  carcassMaterialId: "",
  doorMaterialId: "",
  backMaterialId: "",
});

const defaultWall = (name: string): Wall => ({
  id: uid(),
  name,
  length: 300,
  height: 240,
  cabinets: [defaultCabinet("BC")],
});

function findItem(
  catalogue: CatalogueItem[],
  terms: string[],
  fallbackPrice = 0
) {
  const item = catalogue.find((entry) => {
    const name = entry.material_name.toLowerCase();
    return terms.some((term) => name.includes(term.toLowerCase()));
  });

  return item
    ? { item, price: Number(item.unit_price || 0), unit: item.unit }
    : { item: null, price: fallbackPrice, unit: "unit" };
}

function feetToCm(value: number) {
  return value * 30.48;
}

function parseBoardSize(dimensions: string | null | undefined) {
  const text = String(dimensions || "").toLowerCase();

  const metric = text.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*cm/);
  if (metric) {
    return {
      width: Number(metric[1]),
      height: Number(metric[2]),
    };
  }

  const feet = text.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*ft/);
  if (feet) {
    return {
      width: feetToCm(Number(feet[1])),
      height: feetToCm(Number(feet[2])),
    };
  }

  const defaultBoard = text.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/);
  if (defaultBoard) {
    const a = Number(defaultBoard[1]);
    const b = Number(defaultBoard[2]);

    if (a > 100 || b > 100) {
      return { width: a, height: b };
    }
  }

  return { width: feetToCm(4), height: feetToCm(8) };
}

function makePanel(
  description: string,
  width: number,
  height: number,
  thickness: number,
  colour: string,
  material: string,
  quantity: number,
  cabinetId: string
): Panel | null {
  if (width <= 0 || height <= 0 || quantity <= 0) return null;

  return {
    description,
    width,
    height,
    thickness,
    colour,
    material,
    quantity,
    cabinetId,
  };
}

/**
 * Guillotine-style rectangular sheet packing.
 * This is a practical first-fit heuristic, not a globally optimal
 * industrial cutting optimiser. Parts are allowed to rotate.
 */
function packPanels(
  panels: Panel[],
  sheetWidth: number,
  sheetHeight: number
) {
  type FreeRect = { x: number; y: number; width: number; height: number };
  type Sheet = { free: FreeRect[]; used: number };

  const expanded: Panel[] = [];

  for (const panel of panels) {
    for (let i = 0; i < panel.quantity; i++) {
      expanded.push({ ...panel, quantity: 1 });
    }
  }

  expanded.sort(
    (a, b) =>
      b.width * b.height - a.width * a.height
  );

  const sheets: Sheet[] = [];
  const placed: Array<{
    panel: Panel;
    sheet: number;
    rotated: boolean;
  }> = [];

  for (const panel of expanded) {
    let best:
      | {
          sheetIndex: number;
          rectIndex: number;
          rotated: boolean;
          score: number;
        }
      | undefined;

    for (let s = 0; s < sheets.length; s++) {
      for (let r = 0; r < sheets[s].free.length; r++) {
        const rect = sheets[s].free[r];

        const orientations = [
          { width: panel.width, height: panel.height, rotated: false },
          { width: panel.height, height: panel.width, rotated: true },
        ];

        for (const orientation of orientations) {
          if (
            orientation.width <= rect.width &&
            orientation.height <= rect.height
          ) {
            const score =
              rect.width * rect.height -
              orientation.width * orientation.height;

            if (!best || score < best.score) {
              best = {
                sheetIndex: s,
                rectIndex: r,
                rotated: orientation.rotated,
                score,
              };
            }
          }
        }
      }
    }

    if (!best) {
      sheets.push({
        free: [{ x: 0, y: 0, width: sheetWidth, height: sheetHeight }],
        used: 0,
      });

      const s = sheets.length - 1;
      const rect = sheets[s].free[0];

      const normalFits =
        panel.width <= rect.width && panel.height <= rect.height;
      const rotatedFits =
        panel.height <= rect.width && panel.width <= rect.height;

      if (!normalFits && !rotatedFits) {
        placed.push({ panel, sheet: -1, rotated: false });
        continue;
      }

      best = {
        sheetIndex: s,
        rectIndex: 0,
        rotated: !normalFits && rotatedFits,
        score: 0,
      };
    }

    const sheet = sheets[best.sheetIndex];
    const rect = sheet.free.splice(best.rectIndex, 1)[0];

    const width = best.rotated ? panel.height : panel.width;
    const height = best.rotated ? panel.width : panel.height;

    const rightWidth = rect.width - width;
    const bottomHeight = rect.height - height;

    if (rightWidth > 0) {
      sheet.free.push({
        x: rect.x + width,
        y: rect.y,
        width: rightWidth,
        height,
      });
    }

    if (bottomHeight > 0) {
      sheet.free.push({
        x: rect.x,
        y: rect.y + height,
        width: rect.width,
        height: bottomHeight,
      });
    }

    sheet.used += width * height;

    placed.push({
      panel,
      sheet: best.sheetIndex,
      rotated: best.rotated,
    });
  }

  return {
    sheets: sheets.length,
    placed,
    unplaced: placed.filter((item) => item.sheet === -1),
    usedArea: sheets.reduce((sum, sheet) => sum + sheet.used, 0),
    sheetArea: sheetWidth * sheetHeight,
  };
}

function inputClass() {
  return "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-red-800 focus:ring-1 focus:ring-red-800";
}

function labelClass() {
  return "mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500";
}

export default function PricingAndQuotationsPage() {
  const [projectType, setProjectType] = useState<ProjectType>("Kitchen");
  const [catalogue, setCatalogue] = useState<CatalogueItem[]>([]);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [catalogueError, setCatalogueError] = useState("");

  const [walls, setWalls] = useState<Wall[]>([defaultWall("Wall 1")]);
  const [island, setIsland] = useState(false);
  const [islandCabinets, setIslandCabinets] = useState<Cabinet[]>([]);

  const [selectedAccessories, setSelectedAccessories] = useState<
    Array<{ id: string; quantity: number }>
  >([]);

  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [projectName, setProjectName] = useState("");
  const [projectLocation, setProjectLocation] = useState("");
  const [preparedBy, setPreparedBy] = useState("KBX Spatial Atelier");

  const [labour, setLabour] = useState(0);
  const [transport, setTransport] = useState(0);
  const [otherService, setOtherService] = useState(0);
  const [additionalLedItemId, setAdditionalLedItemId] = useState("");
  const [additionalLedLength, setAdditionalLedLength] = useState(0);
  const [markupPercent, setMarkupPercent] = useState(0);
  const [discountPercent, setDiscountPercent] = useState(7);

  const [quotationNumber, setQuotationNumber] = useState(
    `KBX-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`
  );
  const [notes, setNotes] = useState("");
  const [commencement, setCommencement] = useState("");
  const [duration, setDuration] = useState("");

  const [activeTab, setActiveTab] = useState<
    "project" | "layout" | "construction" | "materials" | "costing" | "quotation"
  >("project");

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const loadCatalogue = useCallback(async () => {
    setCatalogueLoading(true);
    setCatalogueError("");

    try {
      const response = await fetch(CATALOGUE_API, {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Could not load catalogue.");
      }

      setCatalogue(
        (result.materials || []).filter(
          (item: CatalogueItem) => item.is_active
        )
      );
    } catch (error) {
      setCatalogueError(
        error instanceof Error ? error.message : "Catalogue loading failed."
      );
    } finally {
      setCatalogueLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalogue();
  }, [loadCatalogue]);

  const isKitchen = projectType === "Kitchen";
  const isWardrobe = projectType === "Wardrobe";
  const isTV = projectType === "TV Unit";
  const isBed = projectType === "Bed";

  const allCabinets = useMemo(() => {
    const wallCabinets = walls.flatMap((wall) => wall.cabinets);
    return island ? [...wallCabinets, ...islandCabinets] : wallCabinets;
  }, [walls, island, islandCabinets]);

  const boardMaterials18 = useMemo(
    () => catalogue.filter((item) => {
      const name = item.material_name.toLowerCase();
      const thickness = String(item.thickness || "").toLowerCase();
      return (name.includes("chipboard") || name.includes("laminated board")) &&
        (thickness.includes("18") || name.includes("18mm"));
    }),
    [catalogue]
  );
  const backMaterials4 = useMemo(
    () => catalogue.filter((item) => {
      const name = item.material_name.toLowerCase();
      const thickness = String(item.thickness || "").toLowerCase();
      return (name.includes("back panel") || name.includes("4mm")) &&
        (thickness.includes("4") || name.includes("4mm"));
    }),
    [catalogue]
  );

  const ledStripItems = useMemo(
    () => catalogue.filter((item) => {
      const name = item.material_name.toLowerCase();
      return (name.includes("light strip") || name.includes("led strip")) &&
        !name.includes("case") && !name.includes("profile");
    }),
    [catalogue]
  );

  const selectedBoard = (id: string, options: CatalogueItem[]) =>
    options.find((item) => item.id === id) || options[0] || null;

  const layoutWarnings = useMemo(() => {
    return walls.map((wall) => {
      const floorUsed = wall.cabinets
        .filter((cabinet) => cabinet.type === "BC" || cabinet.type === "DC" || cabinet.type === "TC")
        .reduce((sum, cabinet) => sum + cabinet.width * cabinet.quantity, 0);
      const tallWidth = wall.cabinets
        .filter((cabinet) => cabinet.type === "TC")
        .reduce((sum, cabinet) => sum + cabinet.width * cabinet.quantity, 0);
      const upperUsed = wall.cabinets
        .filter((cabinet) => cabinet.type === "WC" || cabinet.type === "Loft")
        .reduce((sum, cabinet) => sum + cabinet.width * cabinet.quantity, 0);
      const upperAllocation = Math.max(0, wall.length - tallWidth);
      return {
        wallId: wall.id,
        name: wall.name,
        floorUsed,
        floorRemaining: wall.length - floorUsed,
        upperUsed,
        upperAllocation,
        upperRemaining: upperAllocation - upperUsed,
        valid: floorUsed <= wall.length && upperUsed <= upperAllocation,
      };
    });
  }, [walls]);

  const panels = useMemo(() => {
    const result: Panel[] = [];
    for (const cabinet of allCabinets) {
      const quantity = Math.max(1, cabinet.quantity);
      const w = cabinet.width;
      const h = cabinet.height;
      const d = cabinet.depth;
      const carcassItem = selectedBoard(cabinet.carcassMaterialId, boardMaterials18);
      const doorItem = selectedBoard(cabinet.doorMaterialId, boardMaterials18);
      const backItem = selectedBoard(cabinet.backMaterialId, backMaterials4);
      const carcass = carcassItem?.material_name || "Unselected 18mm board";
      const doorBoard = doorItem?.material_name || "Unselected 18mm door board";
      const backMaterial = backItem?.material_name || "Unselected 4mm back panel";
      const thickness = 1.8;

      const add = (
        description: string,
        width: number,
        height: number,
        count: number,
        colour = cabinet.carcassColour,
        material = carcass,
        panelThickness = thickness,
        catalogueItemId = carcassItem?.id
      ) => {
        const panel = makePanel(description, width, height, panelThickness, colour, material, count * quantity, cabinet.id);
        if (panel) {
          panel.catalogueItemId = catalogueItemId;
          result.push(panel);
        }
      };

      add(`${cabinet.type} side panel`, d, h, 2);
      if (cabinet.type === "BC" || cabinet.type === "DC") {
        add(`${cabinet.type} bottom panel`, w - 3.6, d, 1);
      } else {
        add(`${cabinet.type} top panel`, w - 3.6, d, 1);
      }
      if (cabinet.shelves > 0) add(`${cabinet.type} shelf`, w - 3.6, d - 2, cabinet.shelves);
      add(`${cabinet.type} back panel`, w, h, 1, cabinet.carcassColour, backMaterial, 0.4, backItem?.id);
      if (cabinet.type === "BC" || cabinet.type === "DC") {
        add("Cabinet front and rear stretchers", w - 3.6, 10, 2);
      }
      const totalDoorCount = cabinet.woodenDoors + cabinet.glassDoors;
      if (cabinet.woodenDoors > 0 && cabinet.type !== "DC") {
        const doorWidth = w / Math.max(1, totalDoorCount);
        add(`${cabinet.type} wooden door`, doorWidth - 0.3, h - 0.3, cabinet.woodenDoors, cabinet.doorColour, doorBoard, thickness, doorItem?.id);
      }
      if (cabinet.drawers > 0) {
        const drawerFrontHeight = Math.max(12, h / cabinet.drawers);
        add("Drawer front", w - 0.3, drawerFrontHeight - 0.3, cabinet.drawers, cabinet.doorColour, doorBoard, thickness, doorItem?.id);
        add("Drawer box sides", Math.max(10, d - 10), 12, cabinet.drawers * 2);
        add("Drawer box front and back", w - 10, 12, cabinet.drawers * 2);
        add("Drawer bottom panel", w - 10, Math.max(10, d - 10), cabinet.drawers, cabinet.carcassColour, backMaterial, 0.4, backItem?.id);
      }
    }
    return result;
  }, [allCabinets, boardMaterials18, backMaterials4, catalogue]);

  const boardGroups = useMemo(() => {
    const groups = new Map<string, Panel[]>();
    for (const panel of panels) {
      const key = `${panel.catalogueItemId || "missing"}|${panel.material}|${panel.colour}|${panel.thickness}`;
      const current = groups.get(key) || [];
      current.push(panel);
      groups.set(key, current);
    }
    return Array.from(groups.entries()).map(([key, groupPanels]) => {
      const [catalogueItemId, material, colour, thickness] = key.split("|");
      const catalogueItem = catalogue.find((item) => item.id === catalogueItemId) || null;
      const boardSize = parseBoardSize(catalogueItem?.dimensions);
      const packing = packPanels(groupPanels, boardSize.width, boardSize.height);
      return {
        key, material, colour, thickness, panels: groupPanels, boardSize, packing,
        price: Number(catalogueItem?.unit_price || 0), catalogueItem,
      };
    });
  }, [panels, catalogue]);

  const costing = useMemo(() => {
    const lines: CostLine[] = [];

    const addLine = (
      id: string,
      description: string,
      quantity: number,
      unit: string,
      unitPrice: number,
      group: string,
      dimensions?: string
    ) => {
      if (quantity <= 0) return;
      lines.push({
        id,
        description,
        quantity,
        unit,
        unitPrice,
        group,
        dimensions,
      });
    };

    // Board sheets.
    boardGroups.forEach((group, index) => {
      addLine(
        `board-${index}`,
        `${group.material} - ${group.colour} - ${group.thickness}mm`,
        group.packing.sheets,
        "sheet",
        group.price,
        "material",
        `${Math.round(group.boardSize.width)} x ${Math.round(group.boardSize.height)} cm`
      );
    });

    // Cutting and grooving are charged per board. Edging is charged per metre.
    const totalSheets = boardGroups.reduce(
      (sum, group) => sum + group.packing.sheets,
      0
    );

    const cutting = findItem(catalogue, ["cutting"], 20);
    const edging = findItem(catalogue, ["edging"], 8);
    const grooving = findItem(catalogue, ["grooving"], 10);

    addLine("cutting", "Board cutting", totalSheets, "sheet", cutting.price, "processing");
    // Provisional upper-bound: full perimeter of every cut panel. Confirm exposed-edge
    // rules before treating this as the final production edging quantity.
    const edgingMetres = panels.reduce(
      (sum, panel) => sum + (2 * (panel.width + panel.height) * panel.quantity) / 100,
      0
    );
    addLine("edging", "Board edging — full panel perimeter estimate", Number(edgingMetres.toFixed(2)), "metre", edging.price, "processing");
    addLine("grooving", "Board grooving allowance", totalSheets, "sheet", grooving.price, "processing");

    if (isKitchen) {
      const baseWidth = allCabinets
        .filter((cabinet) => cabinet.type === "BC" || cabinet.type === "DC")
        .reduce((sum, cabinet) => sum + cabinet.width * cabinet.quantity, 0);

      // Stone stock is approximately 180 x 280 cm. At 60 cm depth, one
      // sheet yields three 60 x 280 cm strips. Count whole sheets, not m².
      const stone = findItem(catalogue, ["worktop", "stone"], 3500);
      const stoneStrips = Math.ceil(baseWidth / 280);
      const stoneSheets = Math.ceil(stoneStrips / 3);
      addLine(
        "worktop",
        "Kitchen worktop / stone (180 x 280 cm sheet)",
        stoneSheets,
        "sheet",
        stone.price,
        "worktop",
        "60 cm depth; 3 strips per sheet"
      );

      const floorRunWidth = allCabinets
        .filter((cabinet) => cabinet.type === "BC" || cabinet.type === "DC" || cabinet.type === "TC")
        .reduce((sum, cabinet) => sum + cabinet.width * cabinet.quantity, 0);
      const skirting = findItem(catalogue, ["skirting"], 120);
      const skirtingLength = Math.ceil(floorRunWidth / 300);
      addLine(
        "skirting",
        "Kitchen skirting (BC + DC + TC, including island)",
        skirtingLength,
        "3m length",
        skirting.price,
        "hardware"
      );

      const lProfile = findItem(catalogue, ["aluminium l shape profile handle", "l shape"], 170);
      const uProfile = findItem(catalogue, ["aluminium u shape profile handle", "u shape"], 250);
      const lBars = Math.ceil(baseWidth / 300);
      const drawerFrontWidth = allCabinets
        .filter((cabinet) => cabinet.type === "DC")
        .reduce((sum, cabinet) => sum + cabinet.width * cabinet.quantity, 0);
      const uBars = Math.ceil(drawerFrontWidth / 300);
      addLine("l-profile", "Aluminium L profile handle (BC + DC, including island)", lBars, "3m length", lProfile.price, "hardware");
      addLine("u-profile", "Aluminium U profile handle (DC drawer fronts)", uBars, "3m length", uProfile.price, "hardware");
    }

    // One pack is a pair of hinges: BC/WC/Loft one pack per door; TC two packs; DC none.
    const totalDoorHingePacks = allCabinets.reduce((sum, cabinet) => {
      const packsPerDoor = cabinet.type === "TC" ? 2 :
        cabinet.type === "BC" || cabinet.type === "WC" || cabinet.type === "Loft" ? 1 : 0;
      return sum + (cabinet.woodenDoors + cabinet.glassDoors) * cabinet.quantity * packsPerDoor;
    }, 0);
    const woodenDoorCount = allCabinets.reduce(
      (sum, cabinet) => sum + cabinet.woodenDoors * cabinet.quantity,
      0
    );

    const hingeItem = catalogue.find((item) => {
      const name = item.material_name.toLowerCase();
      return name.includes("hinge") &&
        !name.includes("supermarket") &&
        !name.includes("by-fold") &&
        !name.includes("folding");
    });
    const hinge = { item: hingeItem || null, price: Number(hingeItem?.unit_price ?? 50), unit: hingeItem?.unit || "pack" };
    addLine(
      "hinges",
      "Cabinet door hinges (1 pack = 2 physical hinges; BC/WC/Loft 1 pack per door, TC 2 packs per door)",
      totalDoorHingePacks,
      "pack of 2 hinges",
      hinge.price,
      "hardware"
    );

    const pushToOpenItem = catalogue.find((item) => {
      const name = item.material_name.toLowerCase();
      return name.includes("push to open") && !name.includes("drawer") && !name.includes("rail");
    });
    const pushToOpenPrice = Number(pushToOpenItem?.unit_price ?? 10);
    const pushToOpenDoorCount = allCabinets.reduce(
      (sum, cabinet) => sum + (cabinet.type === "DC" ? 0 : (cabinet.woodenDoors + cabinet.glassDoors) * cabinet.quantity),
      0
    );
    addLine("push-to-open", "Push-to-open mechanism (per cabinet door; excludes DC drawer fronts)", pushToOpenDoorCount, "piece", pushToOpenPrice, "hardware");

    const drawerCount = allCabinets.reduce(
      (sum, cabinet) => sum + cabinet.drawers * cabinet.quantity,
      0
    );

    const rails = findItem(catalogue, ["undermount drawer rails"], 230);
    addLine(
      "drawer-rails",
      "Undermount drawer rail packs",
      drawerCount,
      "pack",
      rails.price,
      "hardware"
    );

    const shelfCount = allCabinets.reduce(
      (sum, cabinet) => sum + cabinet.shelves * cabinet.quantity,
      0
    );

    const pins = findItem(catalogue, ["shelf pins"], 1);
    addLine("shelf-pins", "Shelf pins", shelfCount * 4, "piece", pins.price, "hardware");

    const floorCabinetCount = allCabinets
      .filter((cabinet) => cabinet.type === "BC" || cabinet.type === "DC" || cabinet.type === "TC")
      .reduce((sum, cabinet) => sum + cabinet.quantity, 0);

    const legs = findItem(catalogue, ["cabinet legs"], 50);
    addLine("legs", "Cabinet legs (one set of four per floor-standing cabinet)", floorCabinetCount, "set of 4", legs.price, "hardware");

    const glassDoorCount = allCabinets.reduce(
      (sum, cabinet) => sum + cabinet.glassDoors * cabinet.quantity,
      0
    );

    const glassShelfCount = allCabinets.reduce(
      (sum, cabinet) => sum + cabinet.glassShelves * cabinet.quantity,
      0
    );

    if (glassDoorCount > 0) {
      // Glass stock is 40 x 280 cm. Each door panel is split into pieces no
      // taller than 240 cm, then packed against the actual stock dimensions.
      const glass = findItem(catalogue, ["glass 40", "40x280", "40 x 280"], 350);
      const glassParts: Panel[] = [];
      for (const cabinet of allCabinets) {
        if (cabinet.glassDoors <= 0 || cabinet.woodenDoors + cabinet.glassDoors <= 0) continue;
        const doorWidth = cabinet.width / (cabinet.woodenDoors + cabinet.glassDoors);
        for (let door = 0; door < cabinet.glassDoors * cabinet.quantity; door++) {
          let remainingWidth = doorWidth;
          while (remainingWidth > 0) {
            const partWidth = Math.min(40, remainingWidth);
            let remainingHeight = cabinet.height;
            while (remainingHeight > 0) {
              const partHeight = Math.min(280, remainingHeight);
              const part = makePanel(
                "Glass door panel section", partWidth, partHeight, 0,
                "Clear", "Glass", 1, cabinet.id
              );
              if (part) glassParts.push(part);
              remainingHeight -= partHeight;
            }
            remainingWidth -= partWidth;
          }
        }
      }
      const glassPacking = packPanels(glassParts, 40, 280);
      addLine(
        "glass-doors",
        "Glass for cabinet doors (40 x 280 cm stock; cut and nested by panel size)",
        glassPacking.sheets,
        "40 x 280 cm sheet",
        glass.price,
        "glass"
      );

      const profile = findItem(catalogue, ["glass profile with handle 3m"], 260);
      // Frame the cabinet perimeter once per glass-fronted cabinet, not each door.
      const profileLength = allCabinets.reduce((sum, cabinet) => {
        if (cabinet.glassDoors <= 0) return sum;
        return sum + 2 * (cabinet.width + cabinet.height) * cabinet.quantity;
      }, 0);
      addLine(
        "glass-profile",
        "Glass cabinet perimeter frame profile",
        Math.ceil(profileLength / 300),
        "3m length",
        profile.price,
        "glass-profile"
      );

      const glassCabinetCount = allCabinets.reduce(
        (sum, cabinet) => sum + (cabinet.glassDoors > 0 ? cabinet.quantity : 0),
        0
      );
      const glassLedItem = catalogue.find((item) => {
        const name = item.material_name.toLowerCase();
        return (name.includes("light strip") || name.includes("led strip")) &&
          !name.includes("case") && !name.includes("profile");
      });
      addLine(
        "glass-led",
        "LED lighting for glass-fronted cabinets",
        glassCabinetCount,
        glassLedItem?.unit || "strip",
        Number(glassLedItem?.unit_price ?? 75),
        "hardware"
      );
    }

    // Optional additional LED strip lighting for locations outside glass cabinets.
    if (additionalLedLength > 0 && additionalLedItemId) {
      const selectedLed = ledStripItems.find((item) => item.id === additionalLedItemId);
      if (selectedLed) {
        const unitText = `${selectedLed.unit || ""} ${selectedLed.dimensions || ""} ${selectedLed.description || ""}`.toLowerCase();
        const unitMatch = unitText.match(/(\d+(?:\.\d+)?)\s*(?:m|metre|meter)(?:s|re)?\b/);
        const unitLength = unitMatch ? Math.max(0.01, Number(unitMatch[1])) : 1;
        const stripUnits = Math.ceil(additionalLedLength / unitLength);
        addLine(
          "additional-led-strip",
          `Additional LED strip lighting (${additionalLedLength}m required; ${unitLength}m per catalogue unit)`,
          stripUnits,
          selectedLed.unit || "unit",
          Number(selectedLed.unit_price || 0),
          "hardware"
        );
      }
    }

    if (glassShelfCount > 0) {
      const glass = findItem(catalogue, ["glass 40", "40x280", "40 x 280"], 350);
      const glassShelfArea = allCabinets.reduce(
        (sum, cabinet) =>
          sum +
          (cabinet.width * cabinet.depth * cabinet.glassShelves * cabinet.quantity) /
            10000,
        0
      );

      addLine(
        "glass-shelves",
        "Tempered glass shelves",
        Number((glassShelfArea / ((40 * 280) / 10000)).toFixed(2)),
        "sheet equivalent",
        glass.price,
        "glass"
      );
    }

    if (isWardrobe) {
      const handles = findItem(catalogue, ["wardrobe handle", "handle pair"], 40);
      const handleDoors = woodenDoorCount;
      addLine("wardrobe-handles", "Wardrobe handles", handleDoors, "pair", handles.price, "hardware");
    }

    selectedAccessories.forEach((selection) => {
      const item = catalogue.find((entry) => entry.id === selection.id);
      if (!item) return;

      addLine(
        `accessory-${item.id}`,
        item.material_name,
        selection.quantity,
        item.unit,
        Number(item.unit_price || 0),
        "accessory"
      );
    });

    const mainProjectCost = lines
      .filter((line) => line.group !== "accessory")
      .reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);

    const accessoryTotal = lines
      .filter((line) => line.group === "accessory")
      .reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);

    const labourTotal = Math.max(0, labour);
    const transportTotal = Math.max(0, transport);
    const serviceTotal = Math.max(0, otherService);

    const projectSubtotal = mainProjectCost + accessoryTotal;
    const markup = projectSubtotal * (markupPercent / 100);
    const beforeDiscount = projectSubtotal + markup;
    const discount = beforeDiscount * (discountPercent / 100);
    const expensesAfterDiscount = labourTotal + transportTotal + serviceTotal;
    const grandTotal = beforeDiscount - discount + expensesAfterDiscount;

    return {
      lines,
      mainProjectCost,
      accessoryTotal,
      labourTotal,
      transportTotal,
      serviceTotal,
      markup,
      discount,
      grandTotal,
      projectSubtotal,
      expensesAfterDiscount,
      preMarkup: projectSubtotal,
    };
  }, [
    boardGroups,
    catalogue,
    allCabinets,
    selectedAccessories,
    labour,
    transport,
    otherService,
    additionalLedItemId,
    additionalLedLength,
    ledStripItems,
    markupPercent,
    discountPercent,
    isKitchen,
    isWardrobe,
  ]);

  const accessories = useMemo(
    () =>
      catalogue.filter((item) =>
        ["accessory", "accessories"].includes(item.item_type.toLowerCase()) ||
        item.category.toLowerCase().includes("accessor")
      ),
    [catalogue]
  );

  const updateWall = (wallId: string, updates: Partial<Wall>) => {
    setWalls((current) =>
      current.map((wall) =>
        wall.id === wallId ? { ...wall, ...updates } : wall
      )
    );
  };

  const updateCabinet = (
    wallId: string,
    cabinetId: string,
    updates: Partial<Cabinet>
  ) => {
    setWalls((current) =>
      current.map((wall) =>
        wall.id === wallId
          ? {
              ...wall,
              cabinets: wall.cabinets.map((cabinet) =>
                cabinet.id === cabinetId
                  ? { ...cabinet, ...updates }
                  : cabinet
              ),
            }
          : wall
      )
    );
  };

  const updateIslandCabinet = (
    cabinetId: string,
    updates: Partial<Cabinet>
  ) => {
    setIslandCabinets((current) =>
      current.map((cabinet) =>
        cabinet.id === cabinetId ? { ...cabinet, ...updates } : cabinet
      )
    );
  };

  const addCabinetToWall = (wallId: string, type: CabinetType) => {
    setWalls((current) =>
      current.map((wall) =>
        wall.id === wallId
          ? { ...wall, cabinets: [...wall.cabinets, defaultCabinet(type)] }
          : wall
      )
    );
  };

  const addIslandCabinet = (type: CabinetType) => {
    setIslandCabinets((current) => [...current, defaultCabinet(type)]);
  };

  const removeCabinet = (wallId: string, cabinetId: string) => {
    setWalls((current) =>
      current.map((wall) =>
        wall.id === wallId
          ? {
              ...wall,
              cabinets: wall.cabinets.filter((cabinet) => cabinet.id !== cabinetId),
            }
          : wall
      )
    );
  };

  const removeIslandCabinet = (cabinetId: string) => {
    setIslandCabinets((current) =>
      current.filter((cabinet) => cabinet.id !== cabinetId)
    );
  };

  const addWall = () => {
    setWalls((current) => [
      ...current,
      defaultWall(`Wall ${current.length + 1}`),
    ]);
  };

  const setAccessoryQuantity = (id: string, quantity: number) => {
    setSelectedAccessories((current) => {
      const existing = current.find((item) => item.id === id);

      if (quantity <= 0) {
        return current.filter((item) => item.id !== id);
      }

      if (existing) {
        return current.map((item) =>
          item.id === id ? { ...item, quantity } : item
        );
      }

      return [...current, { id, quantity }];
    });
  };

  const makeQuotationData = (): KBXQuotationData => {
    const quotationLines: KBXQuotationLine[] = costing.lines.map((line) => ({
      id: line.id,
      description: line.description,
      quantity: line.quantity,
      unit: line.unit,
      unitPrice: line.unitPrice,
      group: line.group,
      dimensions: line.dimensions,
    }));

    // Customer PDF separates the project cost, accessories and markup, then
    // places labour/expenses after the project discount. Glass/worktop already
    // exist within costing.mainProjectCost and are not duplicated here.
    const customerLines: KBXQuotationLine[] = [
      {
        id: "customer-project",
        description: "Materials, fabrication and hardware",
        quantity: 1,
        unit: "project",
        unitPrice: costing.mainProjectCost,
        group: "material",
      },
      {
        id: "customer-accessories",
        description: "Selected accessories",
        quantity: 1,
        unit: "project",
        unitPrice: costing.accessoryTotal,
        group: "accessory",
      },
      {
        id: "customer-markup",
        description: "Project markup",
        quantity: 1,
        unit: "project",
        unitPrice: costing.markup,
        group: "markup",
      },
      {
        id: "customer-labour",
        description: "Labour and installation",
        quantity: 1,
        unit: "service",
        unitPrice: costing.labourTotal,
        group: "service",
      },
      {
        id: "customer-transport",
        description: "Transport",
        quantity: 1,
        unit: "service",
        unitPrice: costing.transportTotal,
        group: "service",
      },
      {
        id: "customer-other-services",
        description: "Other services and expenses",
        quantity: 1,
        unit: "service",
        unitPrice: costing.serviceTotal,
        group: "service",
      },
    ].filter((line) => line.unitPrice > 0);

    return {
      quotationNumber,
      issueDate: new Date().toLocaleDateString("en-GB"),
      clientName,
      clientPhone,
      clientEmail,
      projectName,
      projectType,
      projectLocation,
      preparedBy,
      lines: customerLines,
      mainProjectCost: costing.mainProjectCost,
      markup: costing.markup,
      discount: costing.discount,
      accessoryTotal: costing.accessoryTotal,
      grandTotal: costing.grandTotal,
      labourTotal: costing.labourTotal,
      transportTotal: costing.transportTotal,
      notes,
      commencement,
      duration,
    };
  };

  const handleInternalPdf = async () => {
    setBusy(true);
    setMessage("");

    try {
      await generateInternalCostingPdf({
        ...makeQuotationData(),
        lines: costing.lines,
        mainProjectCost: costing.mainProjectCost,
        markup: costing.markup,
        discount: costing.discount,
        accessoryTotal: costing.accessoryTotal,
        grandTotal: costing.grandTotal,
      });
      setMessage("Internal costing PDF generated.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to generate PDF."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCustomerPdf = async () => {
    if (!clientName.trim()) {
      setMessage("Enter the client name before generating the quotation.");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      await generateCustomerQuotationPdf(makeQuotationData());
      setMessage("Customer quotation generated.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to generate PDF."
      );
    } finally {
      setBusy(false);
    }
  };

  const tabs = [
    { id: "project", label: "Project" },
    { id: "layout", label: "Wall layout" },
    { id: "construction", label: "Cabinet construction" },
    { id: "materials", label: "Materials & accessories" },
    { id: "costing", label: "Internal costing" },
    { id: "quotation", label: "Quotation" },
  ] as const;

  const tabClass = (active: boolean) =>
    `whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition ${
      active
        ? "border-red-800 text-red-800"
        : "border-transparent text-gray-500 hover:text-gray-900"
    }`;

  const renderCabinet = (
    cabinet: Cabinet,
    onUpdate: (updates: Partial<Cabinet>) => void,
    onRemove: () => void
  ) => (
    <div
      key={cabinet.id}
      className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h4 className="font-bold text-gray-900">
            {cabinet.type} cabinet
          </h4>
          <p className="text-xs text-gray-500">
            {cabinet.type === "BC"
              ? "Base cabinet"
              : cabinet.type === "DC"
                ? "Drawer cabinet"
                : cabinet.type === "WC"
                  ? "Upper cabinet"
                  : cabinet.type === "TC"
                    ? "Tall cabinet"
                    : "Loft cabinet"}
          </p>
        </div>

        <button
          type="button"
          onClick={onRemove}
          className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
        >
          Remove
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Width (cm)", key: "width", min: 1 },
          { label: "Height (cm)", key: "height", min: 1 },
          { label: "Depth (cm)", key: "depth", min: 1 },
          { label: "Quantity", key: "quantity", min: 1 },
        ].map((field) => (
          <label key={field.key}>
            <span className={labelClass()}>{field.label}</span>
            <input
              className={inputClass()}
              type="number"
              min={field.min}
              value={cabinet[field.key as keyof Cabinet] as number}
              onChange={(event) =>
                onUpdate({
                  [field.key]: Math.max(
                    field.min,
                    numberValue(event.target.value, field.min)
                  ),
                })
              }
            />
          </label>
        ))}

        {cabinet.type !== "DC" && (
          <>
            <label>
              <span className={labelClass()}>Wooden doors</span>
              <input
                className={inputClass()}
                type="number"
                min="0"
                value={cabinet.woodenDoors}
                onChange={(event) =>
                  onUpdate({ woodenDoors: Math.max(0, numberValue(event.target.value)) })
                }
              />
            </label>
            <label>
              <span className={labelClass()}>Glass doors</span>
              <input
                className={inputClass()}
                type="number"
                min="0"
                value={cabinet.glassDoors}
                onChange={(event) =>
                  onUpdate({ glassDoors: Math.max(0, numberValue(event.target.value)) })
                }
              />
            </label>
          </>
        )}

        <label>
          <span className={labelClass()}>Drawers</span>
          <input
            className={inputClass()}
            type="number"
            min="0"
            value={cabinet.drawers}
            onChange={(event) =>
              onUpdate({
                drawers: Math.max(0, numberValue(event.target.value)),
              })
            }
          />
        </label>

        <label>
          <span className={labelClass()}>Board shelves</span>
          <input
            className={inputClass()}
            type="number"
            min="0"
            value={cabinet.shelves}
            onChange={(event) =>
              onUpdate({
                shelves: Math.max(0, numberValue(event.target.value)),
              })
            }
          />
        </label>

        <label>
          <span className={labelClass()}>Glass shelves</span>
          <input
            className={inputClass()}
            type="number"
            min="0"
            value={cabinet.glassShelves}
            onChange={(event) =>
              onUpdate({
                glassShelves: Math.max(0, numberValue(event.target.value)),
              })
            }
          />
        </label>

        <label>
          <span className={labelClass()}>Carcass colour</span>
          <input
            className={inputClass()}
            value={cabinet.carcassColour}
            onChange={(event) =>
              onUpdate({ carcassColour: event.target.value })
            }
            placeholder="White"
          />
        </label>

        <label>
          <span className={labelClass()}>Door colour</span>
          <input
            className={inputClass()}
            value={cabinet.doorColour}
            onChange={(event) => onUpdate({ doorColour: event.target.value })}
            placeholder="White"
          />
        </label>
        <label>
          <span className={labelClass()}>Carcass board (18mm)</span>
          <select className={inputClass()} value={cabinet.carcassMaterialId || boardMaterials18[0]?.id || ""} onChange={(event) => onUpdate({ carcassMaterialId: event.target.value })}>
            {boardMaterials18.length === 0 && <option value="">No 18mm boards in catalogue</option>}
            {boardMaterials18.map((item) => <option key={item.id} value={item.id}>{item.material_name} — {money(Number(item.unit_price || 0))}</option>)}
          </select>
        </label>
        <label>
          <span className={labelClass()}>Door / drawer-front board (18mm)</span>
          <select className={inputClass()} value={cabinet.doorMaterialId || boardMaterials18[0]?.id || ""} onChange={(event) => onUpdate({ doorMaterialId: event.target.value })}>
            {boardMaterials18.length === 0 && <option value="">No 18mm boards in catalogue</option>}
            {boardMaterials18.map((item) => <option key={item.id} value={item.id}>{item.material_name} — {money(Number(item.unit_price || 0))}</option>)}
          </select>
        </label>
        <label>
          <span className={labelClass()}>Back panel (4mm)</span>
          <select className={inputClass()} value={cabinet.backMaterialId || backMaterials4[0]?.id || ""} onChange={(event) => onUpdate({ backMaterialId: event.target.value })}>
            {backMaterials4.length === 0 && <option value="">No 4mm back panels in catalogue</option>}
            {backMaterials4.map((item) => <option key={item.id} value={item.id}>{item.material_name} — {money(Number(item.unit_price || 0))}</option>)}
          </select>
        </label>
      </div>

      <p className="mt-3 text-xs text-gray-500">
        {cabinet.type === "DC"
          ? "Drawer cabinet: no ordinary cabinet doors. Drawer fronts and drawer boxes are calculated separately."
          : "Wooden door material is reduced automatically when glass doors are selected."}
      </p>
    </div>
  );

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-6 text-gray-900 md:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-800">
              KBX Spatial Atelier
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight md:text-3xl">
              Pricing & Quotations
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Project-specific construction calculations and quotation management.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadCatalogue()}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-gray-100"
            >
              Refresh catalogue
            </button>
            <div className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white">
              {projectType}
            </div>
          </div>
        </div>

        <div className="mb-6 overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <nav className="flex min-w-max">
            {tabs.map((tab) => (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={tabClass(activeTab === tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {message && (
          <div className="mb-4 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm">
            {message}
          </div>
        )}

        {!catalogueLoading && (boardMaterials18.length === 0 || backMaterials4.length === 0) && (
          <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Board pricing needs active catalogue entries for 18mm chipboard/laminated boards and a 4mm back panel. Missing board types will currently calculate at GH₵0 until added to the catalogue.
          </div>
        )}

        {catalogueError && (
          <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Catalogue could not be loaded: {catalogueError}
            <p className="mt-1 text-xs">
              You can still review the layout, but catalogue-based prices may be zero.
            </p>
          </div>
        )}

        {activeTab === "project" && (
          <section className="space-y-6">
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">Project information</h2>

              <div className="grid gap-4 md:grid-cols-3">
                <label>
                  <span className={labelClass()}>Project type</span>
                  <select
                    className={inputClass()}
                    value={projectType}
                    onChange={(event) =>
                      setProjectType(event.target.value as ProjectType)
                    }
                  >
                    <option>Kitchen</option>
                    <option>Wardrobe</option>
                    <option>TV Unit</option>
                    <option>Bed</option>
                    <option>Full Interior</option>
                  </select>
                </label>

                <label>
                  <span className={labelClass()}>Quotation number</span>
                  <input
                    className={inputClass()}
                    value={quotationNumber}
                    onChange={(event) => setQuotationNumber(event.target.value)}
                  />
                </label>

                <label>
                  <span className={labelClass()}>Prepared by</span>
                  <input
                    className={inputClass()}
                    value={preparedBy}
                    onChange={(event) => setPreparedBy(event.target.value)}
                  />
                </label>

                <label>
                  <span className={labelClass()}>Client name</span>
                  <input
                    className={inputClass()}
                    value={clientName}
                    onChange={(event) => setClientName(event.target.value)}
                  />
                </label>

                <label>
                  <span className={labelClass()}>Client phone</span>
                  <input
                    className={inputClass()}
                    value={clientPhone}
                    onChange={(event) => setClientPhone(event.target.value)}
                  />
                </label>

                <label>
                  <span className={labelClass()}>Client email</span>
                  <input
                    className={inputClass()}
                    value={clientEmail}
                    onChange={(event) => setClientEmail(event.target.value)}
                  />
                </label>

                <label>
                  <span className={labelClass()}>Project name</span>
                  <input
                    className={inputClass()}
                    value={projectName}
                    onChange={(event) => setProjectName(event.target.value)}
                  />
                </label>

                <label>
                  <span className={labelClass()}>Project location</span>
                  <input
                    className={inputClass()}
                    value={projectLocation}
                    onChange={(event) => setProjectLocation(event.target.value)}
                  />
                </label>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h3 className="font-bold">Project calculation mode</h3>
              <p className="mt-1 text-sm text-gray-500">
                Select the project type to organise the appropriate fabrication workflow.
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {(["Kitchen", "Wardrobe", "TV Unit", "Bed", "Full Interior"] as ProjectType[]).map(
                  (type) => (
                    <button
                      type="button"
                      key={type}
                      onClick={() => setProjectType(type)}
                      className={`rounded-xl border p-4 text-left text-sm font-semibold ${
                        projectType === type
                          ? "border-red-800 bg-red-50 text-red-900"
                          : "border-gray-200 hover:border-gray-400"
                      }`}
                    >
                      {type}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setActiveTab("layout")}
                className="rounded-lg bg-red-900 px-5 py-3 text-sm font-semibold text-white hover:bg-red-800"
              >
                Continue to dimensions
              </button>
            </div>
          </section>
        )}

        {activeTab === "layout" && (
          <section className="space-y-6">
            {isKitchen || isWardrobe || isTV || projectType === "Full Interior" ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">Wall measurements and divisions</h2>
                    <p className="text-sm text-gray-500">
                      Enter each wall length, then divide it into cabinet widths.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addWall}
                    className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white"
                  >
                    + Add wall
                  </button>
                </div>

                {walls.map((wall) => {
                  const floorUsed = wall.cabinets
                    .filter((cabinet) => cabinet.type === "BC" || cabinet.type === "DC" || cabinet.type === "TC")
                    .reduce((sum, cabinet) => sum + cabinet.width * cabinet.quantity, 0);
                  const tallWidth = wall.cabinets
                    .filter((cabinet) => cabinet.type === "TC")
                    .reduce((sum, cabinet) => sum + cabinet.width * cabinet.quantity, 0);
                  const upperUsed = wall.cabinets
                    .filter((cabinet) => cabinet.type === "WC" || cabinet.type === "Loft")
                    .reduce((sum, cabinet) => sum + cabinet.width * cabinet.quantity, 0);
                  const upperAllocation = Math.max(0, wall.length - tallWidth);
                  const floorRemaining = wall.length - floorUsed;
                  const upperRemaining = upperAllocation - upperUsed;

                  return (
                    <div
                      key={wall.id}
                      className="rounded-xl border border-gray-200 bg-white p-5"
                    >
                      <div className="mb-4 grid gap-3 md:grid-cols-3">
                        <label>
                          <span className={labelClass()}>Wall name</span>
                          <input
                            className={inputClass()}
                            value={wall.name}
                            onChange={(event) =>
                              updateWall(wall.id, { name: event.target.value })
                            }
                          />
                        </label>
                        <label>
                          <span className={labelClass()}>Total wall length (cm)</span>
                          <input
                            className={inputClass()}
                            type="number"
                            min="1"
                            value={wall.length}
                            onChange={(event) =>
                              updateWall(wall.id, {
                                length: Math.max(1, numberValue(event.target.value, 1)),
                              })
                            }
                          />
                        </label>
                        <label>
                          <span className={labelClass()}>Wall height (cm)</span>
                          <input
                            className={inputClass()}
                            type="number"
                            min="1"
                            value={wall.height}
                            onChange={(event) =>
                              updateWall(wall.id, {
                                height: Math.max(1, numberValue(event.target.value, 1)),
                              })
                            }
                          />
                        </label>
                      </div>

                      <div className="mb-4 grid gap-3 rounded-lg bg-gray-50 p-3 text-center md:grid-cols-2">
                        <div className="rounded-lg bg-white p-3">
                          <p className="text-xs font-semibold text-gray-500">Floor-level allocation (BC + DC + TC)</p>
                          <p className="font-bold">{floorUsed} / {wall.length} cm used</p>
                          <p className={`text-sm font-semibold ${floorRemaining < 0 ? "text-red-700" : "text-green-700"}`}>Remaining: {floorRemaining} cm</p>
                        </div>
                        <div className="rounded-lg bg-white p-3">
                          <p className="text-xs font-semibold text-gray-500">Upper-level allocation (WC + Loft)</p>
                          <p className="font-bold">{upperUsed} / {upperAllocation} cm used</p>
                          <p className={`text-sm font-semibold ${upperRemaining < 0 ? "text-red-700" : "text-green-700"}`}>Remaining: {upperRemaining} cm</p>
                          <p className="text-xs text-gray-500">Upper allocation excludes {tallWidth} cm occupied by TC.</p>
                        </div>
                      </div>
                      {(floorRemaining < 0 || upperRemaining < 0) && (
                        <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
                          {floorRemaining < 0 ? `Floor-level cabinets exceed the wall by ${Math.abs(floorRemaining)} cm. ` : ""}
                          {upperRemaining < 0 ? `WC/Loft exceed the upper allocation by ${Math.abs(upperRemaining)} cm.` : ""}
                          Reduce the relevant cabinet widths or quantities.
                        </p>
                      )}

                      <div className="space-y-3">
                        {wall.cabinets.map((cabinet) =>
                          renderCabinet(
                            cabinet,
                            (updates) =>
                              updateCabinet(wall.id, cabinet.id, updates),
                            () => removeCabinet(wall.id, cabinet.id)
                          )
                        )}
                      </div>

                      {floorRemaining > 0 && (
                        <div className="mt-4 rounded-lg border border-dashed border-gray-300 bg-gray-50 p-3">
                          <p className="text-sm font-semibold">
                            Remaining floor-level width: {floorRemaining} cm
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            This width can be used as a filler or allocated to another cabinet.
                            A remaining floor-level width of 60 cm or less may be configured as a single-door cabinet.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              const cabinet = defaultCabinet("BC");
                              cabinet.width = floorRemaining;
                              cabinet.height = wall.height;
                              cabinet.woodenDoors = floorRemaining <= 60 ? 1 : 2;
                              setWalls((current) =>
                                current.map((item) =>
                                  item.id === wall.id
                                    ? { ...item, cabinets: [...item.cabinets, cabinet] }
                                    : item
                                )
                              );
                            }}
                            className="mt-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold hover:bg-gray-100"
                          >
                            Use remaining width as BC cabinet
                          </button>
                        </div>
                      )}

                      <div className="mt-4 flex flex-wrap gap-2">
                        {(["BC", "DC", "WC", "TC", "Loft"] as CabinetType[]).map(
                          (type) => (
                            <button
                              type="button"
                              key={type}
                              onClick={() => addCabinetToWall(wall.id, type)}
                              className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold hover:bg-gray-50"
                            >
                              + {type}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}

                {isKitchen && (
                  <div className="rounded-xl border border-gray-200 bg-white p-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-bold">Kitchen island</h3>
                        <p className="text-sm text-gray-500">
                          Add island cabinets to the kitchen calculation.
                        </p>
                      </div>
                      <label className="flex items-center gap-2 text-sm font-semibold">
                        <input
                          type="checkbox"
                          checked={island}
                          onChange={(event) => setIsland(event.target.checked)}
                        />
                        Include island
                      </label>
                    </div>

                    {island && (
                      <div className="mt-4 space-y-3">
                        {islandCabinets.map((cabinet) =>
                          renderCabinet(
                            cabinet,
                            (updates) => updateIslandCabinet(cabinet.id, updates),
                            () => removeIslandCabinet(cabinet.id)
                          )
                        )}
                        <div className="flex flex-wrap gap-2">
                          {(["BC", "DC", "WC", "TC", "Loft"] as CabinetType[]).map(
                            (type) => (
                              <button
                                type="button"
                                key={type}
                                onClick={() => addIslandCabinet(type)}
                                className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold"
                              >
                                + Island {type}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-xl border border-gray-200 bg-white p-6">
                <h2 className="font-bold">{projectType} dimensions</h2>
                <p className="mt-2 text-sm text-gray-500">
                  This project type needs its own fabrication specification. The general cabinet layout is not applied automatically.
                  Use the construction tab to review the current component schedule.
                </p>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setActiveTab("construction")}
                className="rounded-lg bg-red-900 px-5 py-3 text-sm font-semibold text-white"
              >
                Review construction
              </button>
            </div>
          </section>
        )}

        {activeTab === "construction" && (
          <section className="space-y-5">
            <div>
              <h2 className="text-lg font-bold">Cabinet construction schedule</h2>
              <p className="mt-1 text-sm text-gray-500">
                Panel sizes are calculated from cabinet dimensions. Current defaults: 18mm carcass and fronts, 4mm back panels.
              </p>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border bg-white p-4">
                <p className="text-xs text-gray-500">Cabinet units</p>
                <p className="mt-1 text-2xl font-bold">{allCabinets.reduce((sum, cabinet) => sum + cabinet.quantity, 0)}</p>
              </div>
              <div className="rounded-xl border bg-white p-4">
                <p className="text-xs text-gray-500">Calculated panel pieces</p>
                <p className="mt-1 text-2xl font-bold">{panels.reduce((sum, panel) => sum + panel.quantity, 0)}</p>
              </div>
              <div className="rounded-xl border bg-white p-4">
                <p className="text-xs text-gray-500">Board groups</p>
                <p className="mt-1 text-2xl font-bold">{boardGroups.length}</p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="bg-gray-900 text-xs uppercase text-white">
                  <tr>
                    <th className="px-4 py-3">Component</th>
                    <th className="px-4 py-3">Colour</th>
                    <th className="px-4 py-3">Material</th>
                    <th className="px-4 py-3">Cut size (cm)</th>
                    <th className="px-4 py-3">Thickness</th>
                    <th className="px-4 py-3 text-right">Pieces</th>
                  </tr>
                </thead>
                <tbody>
                  {panels.map((panel, index) => (
                    <tr key={`${panel.cabinetId}-${index}`} className="border-t">
                      <td className="px-4 py-3 font-medium">{panel.description}</td>
                      <td className="px-4 py-3">{panel.colour}</td>
                      <td className="px-4 py-3">{panel.material}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {panel.width.toFixed(1)} × {panel.height.toFixed(1)}
                      </td>
                      <td className="px-4 py-3">{panel.thickness} cm</td>
                      <td className="px-4 py-3 text-right font-semibold">{panel.quantity}</td>
                    </tr>
                  ))}
                  {panels.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                        Add cabinets to generate a component schedule.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setActiveTab("materials")}
                className="rounded-lg bg-red-900 px-5 py-3 text-sm font-semibold text-white"
              >
                Continue to materials
              </button>
            </div>
          </section>
        )}

        {activeTab === "materials" && (
          <section className="space-y-6">
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">Board consumption and sheet estimates</h2>
                  <p className="text-sm text-gray-500">
                    Panels are grouped by material, thickness and colour before packing.
                  </p>
                </div>
                <span className="text-xs text-gray-500">
                  {catalogueLoading ? "Loading catalogue…" : `${catalogue.length} active catalogue items`}
                </span>
              </div>

              <div className="mt-4 space-y-4">
                {boardGroups.map((group) => (
                  <div key={group.key} className="rounded-lg border border-gray-200 p-4">
                    <div className="flex flex-wrap justify-between gap-3">
                      <div>
                        <h3 className="font-bold">
                          {group.material} · {group.colour} · {group.thickness}mm
                        </h3>
                        <p className="text-xs text-gray-500">
                          Sheet: {group.boardSize.width.toFixed(1)} × {group.boardSize.height.toFixed(1)} cm
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-gray-500">Estimated sheets</p>
                        <p className="text-xl font-bold">{group.packing.sheets}</p>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                      <div className="rounded-lg bg-gray-50 p-3">
                        <p className="text-xs text-gray-500">Sheet price</p>
                        <p className="font-bold">{money(group.price)}</p>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-3">
                        <p className="text-xs text-gray-500">Sheet cost</p>
                        <p className="font-bold">{money(group.price * group.packing.sheets)}</p>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-3">
                        <p className="text-xs text-gray-500">Panel area</p>
                        <p className="font-bold">
                          {(group.packing.usedArea / 10000).toFixed(2)} m²
                        </p>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-3">
                        <p className="text-xs text-gray-500">Unplaced pieces</p>
                        <p className={`font-bold ${group.packing.unplaced.length ? "text-red-700" : "text-green-700"}`}>
                          {group.packing.unplaced.length}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}

                {boardGroups.length === 0 && (
                  <p className="text-sm text-gray-500">No board panels to calculate yet.</p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="text-lg font-bold">Accessories catalogue</h2>
              <p className="mt-1 text-sm text-gray-500">
                Prices and units are loaded from your existing Supabase catalogue.
              </p>

              {catalogueLoading ? (
                <p className="mt-4 text-sm text-gray-500">Loading catalogue…</p>
              ) : accessories.length === 0 ? (
                <p className="mt-4 rounded-lg bg-gray-50 p-4 text-sm text-gray-500">
                  No active accessories were returned. Add accessories through your existing catalogue management page.
                </p>
              ) : (
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {accessories.map((item) => {
                    const selected = selectedAccessories.find(
                      (entry) => entry.id === item.id
                    );

                    return (
                      <div key={item.id} className="flex items-center gap-3 rounded-lg border p-3">
                        {item.signed_image_url ? (
                          <img
                            src={item.signed_image_url}
                            alt={item.material_name}
                            className="h-14 w-14 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-gray-100 text-xs text-gray-400">
                            KBX
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{item.material_name}</p>
                          <p className="text-xs text-gray-500">
                            {money(item.unit_price)} / {item.unit}
                          </p>
                        </div>
                        <input
                          type="number"
                          min="0"
                          aria-label={`Quantity for ${item.material_name}`}
                          className="w-20 rounded-lg border border-gray-300 px-2 py-2 text-sm"
                          value={selected?.quantity ?? 0}
                          onChange={(event) =>
                            setAccessoryQuantity(
                              item.id,
                              Math.max(0, numberValue(event.target.value))
                            )
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {isKitchen && (
              <div className="rounded-xl border border-gray-200 bg-white p-5">
                <h2 className="font-bold">Kitchen-specific calculations</h2>
                <p className="mt-1 text-sm text-gray-500">
                  BC/DC contribute to worktop and L/U profile calculations; BC/DC/TC contribute to skirting and floor-leg calculations.
                </p>
                <div className="mt-3 grid gap-3 md:grid-cols-3">
                  <div className="rounded-lg bg-gray-50 p-3">
                    <p className="text-xs text-gray-500">Base / drawer cabinet run</p>
                    <p className="font-bold">
                      {allCabinets
                        .filter((cabinet) => cabinet.type === "BC" || cabinet.type === "DC")
                        .reduce((sum, cabinet) => sum + cabinet.width * cabinet.quantity, 0)} cm
                    </p>
                  </div>
                  <div className="rounded-lg bg-gray-50 p-3">
                    <p className="text-xs text-gray-500">Glass-door cabinets</p>
                    <p className="font-bold">
                      {allCabinets.reduce((sum, cabinet) => sum + cabinet.glassDoors * cabinet.quantity, 0)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-gray-50 p-3">
                    <p className="text-xs text-gray-500">Drawer count</p>
                    <p className="font-bold">
                      {allCabinets.reduce((sum, cabinet) => sum + cabinet.drawers * cabinet.quantity, 0)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setActiveTab("costing")}
                className="rounded-lg bg-red-900 px-5 py-3 text-sm font-semibold text-white"
              >
                Review costing
              </button>
            </div>
          </section>
        )}

        {activeTab === "costing" && (
          <section className="space-y-6">
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="text-lg font-bold">Project expenses and adjustments</h2>
              <p className="mt-1 text-sm text-gray-500">
                Enter labour, transport, additional services, markup and discount.
              </p>

              <div className="mt-5 rounded-lg border border-gray-200 bg-gray-50 p-4">
                <h3 className="font-semibold">Additional LED strip lighting</h3>
                <p className="mt-1 text-xs text-gray-500">
                  Use this for LED lighting in areas other than glass-fronted cabinets. Glass-cabinet LED is calculated automatically when glass doors are selected.
                </p>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <label>
                    <span className={labelClass()}>LED strip light from catalogue</span>
                    <select
                      className={inputClass()}
                      value={additionalLedItemId}
                      onChange={(event) => setAdditionalLedItemId(event.target.value)}
                    >
                      <option value="">Select LED strip light</option>
                      {ledStripItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.material_name} — {money(item.unit_price)} / {item.unit}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className={labelClass()}>Required LED length (metres)</span>
                    <input
                      className={inputClass()}
                      type="number"
                      min="0"
                      step="0.1"
                      value={additionalLedLength}
                      onChange={(event) => setAdditionalLedLength(Math.max(0, numberValue(event.target.value)))}
                    />
                  </label>
                </div>
                {additionalLedItemId && (
                  <p className="mt-2 text-xs text-gray-500">
                    Selected catalogue price is used. The calculator reads the stock length from the catalogue unit, dimensions or description; if no length is specified, it treats one catalogue unit as one metre.
                  </p>
                )}
                {ledStripItems.length === 0 && (
                  <p className="mt-2 text-xs text-amber-700">No active LED strip light item was found in the catalogue. Add or activate one in the materials catalogue first.</p>
                )}
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-3">
                <label>
                  <span className={labelClass()}>Labour / installation (GH₵)</span>
                  <input
                    className={inputClass()}
                    type="number"
                    min="0"
                    value={labour}
                    onChange={(event) => setLabour(Math.max(0, numberValue(event.target.value)))}
                  />
                </label>
                <label>
                  <span className={labelClass()}>Transport (GH₵)</span>
                  <input
                    className={inputClass()}
                    type="number"
                    min="0"
                    value={transport}
                    onChange={(event) => setTransport(Math.max(0, numberValue(event.target.value)))}
                  />
                </label>
                <label>
                  <span className={labelClass()}>Other services (GH₵)</span>
                  <input
                    className={inputClass()}
                    type="number"
                    min="0"
                    value={otherService}
                    onChange={(event) => setOtherService(Math.max(0, numberValue(event.target.value)))}
                  />
                </label>
                <label>
                  <span className={labelClass()}>Markup (%)</span>
                  <input
                    className={inputClass()}
                    type="number"
                    min="0"
                    value={markupPercent}
                    onChange={(event) => setMarkupPercent(Math.max(0, numberValue(event.target.value)))}
                  />
                </label>
                <label>
                  <span className={labelClass()}>Customer discount (%)</span>
                  <input
                    className={inputClass()}
                    type="number"
                    min="0"
                    max="100"
                    value={discountPercent}
                    onChange={(event) =>
                      setDiscountPercent(
                        Math.min(100, Math.max(0, numberValue(event.target.value)))
                      )
                    }
                  />
                </label>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <div className="border-b p-5">
                <h2 className="font-bold">Detailed internal costing</h2>
                <p className="mt-1 text-xs text-gray-500">
                  This breakdown is for KBX internal use.
                </p>
              </div>

              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-gray-900 text-xs uppercase text-white">
                  <tr>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Group</th>
                    <th className="px-4 py-3 text-right">Quantity</th>
                    <th className="px-4 py-3 text-right">Unit price</th>
                    <th className="px-4 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {costing.lines.map((line) => (
                    <tr key={line.id} className="border-t">
                      <td className="px-4 py-3 font-medium">{line.description}</td>
                      <td className="px-4 py-3 capitalize text-gray-500">{line.group}</td>
                      <td className="px-4 py-3 text-right">{line.quantity} {line.unit}</td>
                      <td className="px-4 py-3 text-right">{money(line.unitPrice)}</td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {money(line.quantity * line.unitPrice)}
                      </td>
                    </tr>
                  ))}
                  {costing.lines.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                        No costing lines have been generated.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="mb-4 font-bold">Cost summary</h2>
              <div className="space-y-3 text-sm">
                {[
                  ["Project materials, hardware and processing", costing.mainProjectCost],
                  ["Accessories", costing.accessoryTotal],
                  ["Markup (applied to project subtotal)", costing.markup],
                  ["Discount (applied before labour and expenses)", -costing.discount],
                  ["Labour / installation", costing.labourTotal],
                  ["Transport", costing.transportTotal],
                  ["Other services and expenses", costing.serviceTotal],
                ].map(([label, value]) => (
                  <div key={String(label)} className="flex justify-between gap-4">
                    <span className="text-gray-600">{label}</span>
                    <span className="font-semibold tabular-nums">
                      {money(Number(value))}
                    </span>
                  </div>
                ))}
                <div className="border-t pt-4">
                  <div className="flex items-center justify-between gap-4 text-lg font-bold">
                    <span>Final quotation value</span>
                    <span className="text-red-900">{money(costing.grandTotal)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleInternalPdf()}
                className="rounded-lg border border-gray-300 bg-white px-5 py-3 text-sm font-semibold disabled:opacity-50"
              >
                {busy ? "Generating…" : "Download internal costing PDF"}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("quotation")}
                className="rounded-lg bg-red-900 px-5 py-3 text-sm font-semibold text-white"
              >
                Prepare customer quotation
              </button>
            </div>
          </section>
        )}

        {activeTab === "quotation" && (
          <section className="space-y-6">
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="text-lg font-bold">Customer quotation</h2>
              <p className="mt-1 text-sm text-gray-500">
                Customer-facing pricing groups fabrication and installation costs. Internal board costs, hardware purchase costs and markup are not itemised.
              </p>

              <div className="mt-5 space-y-3">
                {[
                  { label: "Materials, fabrication and hardware", amount: costing.mainProjectCost },
                  { label: "Selected accessories", amount: costing.accessoryTotal },
                  { label: "Project markup", amount: costing.markup },
                  { label: `Discount (${discountPercent}%)`, amount: -costing.discount },
                  { label: "Labour and installation", amount: costing.labourTotal },
                  { label: "Transport", amount: costing.transportTotal },
                  { label: "Other services and expenses", amount: costing.serviceTotal },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex justify-between gap-4 border-b border-gray-100 pb-3"
                  >
                    <span className="text-sm text-gray-600">{row.label}</span>
                    <span className="font-semibold">{money(row.amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between gap-4 border-t pt-4 text-xl font-bold">
                  <span>Total quotation</span>
                  <span className="text-red-900">{money(costing.grandTotal)}</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h3 className="font-bold">Quotation notes and schedule</h3>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <label>
                  <span className={labelClass()}>Project commencement</span>
                  <input
                    className={inputClass()}
                    value={commencement}
                    onChange={(event) => setCommencement(event.target.value)}
                    placeholder="To be agreed"
                  />
                </label>
                <label>
                  <span className={labelClass()}>Project duration</span>
                  <input
                    className={inputClass()}
                    value={duration}
                    onChange={(event) => setDuration(event.target.value)}
                    placeholder="e.g. 3 weeks"
                  />
                </label>
                <label className="md:col-span-2">
                  <span className={labelClass()}>Additional notes</span>
                  <textarea
                    className={inputClass()}
                    rows={4}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Add project-specific terms, specifications or notes."
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleInternalPdf()}
                className="rounded-lg border border-gray-300 bg-white px-5 py-3 text-sm font-semibold disabled:opacity-50"
              >
                Internal costing PDF
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCustomerPdf()}
                className="rounded-lg bg-red-900 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Generating…" : "Generate customer quotation PDF"}
              </button>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
