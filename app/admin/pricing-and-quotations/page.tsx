
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  generateCustomerQuotationPdf,
  generateInternalCostingPdf,
  type KBXQuotationData,
  type KBXQuotationLine,
  type KBXQuotationSpace,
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

type Cabinet = {
  id: string;
  name: string;
  type: CabinetType;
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
};

type Space = {
  id: string;
  name: string;
  projectType: ProjectType;
  wallName: string;
  cabinets: Cabinet[];
  accessories: Record<string, number>;
  notes: string;
  includeWorktop: boolean;
  carcassMaterialId: string;
  doorMaterialId: string;
  backMaterialId: string;
};

type CostLine = KBXQuotationLine & {
  group: string;
};

type SpaceCalculation = {
  space: Space;
  lines: CostLine[];
  mainProjectCost: number;
  accessoryTotal: number;
  labourTotal: number;
  transportTotal: number;
  serviceTotal: number;
  markup: number;
  discount: number;
  subtotal: number;
  grandTotal: number;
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

const numberValue = (value: string | number | undefined, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const itemName = (item: CatalogueItem) =>
  item.material_name || item.name || "Unnamed material";

const itemPrice = (item: CatalogueItem) =>
  numberValue(item.unit_price ?? item.price);

const defaultCabinet = (
  type: CabinetType = "BC",
  space?: Space
): Cabinet => ({
  id: uid(),
  name: `${type} Cabinet`,
  type,
  width: 600,
  height: type === "BC" || type === "DC" ? 850 : 720,
  depth: type === "BC" || type === "DC" ? 600 : 350,
  quantity: 1,
  doors: type === "DC" ? 0 : 2,
  glassDoors: 0,
  drawers: type === "DC" ? 3 : 0,
  shelves: 1,
  materialId: space?.carcassMaterialId || "",
  doorMaterialId: space?.doorMaterialId || "",
  backMaterialId: space?.backMaterialId || "",
  drawerRail: "standard",
});

const defaultSpace = (name = "Kitchen"): Space => ({
  id: uid(),
  name,
  projectType: "Kitchen",
  wallName: "Wall 1",
  cabinets: [defaultCabinet("BC")],
  accessories: {},
  notes: "",
  includeWorktop: true,
  carcassMaterialId: "",
  doorMaterialId: "",
  backMaterialId: "",
});

const parseBoardDimensions = (dimensions?: string) => {
  if (!dimensions) return { width: 244, height: 122 };
  const normalized = dimensions.toLowerCase().replace(/×/g, "x");
  const feetMatch = normalized.match(/([\d.]+)\s*(?:ft|feet)?\s*x\s*([\d.]+)\s*(?:ft|feet)?/);
  if (feetMatch) {
    const a = Number(feetMatch[1]);
    const b = Number(feetMatch[2]);
    if (a <= 10 && b <= 10) return { width: a * 30.48, height: b * 30.48 };
    return { width: a, height: b };
  }
  const cmMatch = normalized.match(/([\d.]+)\s*cm\s*x\s*([\d.]+)\s*cm/);
  if (cmMatch) return { width: Number(cmMatch[1]), height: Number(cmMatch[2]) };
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

const findCatalogueItem = (
  catalogue: CatalogueItem[],
  terms: string[]
) =>
  catalogue.find((item) => {
    const name = itemName(item).toLowerCase();
    return terms.every((term) => name.includes(term.toLowerCase()));
  });

const getBoardItem = (
  catalogue: CatalogueItem[],
  id: string,
  fallbackTerms: string[]
) =>
  catalogue.find((item) => item.id === id) ||
  findCatalogueItem(catalogue, fallbackTerms);

function calculateSpace(
  space: Space,
  catalogue: CatalogueItem[],
  settings: {
    labour: number;
    transport: number;
    otherService: number;
    markupPercent: number;
    discountPercent: number;
    includeStone: boolean;
    additionalLedLength: number;
    ledItemId: string;
  }
): SpaceCalculation {
  const lines: CostLine[] = [];
  const activeCabinets = space.cabinets.filter(
    (cabinet) => cabinet.width > 0 && cabinet.quantity > 0
  );

  const carcassItem = getBoardItem(
    catalogue,
    space.carcassMaterialId,
    ["chipboard", "18mm"]
  );
  const doorItem = getBoardItem(
    catalogue,
    space.doorMaterialId,
    ["laminated", "18mm"]
  );
  const backItem = getBoardItem(
    catalogue,
    space.backMaterialId,
    ["back", "4mm"]
  );

  const boardTotals = new Map<
    string,
    { item: CatalogueItem; area: number; description: string }
  >();

  const addBoardArea = (
    item: CatalogueItem | undefined,
    area: number,
    description: string
  ) => {
    if (!item || area <= 0) return;
    const current = boardTotals.get(item.id) || {
      item,
      area: 0,
      description,
    };
    current.area += area;
    boardTotals.set(item.id, current);
  };

  let totalDoorCount = 0;
  let totalGlassDoorCount = 0;
  let totalDrawerCount = 0;
  let baseCabinetWidth = 0;
  let dcDrawerWidth = 0;
  let tcWidth = 0;
  let totalGlassArea = 0;
  let totalShelfGlassArea = 0;
  let totalCabinetLength = 0;
  let totalDoorHinges = 0;
  let totalDrawerPairs = 0;
  let totalShelfPins = 0;
  let totalLegSets = 0;
  let totalPushMechanisms = 0;
  let hasGlassCabinet = false;

  activeCabinets.forEach((cabinet) => {
    const quantity = Math.max(1, cabinet.quantity);
    const width = cabinet.width / 10;
    const height = cabinet.height / 10;
    const depth = cabinet.depth / 10;

    const carcass = getBoardItem(
      catalogue,
      cabinet.materialId || space.carcassMaterialId,
      ["chipboard", "18mm"]
    );
    const doors = getBoardItem(
      catalogue,
      cabinet.doorMaterialId || space.doorMaterialId,
      ["laminated", "18mm"]
    );
    const back = getBoardItem(
      catalogue,
      cabinet.backMaterialId || space.backMaterialId,
      ["back", "4mm"]
    );

    const sideArea = 2 * height * depth;
    const topBottomArea = 2 * width * depth;
    const shelfArea = Math.max(0, cabinet.shelves) * width * depth;
    const doorArea =
      Math.max(0, cabinet.doors) * (width / Math.max(1, cabinet.doors)) * height;
    const drawerFrontArea =
      Math.max(0, cabinet.drawers) * (width / Math.max(1, cabinet.drawers)) * 0.22;

    addBoardArea(
      carcass,
      (sideArea + topBottomArea + shelfArea) * quantity,
      "18mm carcass boards"
    );
    addBoardArea(
      doors,
      (doorArea + drawerFrontArea) * quantity,
      "18mm doors and drawer fronts"
    );
    addBoardArea(
      back,
      width * height * quantity,
      "4mm back panels"
    );

    const woodenDoors = Math.max(0, cabinet.doors);
    const glassDoors = Math.max(0, cabinet.glassDoors);
    const doorCount = (woodenDoors + glassDoors) * quantity;

    totalDoorCount += doorCount;
    totalGlassDoorCount += glassDoors * quantity;
    totalDrawerCount += cabinet.drawers * quantity;
    totalCabinetLength += cabinet.width * quantity;

    if (["BC", "DC"].includes(cabinet.type)) {
      baseCabinetWidth += cabinet.width * quantity;
    }
    if (cabinet.type === "DC") {
      dcDrawerWidth += cabinet.width * quantity;
    }
    if (cabinet.type === "TC") {
      tcWidth += cabinet.width * quantity;
    }

    if (cabinet.type === "BC" || cabinet.type === "DC") {
      totalLegSets += Math.ceil((quantity * 4) / 4);
    }

    if (cabinet.type === "DC") {
      totalDrawerPairs += cabinet.drawers * quantity;
    }

    totalShelfPins += cabinet.shelves * 4 * quantity;
    totalPushMechanisms += woodenDoors * quantity;

    if (glassDoors > 0) {
      hasGlassCabinet = true;
      totalGlassArea +=
        (glassDoors * (width / Math.max(1, glassDoors)) * height) / 10000 *
        quantity;
    }

    if (cabinet.type === "BC" || cabinet.type === "WC" || cabinet.type === "Loft") {
      totalDoorHinges += woodenDoors * quantity;
      totalDoorHinges += glassDoors * quantity;
    } else if (cabinet.type === "TC") {
      totalDoorHinges += woodenDoors * quantity * 2;
      totalDoorHinges += glassDoors * quantity * 2;
    }
  });

  // Board sheets are calculated from the selected board dimensions.
  let boardTotal = 0;
  boardTotals.forEach(({ item, area, description }) => {
    const dimensions = parseBoardDimensions(item.dimensions);
    const sheetArea = (dimensions.width * dimensions.height) / 10000;
    const sheets = sheetArea > 0 ? Math.ceil((area * 1.15) / sheetArea) : 0;
    const total = sheets * itemPrice(item);
    boardTotal += total;
    lines.push(
      makeLine(
        `${description} – ${itemName(item)}`,
        sheets,
        "sheet(s)",
        itemPrice(item),
        "materials",
        `${dimensions.width} × ${dimensions.height} cm`
      )
    );
  });

  const cuttingRate = 20;
  const groovingRate = 10;
  const edgingRate = 8;

  const totalSheets = lines
    .filter((line) => line.group === "materials")
    .reduce((sum, line) => sum + line.quantity, 0);

  if (totalSheets > 0) {
    lines.push(
      makeLine("Board cutting", totalSheets, "board(s)", cuttingRate, "processing")
    );
    lines.push(
      makeLine("Board grooving", totalSheets, "board(s)", groovingRate, "processing")
    );
  }

  const estimatedEdgingMetres = activeCabinets.reduce(
    (sum, cabinet) =>
      sum +
      ((cabinet.width + cabinet.height) / 10) *
        Math.max(1, cabinet.doors + cabinet.drawers) *
        cabinet.quantity,
    0
  );

  if (estimatedEdgingMetres > 0) {
    lines.push(
      makeLine(
        "PVC edge banding (estimated)",
        Math.ceil(estimatedEdgingMetres),
        "metre(s)",
        edgingRate,
        "processing"
      )
    );
  }

  const hingeItem = findCatalogueItem(catalogue, ["hinge"]);
  if (totalDoorHinges > 0) {
    lines.push(
      makeLine(
        "Cabinet door hinge packs (2 physical hinges per pack)",
        totalDoorHinges,
        "pack(s)",
        50,
        "hardware"
      )
    );
  }

  const drawerRailTotal = findCatalogueItem(catalogue, ["drawer rail"]);
  const railPrice =
    drawerRailTotal && itemPrice(drawerRailTotal) > 0
      ? itemPrice(drawerRailTotal)
      : 230;

  if (totalDrawerPairs > 0) {
    lines.push(
      makeLine(
        "Undermount drawer rail pairs",
        totalDrawerPairs,
        "pair(s)",
        railPrice,
        "hardware"
      )
    );
  }

  const pushRailCount = activeCabinets
    .filter((cabinet) => cabinet.drawerRail === "push")
    .reduce((sum, cabinet) => sum + cabinet.drawers * cabinet.quantity, 0);

  if (pushRailCount > 0) {
    lines.push(
      makeLine(
        "Push-to-open drawer rail pairs",
        pushRailCount,
        "pair(s)",
        60,
        "hardware"
      )
    );
  }

  if (totalShelfPins > 0) {
    lines.push(
      makeLine("Shelf support pins", totalShelfPins, "piece(s)", 1, "hardware")
    );
  }

  if (totalLegSets > 0) {
    lines.push(
      makeLine("Adjustable cabinet legs (sets of 4)", totalLegSets, "set(s)", 50, "hardware")
    );
  }

  if (totalPushMechanisms > 0) {
    lines.push(
      makeLine(
        "Push-to-open door mechanisms",
        totalPushMechanisms,
        "piece(s)",
        10,
        "hardware"
      )
    );
  }

  // Profiles and plinths are calculated in 3m lengths.
  const lProfileLength = baseCabinetWidth;
  const uProfileLength = dcDrawerWidth;
  const skirtingLength = totalCabinetLength;

  if (lProfileLength > 0) {
    lines.push(
      makeLine(
        "L profile",
        Math.ceil(lProfileLength / 300),
        "3m length(s)",
        170,
        "hardware"
      )
    );
  }

  if (uProfileLength > 0) {
    lines.push(
      makeLine(
        "U profile for drawer fronts",
        Math.ceil(uProfileLength / 300),
        "3m length(s)",
        250,
        "hardware"
      )
    );
  }

  if (skirtingLength > 0) {
    lines.push(
      makeLine(
        "Cabinet skirting",
        Math.ceil(skirtingLength / 300),
        "3m length(s)",
        120,
        "hardware"
      )
    );
  }

  if (totalGlassDoorCount > 0) {
    const glassItem =
      findCatalogueItem(catalogue, ["glass", "40"]) ||
      findCatalogueItem(catalogue, ["glass"]);
    const glassPrice = glassItem ? itemPrice(glassItem) : 350;
    const glassSheets = Math.ceil(totalGlassArea / (0.4 * 2.4));

    lines.push(
      makeLine(
        "Glass for cabinet doors (40 × 240cm sheets)",
        glassSheets,
        "sheet(s)",
        glassPrice,
        "glass",
        "40 × 240 cm"
      )
    );

    const profileItem =
      findCatalogueItem(catalogue, ["aluminium", "profile"]);
    const profilePrice = profileItem
      ? itemPrice(profileItem)
      : 260;

    lines.push(
      makeLine(
        "Aluminium glass-door profile",
        Math.ceil((totalGlassDoorCount * 2.4) / 3),
        "3m length(s)",
        profilePrice,
        "glass"
      )
    );
  }

  if (hasGlassCabinet) {
    const ledItem =
      catalogue.find((item) => item.id === settings.ledItemId) ||
      findCatalogueItem(catalogue, ["led"]);
    if (ledItem) {
      lines.push(
        makeLine(
          `LED lighting – ${itemName(ledItem)}`,
          1,
          ledItem.unit || "item",
          itemPrice(ledItem),
          "hardware"
        )
      );
    }
  }

  if (settings.additionalLedLength > 0) {
    const ledItem =
      catalogue.find((item) => item.id === settings.ledItemId) ||
      findCatalogueItem(catalogue, ["led"]);
    if (ledItem) {
      lines.push(
        makeLine(
          `Additional LED lighting – ${itemName(ledItem)}`,
          settings.additionalLedLength,
          "metre(s)",
          itemPrice(ledItem),
          "hardware"
        )
      );
    }
  }

  // Kitchen worktop: 180 × 280cm sheet, cut into three 60cm-deep strips.
  if (space.projectType === "Kitchen" && space.includeWorktop && settings.includeStone) {
    const stoneItem =
      findCatalogueItem(catalogue, ["stone"]) ||
      findCatalogueItem(catalogue, ["worktop"]);
    const stonePrice = stoneItem ? itemPrice(stoneItem) : 3500;
    const worktopWidth = baseCabinetWidth;
    const sheetCoverage = 840;
    const stoneSheets = worktopWidth > 0
      ? Math.ceil(worktopWidth / sheetCoverage)
      : 0;

    if (stoneSheets > 0) {
      lines.push(
        makeLine(
          "Stone worktop (180 × 280cm sheet)",
          stoneSheets,
          "sheet(s)",
          stonePrice,
          "worktop",
          "Approx. 180 × 280 cm; 60cm strips"
        )
      );
    }
  }

  // Catalogue-selected accessories. No accessory is added unless selected.
  Object.entries(space.accessories).forEach(([itemId, quantity]) => {
    if (quantity <= 0) return;
    const item = catalogue.find((entry) => entry.id === itemId);
    if (!item) return;
    lines.push(
      makeLine(
        itemName(item),
        quantity,
        item.unit || "piece(s)",
        itemPrice(item),
        "accessory"
      )
    );
  });

  const mainProjectCost = lines
    .filter((line) => line.group !== "accessory")
    .reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);

  const accessoryTotal = lines
    .filter((line) => line.group === "accessory")
    .reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);

  const labourTotal = settings.labour;
  const transportTotal = settings.transport;
  const serviceTotal = settings.otherService;
  const baseTotal =
    mainProjectCost +
    accessoryTotal +
    labourTotal +
    transportTotal +
    serviceTotal;

  const markup = baseTotal * (settings.markupPercent / 100);
  const discount = (baseTotal + markup) * (settings.discountPercent / 100);
  const subtotal = baseTotal + markup;
  const grandTotal = Math.max(0, subtotal - discount);

  return {
    space,
    lines,
    mainProjectCost,
    accessoryTotal,
    labourTotal,
    transportTotal,
    serviceTotal,
    markup,
    discount,
    subtotal,
    grandTotal,
  };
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
  const [activeTab, setActiveTab] = useState<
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
  const [additionalLedLength, setAdditionalLedLength] = useState(0);
  const [ledItemId, setLedItemId] = useState("");

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const activeSpace =
    spaces.find((space) => space.id === activeSpaceId) || spaces[0];

  useEffect(() => {
    if (!activeSpaceId && spaces[0]) setActiveSpaceId(spaces[0].id);
  }, [activeSpaceId, spaces]);

  useEffect(() => {
    let mounted = true;

    const loadCatalogue = async () => {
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
            error instanceof Error
              ? error.message
              : "Unable to load material catalogue."
          );
        }
      } finally {
        if (mounted) setCatalogueLoading(false);
      }
    };

    loadCatalogue();
    return () => {
      mounted = false;
    };
  }, []);

  const calculations = useMemo(
    () =>
      spaces.map((space) =>
        calculateSpace(space, catalogue, {
          labour: spaces.length === 1 ? labour : labour / spaces.length,
          transport: spaces.length === 1 ? transport : transport / spaces.length,
          otherService:
            spaces.length === 1 ? otherService : otherService / spaces.length,
          markupPercent,
          discountPercent,
          includeStone,
          additionalLedLength:
            spaces.length === 1 ? additionalLedLength : additionalLedLength / spaces.length,
          ledItemId,
        })
      ),
    [
      spaces,
      catalogue,
      labour,
      transport,
      otherService,
      markupPercent,
      discountPercent,
      includeStone,
      additionalLedLength,
      ledItemId,
    ]
  );

  const totals = useMemo(
    () =>
      calculations.reduce(
        (acc, calculation) => ({
          mainProjectCost: acc.mainProjectCost + calculation.mainProjectCost,
          accessoryTotal: acc.accessoryTotal + calculation.accessoryTotal,
          labourTotal: acc.labourTotal + calculation.labourTotal,
          transportTotal: acc.transportTotal + calculation.transportTotal,
          serviceTotal: acc.serviceTotal + calculation.serviceTotal,
          markup: acc.markup + calculation.markup,
          discount: acc.discount + calculation.discount,
          grandTotal: acc.grandTotal + calculation.grandTotal,
        }),
        {
          mainProjectCost: 0,
          accessoryTotal: 0,
          labourTotal: 0,
          transportTotal: 0,
          serviceTotal: 0,
          markup: 0,
          discount: 0,
          grandTotal: 0,
        }
      ),
    [calculations]
  );

  const updateSpace = useCallback(
    (spaceId: string, updater: (space: Space) => Space) => {
      setSpaces((current) =>
        current.map((space) =>
          space.id === spaceId ? updater(space) : space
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
        cabinet.id === cabinetId ? { ...cabinet, ...updates } : cabinet
      ),
    }));
  };

  const addSpace = () => {
    const newSpace = defaultSpace(`Space ${spaces.length + 1}`);
    setSpaces((current) => [...current, newSpace]);
    setActiveSpaceId(newSpace.id);
    setActiveTab("project");
  };

  const removeSpace = (spaceId: string) => {
    if (spaces.length === 1) {
      setMessage("A quotation must contain at least one space.");
      return;
    }
    const remaining = spaces.filter((space) => space.id !== spaceId);
    setSpaces(remaining);
    if (activeSpaceId === spaceId) setActiveSpaceId(remaining[0].id);
  };

  const addCabinet = (type: CabinetType) => {
    if (!activeSpace) return;
    const cabinet = defaultCabinet(type, activeSpace);
    updateSpace(activeSpace.id, (space) => ({
      ...space,
      cabinets: [...space.cabinets, cabinet],
    }));
  };

  const removeCabinet = (cabinetId: string) => {
    if (!activeSpace) return;
    updateSpace(activeSpace.id, (space) => ({
      ...space,
      cabinets: space.cabinets.filter((cabinet) => cabinet.id !== cabinetId),
    }));
  };

  const accessoryItems = catalogue.filter((item) => {
    const category = (item.category || "").toLowerCase();
    const name = itemName(item).toLowerCase();
    return (
      category.includes("access") ||
      category.includes("hardware") ||
      name.includes("rack") ||
      name.includes("bin") ||
      name.includes("basket") ||
      name.includes("tray") ||
      name.includes("lazy susan") ||
      name.includes("sink") ||
      name.includes("pull")
    );
  });

  const boardItems18 = catalogue.filter((item) => {
    const text = `${itemName(item)} ${item.thickness || ""}`.toLowerCase();
    return text.includes("18mm") || String(item.thickness || "").includes("18");
  });

  const backItems4 = catalogue.filter((item) => {
    const text = `${itemName(item)} ${item.thickness || ""}`.toLowerCase();
    return text.includes("4mm") || String(item.thickness || "").includes("4");
  });

  const ledItems = catalogue.filter((item) =>
    itemName(item).toLowerCase().includes("led")
  );

  const customerLines: KBXQuotationLine[] = calculations.flatMap(
    (calculation) =>
      calculation.lines.map((line) => ({
        ...line,
        description: `${calculation.space.name}: ${line.description}`,
      }))
  );

  const quotationData = (): KBXQuotationData => {
    const quotationSpaces: KBXQuotationSpace[] = calculations.map(
      (calculation) => ({
        id: calculation.space.id,
        name: calculation.space.name,
        projectType: calculation.space.projectType,
        lines: calculation.lines,
        mainProjectCost: calculation.mainProjectCost,
        markup: calculation.markup,
        discount: calculation.discount,
        accessoryTotal: calculation.accessoryTotal,
        labourTotal: calculation.labourTotal,
        transportTotal: calculation.transportTotal,
        serviceTotal: calculation.serviceTotal,
        subtotal: calculation.subtotal,
        grandTotal: calculation.grandTotal,
        notes: calculation.space.notes,
      })
    );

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
      mainProjectCost: totals.mainProjectCost,
      markup: totals.markup,
      discount: totals.discount,
      accessoryTotal: totals.accessoryTotal,
      grandTotal: totals.grandTotal,
      labourTotal: totals.labourTotal,
      transportTotal: totals.transportTotal,
      notes,
      commencement,
      duration,
    };
  };

  const generatePdf = async (type: "customer" | "internal") => {
    if (!clientName.trim()) {
      setMessage("Enter the client's name before generating the quotation.");
      setActiveTab("project");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const data = quotationData();
      if (type === "customer") {
        await generateCustomerQuotationPdf(data);
        setMessage("Customer quotation PDF generated.");
      } else {
        await generateInternalCostingPdf(data);
        setMessage("Internal costing PDF generated.");
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to generate PDF."
      );
    } finally {
      setBusy(false);
    }
  };

  const updateAccessoryQuantity = (
    spaceId: string,
    itemId: string,
    quantity: number
  ) => {
    updateSpace(spaceId, (space) => {
      const accessories = { ...space.accessories };
      if (quantity <= 0) delete accessories[itemId];
      else accessories[itemId] = quantity;
      return { ...space, accessories };
    });
  };

  const tabs = [
    ["project", "Project details"],
    ["layout", "Space & cabinets"],
    ["materials", "Materials & accessories"],
    ["costing", "Internal costing"],
    ["quotation", "Quotation"],
  ] as const;

  return (
    <main className="min-h-screen bg-neutral-100 px-4 py-6 text-neutral-900 md:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col justify-between gap-4 border-b border-neutral-300 pb-5 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-red-800">
              KBX Spatial Atelier
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight md:text-3xl">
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
              className="rounded-lg bg-red-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-900"
            >
              + Add space
            </button>
            <button
              type="button"
              onClick={() => generatePdf("internal")}
              disabled={busy}
              className="rounded-lg border border-neutral-400 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-50"
            >
              Internal costing PDF
            </button>
            <button
              type="button"
              onClick={() => generatePdf("customer")}
              disabled={busy}
              className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-black disabled:opacity-50"
            >
              Customer quotation PDF
            </button>
          </div>
        </header>

        {message && (
          <div className="rounded-lg border border-neutral-300 bg-white px-4 py-3 text-sm">
            {message}
          </div>
        )}

        {catalogueError && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
            Catalogue could not be loaded: {catalogueError}. Material prices
            may be incomplete until the catalogue is available.
          </div>
        )}

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase text-neutral-500">
              Spaces
            </p>
            <p className="mt-2 text-2xl font-bold">{spaces.length}</p>
          </div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase text-neutral-500">
              Main project cost
            </p>
            <p className="mt-2 text-xl font-bold">
              {money(totals.mainProjectCost)}
            </p>
          </div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase text-neutral-500">
              Accessories
            </p>
            <p className="mt-2 text-xl font-bold">
              {money(totals.accessoryTotal)}
            </p>
          </div>
          <div className="rounded-xl border border-neutral-200 bg-neutral-900 p-4 text-white">
            <p className="text-xs font-semibold uppercase text-neutral-300">
              Quotation total
            </p>
            <p className="mt-2 text-xl font-bold">{money(totals.grandTotal)}</p>
          </div>
        </section>

        <section className="rounded-xl border border-neutral-200 bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wide">
              Quotation spaces
            </h2>
            <span className="text-xs text-neutral-500">
              Each space is calculated separately and combined in the final PDF.
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {spaces.map((space) => (
              <div
                key={space.id}
                className={`flex items-center overflow-hidden rounded-lg border ${
                  activeSpace?.id === space.id
                    ? "border-red-800 bg-red-50"
                    : "border-neutral-200 bg-white"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveSpaceId(space.id)}
                  className="px-3 py-2 text-sm font-semibold"
                >
                  {space.name}
                </button>
                <button
                  type="button"
                  onClick={() => removeSpace(space.id)}
                  title="Remove space"
                  className="border-l border-neutral-200 px-2 py-2 text-neutral-500 hover:bg-red-100 hover:text-red-800"
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={addSpace}
              className="rounded-lg border border-dashed border-neutral-400 px-3 py-2 text-sm font-semibold text-neutral-600 hover:border-red-800 hover:text-red-800"
            >
              + New space
            </button>
          </div>
        </section>

        <nav className="flex gap-1 overflow-x-auto rounded-xl border border-neutral-200 bg-white p-1">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`shrink-0 rounded-lg px-4 py-3 text-sm font-semibold ${
                activeTab === key
                  ? "bg-neutral-900 text-white"
                  : "text-neutral-600 hover:bg-neutral-100"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {activeTab === "project" && (
          <section className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">Client information</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  <span className={labelClass}>Client name *</span>
                  <input
                    className={inputClass}
                    value={clientName}
                    onChange={(event) => setClientName(event.target.value)}
                    placeholder="Client's full name"
                  />
                </label>
                <label>
                  <span className={labelClass}>Phone number</span>
                  <input
                    className={inputClass}
                    value={clientPhone}
                    onChange={(event) => setClientPhone(event.target.value)}
                    placeholder="+233..."
                  />
                </label>
                <label>
                  <span className={labelClass}>Email address</span>
                  <input
                    className={inputClass}
                    type="email"
                    value={clientEmail}
                    onChange={(event) => setClientEmail(event.target.value)}
                  />
                </label>
                <label>
                  <span className={labelClass}>Project name</span>
                  <input
                    className={inputClass}
                    value={projectName}
                    onChange={(event) => setProjectName(event.target.value)}
                    placeholder="e.g. Residential kitchen"
                  />
                </label>
                <label>
                  <span className={labelClass}>Project location</span>
                  <input
                    className={inputClass}
                    value={projectLocation}
                    onChange={(event) => setProjectLocation(event.target.value)}
                  />
                </label>
                <label>
                  <span className={labelClass}>Prepared by</span>
                  <input
                    className={inputClass}
                    value={preparedBy}
                    onChange={(event) => setPreparedBy(event.target.value)}
                  />
                </label>
              </div>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">Quotation information</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  <span className={labelClass}>Quotation number</span>
                  <input
                    className={inputClass}
                    value={quotationNumber}
                    onChange={(event) => setQuotationNumber(event.target.value)}
                  />
                </label>
                <label>
                  <span className={labelClass}>Issue date</span>
                  <input
                    className={inputClass}
                    type="date"
                    value={issueDate}
                    onChange={(event) => setIssueDate(event.target.value)}
                  />
                </label>
                <label>
                  <span className={labelClass}>Expected commencement</span>
                  <input
                    className={inputClass}
                    value={commencement}
                    onChange={(event) => setCommencement(event.target.value)}
                    placeholder="e.g. Within 2 weeks"
                  />
                </label>
                <label>
                  <span className={labelClass}>Estimated duration</span>
                  <input
                    className={inputClass}
                    value={duration}
                    onChange={(event) => setDuration(event.target.value)}
                    placeholder="e.g. 3–4 weeks"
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
                  placeholder="Additional information for the quotation..."
                />
              </label>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-white p-5 lg:col-span-2">
              <h2 className="mb-4 text-lg font-bold">
                Current space configuration
              </h2>
              {activeSpace && (
                <div className="grid gap-4 sm:grid-cols-3">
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
                      {[
                        "Kitchen",
                        "Wardrobe",
                        "TV Unit",
                        "Bed",
                        "Full Interior",
                      ].map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className={labelClass}>Wall / zone reference</span>
                    <input
                      className={inputClass}
                      value={activeSpace.wallName}
                      onChange={(event) =>
                        updateSpace(activeSpace.id, (space) => ({
                          ...space,
                          wallName: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>
              )}
            </div>
          </section>
        )}

        {activeTab === "layout" && activeSpace && (
          <section className="space-y-5">
            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">
                    {activeSpace.name} – cabinet layout
                  </h2>
                  <p className="mt-1 text-sm text-neutral-500">
                    Enter cabinet dimensions in millimetres.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(["BC", "DC", "WC", "TC", "Loft"] as CabinetType[]).map(
                    (type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => addCabinet(type)}
                        className="rounded-lg border border-neutral-300 px-3 py-2 text-xs font-bold hover:border-red-800 hover:text-red-800"
                      >
                        + {type}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="mt-5 space-y-4">
                {activeSpace.cabinets.map((cabinet, index) => (
                  <div
                    key={cabinet.id}
                    className="rounded-xl border border-neutral-200 p-4"
                  >
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="rounded-md bg-neutral-900 px-2.5 py-1.5 text-xs font-bold text-white">
                          {cabinet.type}
                        </span>
                        <input
                          className="max-w-64 border-b border-neutral-300 px-1 py-1 text-sm font-semibold outline-none focus:border-red-800"
                          value={cabinet.name}
                          onChange={(event) =>
                            updateCabinet(activeSpace.id, cabinet.id, {
                              name: event.target.value,
                            })
                          }
                        />
                        <span className="text-xs text-neutral-400">
                          Cabinet {index + 1}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeCabinet(cabinet.id)}
                        className="text-xs font-semibold text-red-700 hover:underline"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                      {[
                        ["Width (mm)", "width"],
                        ["Height (mm)", "height"],
                        ["Depth (mm)", "depth"],
                        ["Quantity", "quantity"],
                        ["Wooden doors", "doors"],
                        ["Glass doors", "glassDoors"],
                        ["Drawers", "drawers"],
                        ["Shelves", "shelves"],
                      ].map(([label, field]) => (
                        <label key={field}>
                          <span className={labelClass}>{label}</span>
                          <input
                            className={inputClass}
                            type="number"
                            min="0"
                            value={cabinet[field as keyof Cabinet] as number}
                            onChange={(event) =>
                              updateCabinet(activeSpace.id, cabinet.id, {
                                [field]: numberValue(event.target.value),
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      <label>
                        <span className={labelClass}>Drawer rail type</span>
                        <select
                          className={inputClass}
                          value={cabinet.drawerRail}
                          onChange={(event) =>
                            updateCabinet(activeSpace.id, cabinet.id, {
                              drawerRail: event.target.value as
                                | "standard"
                                | "push",
                            })
                          }
                        >
                          <option value="standard">Standard undermount</option>
                          <option value="push">Push-to-open rail</option>
                        </select>
                      </label>
                      <label>
                        <span className={labelClass}>Carcass board</span>
                        <select
                          className={inputClass}
                          value={cabinet.materialId || activeSpace.carcassMaterialId}
                          onChange={(event) =>
                            updateCabinet(activeSpace.id, cabinet.id, {
                              materialId: event.target.value,
                            })
                          }
                        >
                          <option value="">Use space default</option>
                          {boardItems18.map((item) => (
                            <option key={item.id} value={item.id}>
                              {itemName(item)} – {money(itemPrice(item))}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span className={labelClass}>Door / front board</span>
                        <select
                          className={inputClass}
                          value={cabinet.doorMaterialId || activeSpace.doorMaterialId}
                          onChange={(event) =>
                            updateCabinet(activeSpace.id, cabinet.id, {
                              doorMaterialId: event.target.value,
                            })
                          }
                        >
                          <option value="">Use space default</option>
                          {boardItems18.map((item) => (
                            <option key={item.id} value={item.id}>
                              {itemName(item)} – {money(itemPrice(item))}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span className={labelClass}>Back panel</span>
                        <select
                          className={inputClass}
                          value={cabinet.backMaterialId || activeSpace.backMaterialId}
                          onChange={(event) =>
                            updateCabinet(activeSpace.id, cabinet.id, {
                              backMaterialId: event.target.value,
                            })
                          }
                        >
                          <option value="">Use space default</option>
                          {backItems4.map((item) => (
                            <option key={item.id} value={item.id}>
                              {itemName(item)} – {money(itemPrice(item))}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                ))}

                {activeSpace.cabinets.length === 0 && (
                  <p className="rounded-lg bg-neutral-50 p-6 text-center text-sm text-neutral-500">
                    No cabinets added to this space yet.
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-white p-5">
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
                <span className={labelClass}>Space-specific notes</span>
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
                  placeholder="Special dimensions, installation notes or scope..."
                />
              </label>
            </div>
          </section>
        )}

        {activeTab === "materials" && activeSpace && (
          <section className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">
                Default materials – {activeSpace.name}
              </h2>
              {catalogueLoading && (
                <p className="mb-3 text-sm text-neutral-500">
                  Loading material catalogue…
                </p>
              )}
              <div className="space-y-4">
                <label className="block">
                  <span className={labelClass}>18mm carcass board</span>
                  <select
                    className={inputClass}
                    value={activeSpace.carcassMaterialId}
                    onChange={(event) =>
                      updateSpace(activeSpace.id, (space) => ({
                        ...space,
                        carcassMaterialId: event.target.value,
                      }))
                    }
                  >
                    <option value="">Select carcass material</option>
                    {boardItems18.map((item) => (
                      <option key={item.id} value={item.id}>
                        {itemName(item)} – {money(itemPrice(item))}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className={labelClass}>18mm door / drawer front board</span>
                  <select
                    className={inputClass}
                    value={activeSpace.doorMaterialId}
                    onChange={(event) =>
                      updateSpace(activeSpace.id, (space) => ({
                        ...space,
                        doorMaterialId: event.target.value,
                      }))
                    }
                  >
                    <option value="">Select door material</option>
                    {boardItems18.map((item) => (
                      <option key={item.id} value={item.id}>
                        {itemName(item)} – {money(itemPrice(item))}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className={labelClass}>4mm back panel</span>
                  <select
                    className={inputClass}
                    value={activeSpace.backMaterialId}
                    onChange={(event) =>
                      updateSpace(activeSpace.id, (space) => ({
                        ...space,
                        backMaterialId: event.target.value,
                      }))
                    }
                  >
                    <option value="">Select back panel</option>
                    {backItems4.map((item) => (
                      <option key={item.id} value={item.id}>
                        {itemName(item)} – {money(itemPrice(item))}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              <h2 className="mb-2 text-lg font-bold">
                Accessories – {activeSpace.name}
              </h2>
              <p className="mb-4 text-xs text-neutral-500">
                Select only the accessories required for this space. Quantities
                are added to the quotation separately.
              </p>

              {accessoryItems.length === 0 ? (
                <p className="rounded-lg bg-neutral-50 p-4 text-sm text-neutral-500">
                  No accessory items were found in the active catalogue.
                </p>
              ) : (
                <div className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
                  {accessoryItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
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
                          updateAccessoryQuantity(
                            activeSpace.id,
                            item.id,
                            numberValue(event.target.value)
                          )
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-neutral-200 bg-white p-5 lg:col-span-2">
              <h2 className="mb-4 text-lg font-bold">Lighting options</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  <span className={labelClass}>LED product</span>
                  <select
                    className={inputClass}
                    value={ledItemId}
                    onChange={(event) => setLedItemId(event.target.value)}
                  >
                    <option value="">Select LED product</option>
                    {ledItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        {itemName(item)} – {money(itemPrice(item))}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className={labelClass}>Additional LED length (metres)</span>
                  <input
                    className={inputClass}
                    type="number"
                    min="0"
                    value={additionalLedLength}
                    onChange={(event) =>
                      setAdditionalLedLength(numberValue(event.target.value))
                    }
                  />
                </label>
              </div>
            </div>
          </section>
        )}

        {activeTab === "costing" && (
          <section className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="rounded-xl border border-neutral-200 bg-white p-4">
                <span className={labelClass}>Labour and installation (GH₵)</span>
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  value={labour}
                  onChange={(event) => setLabour(numberValue(event.target.value))}
                />
              </label>
              <label className="rounded-xl border border-neutral-200 bg-white p-4">
                <span className={labelClass}>Transport (GH₵)</span>
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  value={transport}
                  onChange={(event) =>
                    setTransport(numberValue(event.target.value))
                  }
                />
              </label>
              <label className="rounded-xl border border-neutral-200 bg-white p-4">
                <span className={labelClass}>Other services (GH₵)</span>
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  value={otherService}
                  onChange={(event) =>
                    setOtherService(numberValue(event.target.value))
                  }
                />
              </label>
              <label className="rounded-xl border border-neutral-200 bg-white p-4">
                <span className={labelClass}>Markup (%) – internal only</span>
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  value={markupPercent}
                  onChange={(event) =>
                    setMarkupPercent(numberValue(event.target.value))
                  }
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="rounded-xl border border-neutral-200 bg-white p-4">
                <span className={labelClass}>Discount (%)</span>
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  max="100"
                  value={discountPercent}
                  onChange={(event) =>
                    setDiscountPercent(numberValue(event.target.value))
                  }
                />
              </label>
              <label className="rounded-xl border border-neutral-200 bg-white p-4">
                <span className={labelClass}>Stone worktop calculation</span>
                <span className="flex items-center gap-2 pt-2 text-sm">
                  <input
                    type="checkbox"
                    checked={includeStone}
                    onChange={(event) => setIncludeStone(event.target.checked)}
                  />
                  Include stone worktop where enabled in the space
                </span>
              </label>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">Internal costing summary</h2>
              <div className="space-y-6">
                {calculations.map((calculation) => (
                  <div key={calculation.space.id}>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-bold">{calculation.space.name}</h3>
                      <span className="text-sm font-bold">
                        {money(calculation.grandTotal)}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[650px] text-left text-sm">
                        <thead className="bg-neutral-100 text-xs uppercase text-neutral-500">
                          <tr>
                            <th className="px-3 py-2">Description</th>
                            <th className="px-3 py-2 text-right">Qty</th>
                            <th className="px-3 py-2 text-right">Unit cost</th>
                            <th className="px-3 py-2 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {calculation.lines.map((line) => (
                            <tr key={line.id} className="border-b border-neutral-100">
                              <td className="px-3 py-2">
                                <p className="font-medium">{line.description}</p>
                                <p className="text-xs text-neutral-400">
                                  {line.group}
                                  {line.dimensions ? ` · ${line.dimensions}` : ""}
                                </p>
                              </td>
                              <td className="px-3 py-2 text-right">{line.quantity}</td>
                              <td className="px-3 py-2 text-right">
                                {money(line.unitPrice)}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold">
                                {money(line.quantity * line.unitPrice)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="mt-3 grid gap-2 rounded-lg bg-neutral-50 p-3 text-sm sm:grid-cols-2">
                      <p>
                        Main materials, fabrication & hardware:{" "}
                        <strong>{money(calculation.mainProjectCost)}</strong>
                      </p>
                      <p>
                        Selected accessories:{" "}
                        <strong>{money(calculation.accessoryTotal)}</strong>
                      </p>
                      <p>
                        Labour: <strong>{money(calculation.labourTotal)}</strong>
                      </p>
                      <p>
                        Transport:{" "}
                        <strong>{money(calculation.transportTotal)}</strong>
                      </p>
                      <p>
                        Other services:{" "}
                        <strong>{money(calculation.serviceTotal)}</strong>
                      </p>
                      <p>
                        Markup (internal):{" "}
                        <strong>{money(calculation.markup)}</strong>
                      </p>
                      <p>
                        Discount: <strong>{money(calculation.discount)}</strong>
                      </p>
                      <p className="text-base">
                        Space total:{" "}
                        <strong>{money(calculation.grandTotal)}</strong>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-neutral-900 p-5 text-white">
              <h3 className="font-bold">Combined internal costing</h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs text-neutral-400">Main project cost</p>
                  <p className="mt-1 text-lg font-bold">
                    {money(totals.mainProjectCost)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-neutral-400">Accessories</p>
                  <p className="mt-1 text-lg font-bold">
                    {money(totals.accessoryTotal)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-neutral-400">Markup (internal)</p>
                  <p className="mt-1 text-lg font-bold">
                    {money(totals.markup)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-neutral-400">Final total</p>
                  <p className="mt-1 text-xl font-bold">
                    {money(totals.grandTotal)}
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {activeTab === "quotation" && (
          <section className="space-y-5">
            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-800">
                    KBX Spatial Atelier
                  </p>
                  <h2 className="mt-2 text-xl font-bold">
                    Customer quotation preview
                  </h2>
                  <p className="mt-1 text-sm text-neutral-500">
                    {quotationNumber} · {issueDate}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => generatePdf("customer")}
                  disabled={busy}
                  className="rounded-lg bg-red-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-900 disabled:opacity-50"
                >
                  Generate final quotation PDF
                </button>
              </div>

              <div className="mt-5 grid gap-3 border-y border-neutral-200 py-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase text-neutral-500">Prepared for</p>
                  <p className="font-semibold">{clientName || "Client name"}</p>
                  <p className="text-sm text-neutral-600">{clientPhone}</p>
                  <p className="text-sm text-neutral-600">{clientEmail}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-neutral-500">Project</p>
                  <p className="font-semibold">{projectName || "Project name"}</p>
                  <p className="text-sm text-neutral-600">{projectLocation}</p>
                  <p className="text-sm text-neutral-600">
                    {spaces.map((space) => space.name).join(" · ")}
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-5">
                {calculations.map((calculation) => (
                  <div key={calculation.space.id}>
                    <h3 className="mb-2 font-bold">{calculation.space.name}</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[600px] text-left text-sm">
                        <thead className="bg-neutral-100 text-xs uppercase text-neutral-500">
                          <tr>
                            <th className="px-3 py-2">Description</th>
                            <th className="px-3 py-2 text-right">Qty</th>
                            <th className="px-3 py-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {calculation.lines.map((line) => (
                            <tr key={line.id} className="border-b border-neutral-100">
                              <td className="px-3 py-2">{line.description}</td>
                              <td className="px-3 py-2 text-right">
                                {line.quantity} {line.unit}
                              </td>
                              <td className="px-3 py-2 text-right">
                                {money(line.quantity * line.unitPrice)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>

              <div className="ml-auto mt-6 max-w-md space-y-3 border-t border-neutral-300 pt-4">
                <div className="flex justify-between text-sm">
                  <span>Materials, fabrication and hardware</span>
                  <strong>{money(totals.mainProjectCost)}</strong>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Selected accessories</span>
                  <strong>{money(totals.accessoryTotal)}</strong>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Labour and installation</span>
                  <strong>{money(totals.labourTotal)}</strong>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Transport</span>
                  <strong>{money(totals.transportTotal)}</strong>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Other services</span>
                  <strong>{money(totals.serviceTotal)}</strong>
                </div>
                {totals.discount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span>Discount</span>
                    <strong>- {money(totals.discount)}</strong>
                  </div>
                )}
                <div className="flex justify-between border-t border-neutral-300 pt-3 text-lg font-bold">
                  <span>Grand total</span>
                  <span>{money(totals.grandTotal)}</span>
                </div>
              </div>

              {notes && (
                <div className="mt-6 rounded-lg bg-neutral-50 p-4">
                  <h3 className="text-sm font-bold">Quotation notes</h3>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-neutral-600">
                    {notes}
                  </p>
                </div>
              )}

              <div className="mt-6 grid gap-4 border-t border-neutral-200 pt-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase text-neutral-500">
                    Expected commencement
                  </p>
                  <p className="text-sm font-semibold">
                    {commencement || "To be agreed"}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-neutral-500">
                    Estimated duration
                  </p>
                  <p className="text-sm font-semibold">
                    {duration || "To be agreed"}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              <h3 className="font-bold">PDF documents</h3>
              <p className="mt-1 text-sm text-neutral-500">
                The internal PDF contains the detailed costing and markup.
                The customer PDF is the client-facing quotation.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => generatePdf("internal")}
                  disabled={busy}
                  className="rounded-lg border border-neutral-400 px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-50"
                >
                  Generate internal costing PDF
                </button>
                <button
                  type="button"
                  onClick={() => generatePdf("customer")}
                  disabled={busy}
                  className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-black disabled:opacity-50"
                >
                  Generate customer quotation PDF
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
