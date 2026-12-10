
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
  wallLength: number;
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
  wallLength: 3000,
  cabinets: [defaultCabinet("BC")],
  accessories: {},
  notes: "",
  includeWorktop: true,
  carcassMaterialId: "",
  doorMaterialId: "",
  backMaterialId: "",
});

const parseBoardDimensions = (raw?: string) => {
  if (!raw) return { width: 244, height: 122 };

  const value = raw.toLowerCase().replace(/×/g, "x");
  const match = value.match(
    /([\d.]+)\s*(ft|feet)?\s*x\s*([\d.]+)\s*(ft|feet)?/
  );

  if (match) {
    const first = Number(match[1]);
    const second = Number(match[3]);
    const feet = Boolean(match[2] || match[4] || (first <= 10 && second <= 10));

    return {
      width: feet ? first * 30.48 : first,
      height: feet ? second * 30.48 : second,
    };
  }

  const cm = value.match(
    /([\d.]+)\s*cm\s*x\s*([\d.]+)\s*cm/
  );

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
 * First-fit decreasing guillotine packing.
 * Reuses available offcuts and permits panel rotation.
 * This is an estimation algorithm, not an industrial cutting optimiser.
 */
function countSheets(
  rectangles: Array<{ w: number; h: number }>,
  sheetWidth: number,
  sheetHeight: number
) {
  const remaining = rectangles
    .map((rectangle) => ({ ...rectangle }))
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
        option.w <= sheetWidth &&
        option.h <= sheetHeight
    );

    if (!orientation) continue;

    const newSheet = {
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
      newSheet.free.push({
        x: orientation.w,
        y: 0,
        w: rightWidth,
        h: orientation.h,
      });
    }

    if (bottomHeight > 0.1) {
      newSheet.free.push({
        x: 0,
        y: orientation.h,
        w: sheetWidth,
        h: bottomHeight,
      });
    }

    sheets.push(newSheet);
  }

  return sheets.length;
}

function calculateSpace(
  space: Space,
  catalogue: CatalogueItem[],
  settings: {
    includeStone: boolean;
    ledItemId: string;
    additionalLedLength: number;
  }
): SpaceCalculation {
  const lines: CostLine[] = [];
  const cabinets = space.cabinets.filter(
    (cabinet) =>
      cabinet.width > 0 &&
      cabinet.height > 0 &&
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
    quantity: number
  ) => {
    if (!item || width <= 0 || height <= 0) return;

    const group = boardGroups.get(item.id) || {
      item,
      panels: [],
      label,
    };

    for (let index = 0; index < quantity; index++) {
      group.panels.push({ w: width, h: height });
    }

    boardGroups.set(item.id, group);
  };

  let baseWidth = 0;
  let dcWidth = 0;
  let tcWidth = 0;
  let upperWidth = 0;
  let hingePacks = 0;
  let drawerCount = 0;
  let shelfPins = 0;
  let cabinetLegSets = 0;
  let pushDoorMechanisms = 0;
  let glassDoorCount = 0;
  let glassArea = 0;

  for (const cabinet of cabinets) {
    const quantity = Math.floor(cabinet.quantity);
    const width = cabinet.width;
    const height = cabinet.height;
    const depth = cabinet.depth;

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
        quantity
      );
    }

    const woodenDoors = Math.max(0, Math.floor(cabinet.doors));
    const glassDoors = Math.max(0, Math.floor(cabinet.glassDoors));
    const drawers = Math.max(0, Math.floor(cabinet.drawers));

    for (let door = 0; door < woodenDoors; door++) {
      addPanel(
        fronts,
        width / Math.max(1, woodenDoors),
        height,
        "18mm wooden doors",
        quantity
      );
    }

    for (let drawer = 0; drawer < drawers; drawer++) {
      addPanel(
        fronts,
        width / Math.max(1, drawers),
        220,
        "18mm drawer fronts",
        quantity
      );
    }

    addPanel(back, width, height, "4mm back panels", quantity);

    if (["BC", "DC", "TC"].includes(cabinet.type)) {
      baseWidth += width * quantity;
    }

    if (cabinet.type === "DC") {
      dcWidth += width * quantity;
      drawerCount += drawers * quantity;
    }

    if (cabinet.type === "TC") {
      tcWidth += width * quantity;
    }

    if (cabinet.type === "WC" || cabinet.type === "Loft") {
      upperWidth += width * quantity;
    }

    if (cabinet.type === "BC" || cabinet.type === "DC") {
      cabinetLegSets += quantity;
    }

    shelfPins +=
      Math.max(0, Math.floor(cabinet.shelves)) * 4 * quantity;

    if (["DC", "WC", "TC"].includes(cabinet.type)) {
      pushDoorMechanisms +=
        (woodenDoors + glassDoors) * quantity;
    }

    if (
      cabinet.type === "BC" ||
      cabinet.type === "WC" ||
      cabinet.type === "Loft"
    ) {
      hingePacks += (woodenDoors + glassDoors) * quantity;
    }

    if (cabinet.type === "TC") {
      hingePacks += (woodenDoors + glassDoors) * quantity;
    }

    if (cabinet.type === "DC") {
      hingePacks += (woodenDoors + glassDoors) * quantity;
    }

    if (cabinet.type === "TC") {
      hingePacks += (woodenDoors + glassDoors) * quantity;
    }

    glassDoorCount += glassDoors * quantity;

    if (glassDoors > 0) {
      const glassWidth =
        width / Math.max(1, woodenDoors + glassDoors);

      glassArea +=
        (glassWidth * height * glassDoors * quantity) /
        1_000_000;
    }
  }

  const upperAvailable = Math.max(
    0,
    space.wallLength - tcWidth
  );

  const layoutWarnings: string[] = [];

  const floorWidth = cabinets
    .filter((cabinet) =>
      ["BC", "DC", "TC"].includes(cabinet.type)
    )
    .reduce(
      (total, cabinet) =>
        total + cabinet.width * cabinet.quantity,
      0
    );

  if (floorWidth > space.wallLength) {
    layoutWarnings.push(
      `BC/DC/TC occupy ${floorWidth}mm, exceeding the ${space.wallLength}mm wall length.`
    );
  }

  if (upperWidth > upperAvailable) {
    layoutWarnings.push(
      `WC/Loft occupy ${upperWidth}mm, but only ${upperAvailable}mm is available above the TC allocation.`
    );
  }

  let boardSheetCount = 0;

  for (const group of boardGroups.values()) {
    const dimensions = parseBoardDimensions(
      group.item.dimensions
    );

    const sheets = countSheets(
      group.panels,
      dimensions.width,
      dimensions.height
    );

    boardSheetCount += sheets;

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
  }

  if (boardSheetCount > 0) {
    lines.push(
      makeLine(
        "Board cutting",
        boardSheetCount,
        "board(s)",
        20,
        "processing"
      ),
      makeLine(
        "Board grooving",
        boardSheetCount,
        "board(s)",
        10,
        "processing"
      )
    );
  }

  const edgingMetres = cabinets.reduce(
    (total, cabinet) =>
      total +
      ((cabinet.width + cabinet.height) / 1000) *
        Math.max(
          1,
          cabinet.doors + cabinet.drawers
        ) *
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

  if (drawerCount > 0) {
    const rail = findItem(catalogue, ["drawer", "rail"]);

    lines.push(
      makeLine(
        "Undermount drawer rail pairs",
        drawerCount,
        "pair(s)",
        rail ? itemPrice(rail) : 230,
        "hardware"
      )
    );
  }

  const pushRails = cabinets
    .filter((cabinet) => cabinet.drawerRail === "push")
    .reduce(
      (total, cabinet) =>
        total + cabinet.drawers * cabinet.quantity,
      0
    );

  if (pushRails > 0) {
    lines.push(
      makeLine(
        "Push-to-open drawer rail pairs",
        pushRails,
        "pair(s)",
        60,
        "hardware"
      )
    );
  }

  if (shelfPins > 0) {
    lines.push(
      makeLine(
        "Shelf support pins",
        shelfPins,
        "piece(s)",
        1,
        "hardware"
      )
    );
  }

  if (cabinetLegSets > 0) {
    lines.push(
      makeLine(
        "Cabinet legs (sets of four)",
        cabinetLegSets,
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

  if (baseWidth > 0) {
    lines.push(
      makeLine(
        "L profile",
        Math.ceil(baseWidth / 3000),
        "3m length(s)",
        170,
        "hardware"
      )
    );
  }

  if (dcWidth > 0) {
    lines.push(
      makeLine(
        "U profile for DC drawer fronts",
        Math.ceil(dcWidth / 3000),
        "3m length(s)",
        250,
        "hardware"
      )
    );
  }

  const skirtingWidth = cabinets
    .filter((cabinet) =>
      ["BC", "DC", "TC"].includes(cabinet.type)
    )
    .reduce(
      (total, cabinet) =>
        total + cabinet.width * cabinet.quantity,
      0
    );

  if (skirtingWidth > 0) {
    lines.push(
      makeLine(
        "Cabinet skirting",
        Math.ceil(skirtingWidth / 3000),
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

    const profile = findItem(catalogue, [
      "aluminium",
      "glass",
    ]);

    const profileLength = cabinets.reduce(
      (total, cabinet) => {
        const doorWidth =
          cabinet.width /
          Math.max(
            1,
            cabinet.doors + cabinet.glassDoors
          );

        return (
          total +
          cabinet.glassDoors *
            cabinet.quantity *
            2 *
            ((doorWidth + cabinet.height) / 1000)
        );
      },
      0
    );

    lines.push(
      makeLine(
        "Aluminium glass-door profile",
        Math.ceil(profileLength / 3),
        "3m length(s)",
        profile ? itemPrice(profile) : 260,
        "glass"
      )
    );

    const led =
      catalogue.find((item) => item.id === settings.ledItemId) ||
      findItem(catalogue, ["light strip"]);

    if (led) {
      lines.push(
        makeLine(
          `LED lighting – ${itemName(led)}`,
          1,
          led.unit || "item",
          itemPrice(led),
          "hardware"
        )
      );
    }
  }

  if (settings.additionalLedLength > 0) {
    const led =
      catalogue.find((item) => item.id === settings.ledItemId) ||
      findItem(catalogue, ["light strip"]);

    if (led) {
      lines.push(
        makeLine(
          `Additional LED lighting – ${itemName(led)}`,
          settings.additionalLedLength,
          "metre(s)",
          itemPrice(led),
          "hardware"
        )
      );
    }
  }

  if (
    space.projectType === "Kitchen" &&
    space.includeWorktop &&
    settings.includeStone
  ) {
    const stone =
      findItem(catalogue, ["stone"]) ||
      findItem(catalogue, ["worktop"]);

    const stoneSheets = Math.ceil(baseWidth / 840);

    if (stoneSheets > 0) {
      lines.push(
        makeLine(
          "Stone worktop (approx. 180 × 280cm sheet)",
          stoneSheets,
          "sheet(s)",
          stone ? itemPrice(stone) : 3500,
          "worktop",
          "Approx. 60cm-deep strips"
        )
      );
    }
  }

  Object.entries(space.accessories).forEach(
    ([id, quantity]) => {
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
    }
  );

  const mainProjectCost = lines
    .filter((item) => item.group !== "accessory")
    .reduce(
      (total, item) =>
        total + item.quantity * item.unitPrice,
      0
    );

  const accessoryTotal = lines
    .filter((item) => item.group === "accessory")
    .reduce(
      (total, item) =>
        total + item.quantity * item.unitPrice,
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

const inputClass =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none focus:border-red-800";

const labelClass =
  "mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-600";

export default function PricingAndQuotationsPage() {
  const [catalogue, setCatalogue] = useState<CatalogueItem[]>([]);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [catalogueError, setCatalogueError] = useState("");

  const [spaces, setSpaces] = useState<Space[]>([
    defaultSpace(),
  ]);

  const [activeSpaceId, setActiveSpaceId] = useState("");

  const [tab, setTab] = useState<
    "project" | "layout" | "materials" | "costing" | "quotation"
  >("project");

  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [projectName, setProjectName] = useState("");
  const [projectLocation, setProjectLocation] = useState("");
  const [preparedBy, setPreparedBy] = useState(
    "KBX Spatial Atelier"
  );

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
  const [additionalLedLength, setAdditionalLedLength] =
    useState(0);
  const [ledItemId, setLedItemId] = useState("");

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const activeSpace =
    spaces.find((space) => space.id === activeSpaceId) ||
    spaces[0];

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
        const response = await fetch(
          "/api/admin/cabinetry-materials",
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
          }
        );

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

  const calculations = useMemo(
    () =>
      spaces.map((space) =>
        calculateSpace(space, catalogue, {
          includeStone,
          ledItemId,
          additionalLedLength,
        })
      ),
    [
      spaces,
      catalogue,
      includeStone,
      ledItemId,
      additionalLedLength,
    ]
  );

  const mainTotal = calculations.reduce(
    (total, calculation) =>
      total + calculation.mainProjectCost,
    0
  );

  const accessoryTotal = calculations.reduce(
    (total, calculation) =>
      total + calculation.accessoryTotal,
    0
  );

  const contractBase = mainTotal + accessoryTotal;

  const markup =
    contractBase * Math.max(0, markupPercent) / 100;

  const discount =
    (contractBase + markup) *
    Math.min(100, Math.max(0, discountPercent)) /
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
    setTab("project");
  };

  const removeSpace = (id: string) => {
    if (spaces.length === 1) {
      setMessage(
        "A quotation must contain at least one space."
      );
      return;
    }

    const next = spaces.filter((space) => space.id !== id);

    setSpaces(next);

    if (activeSpaceId === id) {
      setActiveSpaceId(next[0].id);
    }
  };

  const addCabinet = (type: CabinetType) => {
    if (!activeSpace) return;

    const cabinet = defaultCabinet(type, activeSpace);

    updateSpace(activeSpace.id, (space) => ({
      ...space,
      cabinets: [...space.cabinets, cabinet],
    }));
  };

  const updateAccessory = (
    spaceId: string,
    id: string,
    quantity: number
  ) => {
    updateSpace(spaceId, (space) => {
      const accessories = { ...space.accessories };

      if (quantity <= 0) {
        delete accessories[id];
      } else {
        accessories[id] = quantity;
      }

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

  const ledItems = catalogue.filter((item) =>
    ["led", "light strip"].some((term) =>
      itemName(item).toLowerCase().includes(term)
    )
  );

  const customerLines: KBXQuotationLine[] =
    calculations.flatMap((calculation) =>
      calculation.lines.map((item) => ({
        ...item,
        description: `${calculation.space.name}: ${item.description}`,
      }))
    );

  const quotationData = (): KBXQuotationData => {
    const quotationSpaces: KBXQuotationSpace[] =
      calculations.map((calculation) => ({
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
        subtotal:
          calculation.mainProjectCost +
          calculation.accessoryTotal,
        grandTotal:
          calculation.mainProjectCost +
          calculation.accessoryTotal,
        notes: calculation.space.notes,
      }));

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
      spaces: quotationSpaces,
      mainProjectCost: mainTotal,
      markup,
      discount,
      accessoryTotal,
      grandTotal,
      labourTotal,
      transportTotal,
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

  const generatePdf = async (
    type: "customer" | "internal"
  ) => {
    if (!clientName.trim()) {
      setMessage(
        "Enter the client's name before generating a PDF."
      );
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
  ] as const;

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
              className="rounded-lg border bg-white px-4 py-2.5 text-sm font-semibold"
            >
              Internal costing PDF
            </button>

            <button
              onClick={() => generatePdf("customer")}
              disabled={busy}
              className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white"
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
                {[
                  ["Client name *", clientName, setClientName],
                  ["Phone number", clientPhone, setClientPhone],
                  ["Email address", clientEmail, setClientEmail],
                  ["Project name", projectName, setProjectName],
                  ["Project location", projectLocation, setProjectLocation],
                  ["Prepared by", preparedBy, setPreparedBy],
                ].map(([label, value, setter]) => (
                  <label key={label as string}>
                    <span className={labelClass}>
                      {label as string}
                    </span>
                    <input
                      className={inputClass}
                      value={value as string}
                      onChange={(event) =>
                        (setter as (value: string) => void)(
                          event.target.value
                        )
                      }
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
                  <span className={labelClass}>
                    Estimated duration
                  </span>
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
                  onChange={(event) =>
                    setNotes(event.target.value)
                  }
                />
              </label>
            </div>

            {activeSpace && (
              <div className="rounded-xl border bg-white p-5 lg:col-span-2">
                <h2 className="mb-4 text-lg font-bold">
                  Current space configuration
                </h2>

                <div className="grid gap-4 sm:grid-cols-4">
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

                  <label>
                    <span className={labelClass}>Wall length (mm)</span>
                    <input
                      className={inputClass}
                      type="number"
                      min="0"
                      value={activeSpace.wallLength}
                      onChange={(event) =>
                        updateSpace(activeSpace.id, (space) => ({
                          ...space,
                          wallLength: num(event.target.value),
                        }))
                      }
                    />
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
                    Dimensions are in millimetres. TC reduces the available
                    upper-level wall length; BC and DC do not block WC or Loft.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    ["BC", "DC", "WC", "TC", "Loft"] as CabinetType[]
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

              <div className="mt-5 space-y-4">
                {activeSpace.cabinets.map((cabinet, index) => (
                  <div
                    key={cabinet.id}
                    className="rounded-xl border p-4"
                  >
                    <div className="mb-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="rounded bg-neutral-900 px-2 py-1 text-xs font-bold text-white">
                          {cabinet.type}
                        </span>

                        <input
                          className="border-b px-1 py-1 text-sm font-semibold"
                          value={cabinet.name}
                          onChange={(event) =>
                            updateCabinet(
                              activeSpace.id,
                              cabinet.id,
                              { name: event.target.value }
                            )
                          }
                        />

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

                    <div className="grid gap-3 sm:grid-cols-4 lg:grid-cols-8">
                      {(
                        [
                          ["Width", "width"],
                          ["Height", "height"],
                          ["Depth", "depth"],
                          ["Quantity", "quantity"],
                          ["Wooden doors", "doors"],
                          ["Glass doors", "glassDoors"],
                          ["Drawers", "drawers"],
                          ["Shelves", "shelves"],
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
                              updateCabinet(
                                activeSpace.id,
                                cabinet.id,
                                {
                                  [key]: num(event.target.value),
                                }
                              )
                            }
                          />
                        </label>
                      ))}
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-4">
                      <label>
                        <span className={labelClass}>Drawer rail</span>
                        <select
                          className={inputClass}
                          value={cabinet.drawerRail}
                          onChange={(event) =>
                            updateCabinet(
                              activeSpace.id,
                              cabinet.id,
                              {
                                drawerRail: event.target.value as Cabinet["drawerRail"],
                              }
                            )
                          }
                        >
                          <option value="standard">Standard undermount</option>
                          <option value="push">Push-to-open</option>
                        </select>
                      </label>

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
                              updateCabinet(
                                activeSpace.id,
                                cabinet.id,
                                {
                                  [key]: event.target.value,
                                }
                              )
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
                ))}
              </div>

              <div className="mt-5 rounded-lg bg-neutral-50 p-4 text-sm">
                <p>
                  <strong>Floor-level BC/DC/TC:</strong>{" "}
                  {activeSpace.cabinets
                    .filter((cabinet) =>
                      ["BC", "DC", "TC"].includes(cabinet.type)
                    )
                    .reduce(
                      (total, cabinet) =>
                        total + cabinet.width * cabinet.quantity,
                      0
                    )}
                  mm / {activeSpace.wallLength}mm
                </p>

                <p className="mt-1">
                  <strong>Upper-level available length:</strong>{" "}
                  {Math.max(
                    0,
                    activeSpace.wallLength -
                      activeSpace.cabinets
                        .filter((cabinet) => cabinet.type === "TC")
                        .reduce(
                          (total, cabinet) =>
                            total + cabinet.width * cabinet.quantity,
                          0
                        )
                  )}
                  mm
                </p>

                <p className="mt-1">
                  <strong>WC/Loft allocation:</strong>{" "}
                  {activeSpace.cabinets
                    .filter((cabinet) =>
                      ["WC", "Loft"].includes(cabinet.type)
                    )
                    .reduce(
                      (total, cabinet) =>
                        total + cabinet.width * cabinet.quantity,
                      0
                    )}
                  mm
                </p>
              </div>

              {calculations
                .find(
                  (calculation) =>
                    calculation.space.id === activeSpace.id
                )
                ?.layoutWarnings.map((warning) => (
                  <p
                    key={warning}
                    className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
                  >
                    {warning}
                  </p>
                ))}
            </div>

            <div className="rounded-xl border bg-white p-5">
              <h3 className="font-bold">Worktop and notes</h3>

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
                  ["18mm door / drawer front board", "doorMaterialId", boardItems],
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

              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  <span className={labelClass}>LED product</span>

                  <select
                    className={inputClass}
                    value={ledItemId}
                    onChange={(event) =>
                      setLedItemId(event.target.value)
                    }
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
                  <span className={labelClass}>
                    Additional LED length (metres)
                  </span>

                  <input
                    className={inputClass}
                    type="number"
                    min="0"
                    value={additionalLedLength}
                    onChange={(event) =>
                      setAdditionalLedLength(num(event.target.value))
                    }
                  />
                </label>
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
                              {money(
                                item.quantity * item.unitPrice
                              )}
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
                  Materials, fabrication and hardware
                  <strong>{money(mainTotal)}</strong>
                </p>

                <p className="flex justify-between">
                  Accessories
                  <strong>{money(accessoryTotal)}</strong>
                </p>

                <p className="flex justify-between">
                  Markup
                  <strong>{money(markup)}</strong>
                </p>

                <p className="flex justify-between">
                  Discount
                  <strong>- {money(discount)}</strong>
                </p>

                <p className="flex justify-between">
                  Labour and installation
                  <strong>{money(labourTotal)}</strong>
                </p>

                <p className="flex justify-between">
                  Transport
                  <strong>{money(transportTotal)}</strong>
                </p>

                <p className="flex justify-between">
                  Other services
                  <strong>{money(serviceTotal)}</strong>
                </p>

                <p className="flex justify-between border-t pt-3 text-lg font-bold">
                  Contract total
                  <strong>{money(grandTotal)}</strong>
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
                className="rounded-lg bg-red-800 px-4 py-2.5 text-sm font-semibold text-white"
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
                          <td className="p-2">
                            {item.description}
                          </td>

                          <td className="p-2 text-right">
                            {item.quantity} {item.unit}
                          </td>

                          <td className="p-2 text-right">
                            {money(
                              item.quantity * item.unitPrice
                            )}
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
                Materials, fabrication and hardware
                <strong>{money(mainTotal)}</strong>
              </p>

              <p className="flex justify-between">
                Accessories
                <strong>{money(accessoryTotal)}</strong>
              </p>

              <p className="flex justify-between">
                Labour and installation
                <strong>{money(labourTotal)}</strong>
              </p>

              <p className="flex justify-between">
                Transport
                <strong>{money(transportTotal)}</strong>
              </p>

              <p className="flex justify-between">
                Other services
                <strong>{money(serviceTotal)}</strong>
              </p>

              {markup > 0 && (
                <p className="flex justify-between">
                  Project adjustment
                  <strong>{money(markup)}</strong>
                </p>
              )}

              {discount > 0 && (
                <p className="flex justify-between">
                  Discount
                  <strong>- {money(discount)}</strong>
                </p>
              )}

              <p className="flex justify-between border-t pt-3 text-lg font-bold">
                Grand total
                <strong>{money(grandTotal)}</strong>
              </p>
            </div>

            {notes && (
              <div className="mt-5 rounded-lg bg-neutral-50 p-4">
                <h3 className="font-bold">Notes</h3>
                <p className="whitespace-pre-wrap text-sm">
                  {notes}
                </p>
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
                className="rounded-lg border px-4 py-2.5 text-sm font-semibold"
              >
                Generate internal costing PDF
              </button>

              <button
                onClick={() => generatePdf("customer")}
                disabled={busy}
                className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white"
              >
                Generate customer quotation PDF
              </button>
            </div>
          </section>
        )}

        <p className="text-xs text-neutral-500">
          Board nesting uses a first-fit offcut estimation method. Saw kerf,
          grain direction and workshop-specific cutting constraints are not
          included. This page reads the existing material catalogue endpoint;
          quotation persistence and catalogue editing are not implemented here.
        </p>
      </div>
    </main>
  );
}
