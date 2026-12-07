
"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type ItemType = "material" | "hardware" | "processing" | "accessory";
type CabinetType = "BC" | "DC" | "UC" | "TC";

type CatalogueItem = {
  id: string;
  material_name: string;
  category: string;
  item_type: ItemType;
  unit: string;
  dimensions?: string;
  thickness?: string;
  colour?: string;
  unit_price: number;
  description?: string;
  image_path?: string;
  is_active: boolean;
};

type Division = {
  id: string;
  type: CabinetType;
  width: number;
  quantity: number;
  height: number;
  depth: number;
  doors: number;
  drawers: number;
  shelves: number;
  glassDoors: number;
};

type WallRun = {
  id: string;
  name: string;
  length: string;
  divisions: Division[];
};

type QuoteLine = {
  id: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  group: string;
};

type SavedQuote = {
  id: string;
  number: string;
  date: string;
  client: string;
  project: string;
  total: number;
  status: string;
  lines: QuoteLine[];
  phone: string;
  email: string;
  location: string;
};

const RED = "#910B0A";
const CATALOGUE_KEY = "kbxPricingCatalogue";
const QUOTATIONS_KEY = "kbxSavedQuotations";

const initialCatalogue: CatalogueItem[] = [
  { id: "m1", material_name: "Chipboard Matte 18mm", category: "Boards", item_type: "material", unit: "sheet", dimensions: "7 × 9 ft", thickness: "18mm", unit_price: 1150, is_active: true },
  { id: "m2", material_name: "Laminated Board Matte 18mm", category: "Boards", item_type: "material", unit: "sheet", dimensions: "4 × 8 ft", thickness: "18mm", unit_price: 460, is_active: true },
  { id: "m3", material_name: "Laminated Board Gloss 18mm", category: "Boards", item_type: "material", unit: "sheet", dimensions: "4 × 8 ft", thickness: "18mm", unit_price: 680, is_active: true },
  { id: "m4", material_name: "Laminated Back Panel 4mm", category: "Boards", item_type: "material", unit: "sheet", dimensions: "4 × 8 ft", thickness: "4mm", unit_price: 180, is_active: true },
  { id: "m5", material_name: "Worktop Stone", category: "Worktops", item_type: "material", unit: "sheet", dimensions: "7 × 9 ft", unit_price: 3500, description: "Confirm supplier price", is_active: true },

  { id: "h1", material_name: "Hinges", category: "Hardware", item_type: "hardware", unit: "pair", unit_price: 50, is_active: true },
  { id: "h2", material_name: "Undermount Drawer Rails", category: "Drawer Hardware", item_type: "hardware", unit: "pair", unit_price: 230, is_active: true },
  { id: "h3", material_name: "Push-to-open Drawer Rails", category: "Drawer Hardware", item_type: "hardware", unit: "pair", unit_price: 60, is_active: true },
  { id: "h4", material_name: "Cabinet Legs", category: "Hardware", item_type: "hardware", unit: "set of 4", unit_price: 50, is_active: true },
  { id: "h5", material_name: "Screws Allowance", category: "Hardware", item_type: "hardware", unit: "allowance", unit_price: 200, is_active: true },
  { id: "h6", material_name: "Skirtings", category: "Profiles", item_type: "hardware", unit: "3m length", unit_price: 120, is_active: true },
  { id: "h7", material_name: "Aluminium G Shape Profile Handle", category: "Profiles", item_type: "hardware", unit: "3m length", unit_price: 150, is_active: true },
  { id: "h8", material_name: "Aluminium U Shape Profile Handle", category: "Profiles", item_type: "hardware", unit: "3m length", unit_price: 250, is_active: true },
  { id: "h9", material_name: "Aluminium L Shape Profile Handle", category: "Profiles", item_type: "hardware", unit: "3m length", unit_price: 170, is_active: true },
  { id: "h10", material_name: "Glass", category: "Glass", item_type: "hardware", unit: "piece", dimensions: "40 × 280 cm", unit_price: 350, is_active: true },
  { id: "h11", material_name: "Aluminium Glass Profile with Handle 6m", category: "Profiles", item_type: "hardware", unit: "length", unit_price: 560, is_active: true },
  { id: "h12", material_name: "Aluminium Glass Profile with Handle 3m", category: "Profiles", item_type: "hardware", unit: "length", unit_price: 260, is_active: true },
  { id: "h13", material_name: "Aluminium L Shape Profile Handle Corner", category: "Profiles", item_type: "hardware", unit: "piece", unit_price: 5, is_active: true },
  { id: "h14", material_name: "Corner Cleats", category: "Hardware", item_type: "hardware", unit: "piece", unit_price: 6, is_active: true },
  { id: "h15", material_name: "Push-to-open Mechanism", category: "Hardware", item_type: "hardware", unit: "piece", unit_price: 10, is_active: true },
  { id: "h16", material_name: "Shelf Pins", category: "Hardware", item_type: "hardware", unit: "piece", unit_price: 1, is_active: true },
  { id: "h17", material_name: "Wardrobe Hanger 3m", category: "Wardrobe Accessories", item_type: "hardware", unit: "length", unit_price: 120, is_active: true },
  { id: "h18", material_name: "Wardrobe Hanger Corner", category: "Wardrobe Accessories", item_type: "hardware", unit: "piece", unit_price: 6, is_active: true },
  { id: "h19", material_name: "Light Strip", category: "Lighting", item_type: "hardware", unit: "length", unit_price: 75, is_active: true },
  { id: "h20", material_name: "Light Strip Case 3m", category: "Lighting", item_type: "hardware", unit: "length", unit_price: 70, is_active: true },
  { id: "h21", material_name: "Power Supply", category: "Lighting", item_type: "hardware", unit: "piece", unit_price: 150, is_active: true },
  { id: "h22", material_name: "Glue", category: "Consumables", item_type: "hardware", unit: "piece", unit_price: 50, is_active: true },

  { id: "p1", material_name: "Edging", category: "Processing", item_type: "processing", unit: "cut", unit_price: 6, is_active: true },
  { id: "p2", material_name: "Cutting", category: "Processing", item_type: "processing", unit: "board", unit_price: 20, is_active: true },
  { id: "p3", material_name: "Grooving", category: "Processing", item_type: "processing", unit: "board", unit_price: 10, is_active: true },

  { id: "a1", material_name: "PVC Panel 15 × 240cm", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 100, is_active: true },
  { id: "a2", material_name: "Cutlery Tray 60cm", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 170, is_active: true },
  { id: "a3", material_name: "Cutlery Tray 90cm", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 250, is_active: true },
  { id: "a4", material_name: "Pull-down Plate Rack 60cm", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 2000, is_active: true },
  { id: "a5", material_name: "Pull-down Plate Rack 70cm", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 2200, is_active: true },
  { id: "a6", material_name: "Pull-down Plate Rack 90cm", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 2400, is_active: true },
  { id: "a7", material_name: "Retractable Single Waste Bin 20L", category: "Waste Bins", item_type: "accessory", unit: "piece", unit_price: 650, is_active: true },
  { id: "a8", material_name: "Retractable Double Waste Bin 30L", category: "Waste Bins", item_type: "accessory", unit: "piece", unit_price: 950, is_active: true },
  { id: "a9", material_name: "Retractable Single Waste Bin 40L", category: "Waste Bins", item_type: "accessory", unit: "piece", unit_price: 1200, is_active: true },
  { id: "a10", material_name: "Supermarket Pull", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 4500, is_active: true },
  { id: "a11", material_name: "Supermarket Hinge", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 4500, is_active: true },
  { id: "a12", material_name: "Spice Rack 40cm", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 1400, is_active: true },
  { id: "a13", material_name: "Soft-close Lazy Susan", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 1900, is_active: true },
  { id: "a14", material_name: "Pull-down Clothes Hanger 80–90cm", category: "Wardrobe Accessories", item_type: "accessory", unit: "piece", unit_price: 600, is_active: true },
  { id: "a15", material_name: "Bi-fold Hinges for Top Cabinet", category: "Wardrobe Accessories", item_type: "accessory", unit: "pair", unit_price: 1000, is_active: true },
];

const money = (value: number) =>
  new Intl.NumberFormat("en-GH", {
    style: "currency",
    currency: "GHS",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);

const num = (value: string | number) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const sheetAreaM2 = (dimensions?: string) => {
  if (!dimensions) return 0;
  const match = dimensions.match(/(\d+(?:\.\d+)?)\s*[×x]\s*(\d+(?:\.\d+)?)(?:\s*(ft|feet|cm|mm))?/i);
  if (!match) return 0;
  const first = Number(match[1]);
  const second = Number(match[2]);
  const unit = (match[3] || "ft").toLowerCase();
  const factor = unit === "ft" || unit === "feet" ? 0.3048 : unit === "mm" ? 0.001 : 0.01;
  return first * factor * second * factor;
};

const makeId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const makeDivision = (type: CabinetType = "BC"): Division => ({
  id: makeId(),
  type,
  width: 60,
  quantity: 1,
  height: type === "TC" ? 220 : type === "UC" ? 70 : 85,
  depth: type === "UC" ? 35 : 60,
  doors: type === "DC" ? 0 : 2,
  drawers: type === "DC" ? 3 : 0,
  shelves: type === "DC" ? 0 : 1,
  glassDoors: 0,
});

const makeWall = (index: number): WallRun => ({
  id: makeId(),
  name: `Wall ${index + 1}`,
  length: "",
  divisions: [makeDivision("BC")],
});

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder = "",
  min,
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  min?: number;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-black/45">
        {label}
      </span>
      <input
        type={type}
        min={min}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#910B0A] focus:ring-2 focus:ring-[#910B0A]/10"
      />
    </label>
  );
}

function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="rounded-2xl border border-black/[0.06] bg-white p-5">
      <p className="text-xs font-medium text-black/45">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-black/35">{note}</p>
    </div>
  );
}

export default function PricingAndQuotationsPage() {
  const [activeTab, setActiveTab] = useState("Overview");
  const [catalogue, setCatalogue] = useState<CatalogueItem[]>(initialCatalogue);
  const [quotes, setQuotes] = useState<SavedQuote[]>([]);
  const [search, setSearch] = useState("");
  const [catalogueFilter, setCatalogueFilter] = useState("all");

  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [projectName, setProjectName] = useState("");
  const [projectType, setProjectType] = useState("Kitchen");
  const [projectLocation, setProjectLocation] = useState("");
  const [issuer, setIssuer] = useState("KBX Spatial Atelier");

  const [walls, setWalls] = useState<WallRun[]>([makeWall(0)]);
  const [roomHeight, setRoomHeight] = useState("240");

  const [boardSelectionByType, setBoardSelectionByType] = useState<Record<CabinetType, string>>({
    BC: "m2",
    DC: "m2",
    UC: "m2",
    TC: "m2",
  });
  const [boardQuantities, setBoardQuantities] = useState<Record<string, string>>({});
  const [backPanelSheets, setBackPanelSheets] = useState("");
  const [worktopLength, setWorktopLength] = useState("0");
  const [worktopDepth, setWorktopDepth] = useState("60");
  const [worktopSheets, setWorktopSheets] = useState("");

  const [edgingCount, setEdgingCount] = useState("0");
  const [cuttingCount, setCuttingCount] = useState("0");
  const [groovingCount, setGroovingCount] = useState("0");

  const [hingeOverride, setHingeOverride] = useState("");
  const [drawerRailOverride, setDrawerRailOverride] = useState("");
  const [shelfPinOverride, setShelfPinOverride] = useState("");
  const [legOverride, setLegOverride] = useState("");

  const [glassItems, setGlassItems] = useState<
    { id: string; width: string; height: string; quantity: string }[]
  >([]);
  const [glassProfileLengths, setGlassProfileLengths] = useState("0");

  const [labour, setLabour] = useState("0");
  const [stoneLabour, setStoneLabour] = useState("0");
  const [plumbing, setPlumbing] = useState("0");
  const [electrical, setElectrical] = useState("0");
  const [glassLabour, setGlassLabour] = useState("0");
  const [transport, setTransport] = useState("0");
  const [serviceCharge, setServiceCharge] = useState("0");

  const [accessorySearch, setAccessorySearch] = useState("");
  const [selectedAccessories, setSelectedAccessories] = useState<Record<string, number>>({});
  const [manualLines, setManualLines] = useState<QuoteLine[]>([]);

  const [editingItem, setEditingItem] = useState<CatalogueItem | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    try {
      const savedCatalogue = localStorage.getItem(CATALOGUE_KEY);
      const savedQuotes = localStorage.getItem(QUOTATIONS_KEY);
      if (savedCatalogue) {
        const parsed = JSON.parse(savedCatalogue);
        if (Array.isArray(parsed) && parsed.length) setCatalogue(parsed);
      }
      if (savedQuotes) {
        const parsed = JSON.parse(savedQuotes);
        if (Array.isArray(parsed)) setQuotes(parsed);
      }
    } catch {
      // Retain the default catalogue if browser storage is unavailable.
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CATALOGUE_KEY, JSON.stringify(catalogue));
    } catch {
      // Browser storage may be unavailable.
    }
  }, [catalogue]);

  useEffect(() => {
    try {
      localStorage.setItem(QUOTATIONS_KEY, JSON.stringify(quotes));
    } catch {
      // Browser storage may be unavailable.
    }
  }, [quotes]);

  const activeCatalogue = useMemo(
    () => catalogue.filter((item) => item.is_active),
    [catalogue]
  );

  const itemById = (id: string) => catalogue.find((item) => item.id === id);

  const findPrice = (name: string) =>
    activeCatalogue.find(
      (item) => item.material_name.toLowerCase() === name.toLowerCase()
    )?.unit_price || 0;

  const updateWall = (wallId: string, updater: (wall: WallRun) => WallRun) => {
    setWalls((previous) =>
      previous.map((wall) => (wall.id === wallId ? updater(wall) : wall))
    );
  };

  const updateDivision = (
    wallId: string,
    divisionId: string,
    changes: Partial<Division>
  ) => {
    updateWall(wallId, (wall) => ({
      ...wall,
      divisions: wall.divisions.map((division) =>
        division.id === divisionId ? { ...division, ...changes } : division
      ),
    }));
  };

  const totalWallLength = walls.reduce((sum, wall) => sum + num(wall.length), 0);
  const totalWallArea = (totalWallLength * num(roomHeight)) / 10000;

  const divisions = walls.flatMap((wall) => wall.divisions);

  const divisionTotals = divisions.reduce(
    (totals, division) => {
      const count = num(division.quantity);
      totals.units += count;
      totals.doors += num(division.doors) * count;
      totals.drawers += num(division.drawers) * count;
      totals.shelves += num(division.shelves) * count;
      totals.glassDoors += num(division.glassDoors) * count;
      return totals;
    },
    { units: 0, doors: 0, drawers: 0, shelves: 0, glassDoors: 0 }
  );

  const calculatedHinges = divisions.reduce((sum, division) => {
    const hingesPerDoor = num(division.height) > 180 ? 4 : 3;
    return sum + num(division.quantity) * num(division.doors) * hingesPerDoor;
  }, 0);

  const calculatedDrawerRails = divisionTotals.drawers;
  const calculatedShelfPins = divisionTotals.shelves * 4;

  const calculatedLegSets = Math.ceil(
    divisions
      .filter((division) => division.type === "BC" || division.type === "DC")
      .reduce((sum, division) => sum + num(division.quantity), 0) * 2
  );

  // Preliminary 18mm board estimate from cabinet components, allocated by cabinet type.
  // This is an area estimate with a waste allowance, not an optimized cutting layout.
  const cabinetTypes: CabinetType[] = ["BC", "DC", "UC", "TC"];
  const boardCatalogue = activeCatalogue.filter(
    (item) =>
      item.category === "Boards" &&
      item.item_type === "material" &&
      !item.material_name.toLowerCase().includes("back panel") &&
      (item.thickness?.toLowerCase().includes("18") || item.material_name.toLowerCase().includes("18mm")) &&
      sheetAreaM2(item.dimensions) > 0
  );

  const cabinetBoardAreas = divisions.reduce(
    (totals, division) => {
      const count = num(division.quantity);
      const width = num(division.width);
      const height = num(division.height);
      const depth = num(division.depth);
      const shelves = division.type === "DC" ? 0 : num(division.shelves);
      const doors = division.type === "DC" ? 0 : Math.max(0, num(division.doors) - num(division.glassDoors));
      const drawers = division.type === "DC" ? num(division.drawers) : 0;

      // Carcass: two sides, top and bottom, plus configured fixed/adjustable shelves.
      const carcassArea = (2 * height * depth + 2 * width * depth + shelves * width * depth) / 10000;
      // Solid doors only; glass doors are excluded from 18mm board area.
      const doorArea = doors > 0 ? (width * height * (doors / Math.max(1, num(division.doors)))) / 10000 : 0;
      // Drawer fronts use a preliminary 15cm front height per drawer.
      const drawerFrontArea = (drawers * width * 15) / 10000;
      // Drawer box sides and front/back, using a 12cm nominal box height.
      const drawerBoxArea = drawers * ((2 * depth * 12 + 2 * Math.max(0, width - 8) * 12) / 10000);
      totals[division.type] += (carcassArea + doorArea + drawerFrontArea + drawerBoxArea) * count;
      return totals;
    },
    { BC: 0, DC: 0, UC: 0, TC: 0 } as Record<CabinetType, number>
  );

  const boardAllocations = cabinetTypes.flatMap((type) => {
    const boardId = boardSelectionByType[type];
    const item = boardCatalogue.find((entry) => entry.id === boardId);
    if (!item || cabinetBoardAreas[type] <= 0) return [];
    const sheetArea = sheetAreaM2(item.dimensions);
    const automaticSheets = Math.ceil((cabinetBoardAreas[type] * 1.15) / sheetArea);
    const overrideKey = `${type}:${boardId}`;
    const override = boardQuantities[overrideKey];
    const quantity = override !== undefined && override.trim() !== "" ? num(override) : automaticSheets;
    return [{ type, boardId, item, area: cabinetBoardAreas[type], automaticSheets, quantity }];
  });

  const boardLines: QuoteLine[] = boardAllocations
    .filter((allocation) => allocation.quantity > 0)
    .map((allocation) => ({
      id: `board-${allocation.type}-${allocation.boardId}`,
      description: `${allocation.item.material_name} — ${allocation.type} cabinets`,
      quantity: allocation.quantity,
      unit: allocation.item.unit,
      unitPrice: allocation.item.unit_price,
      group: "material",
    }));

  const total18mmBoardArea = Object.values(cabinetBoardAreas).reduce((sum, area) => sum + area, 0);

  const backPanelItem = activeCatalogue.find(
    (item) => item.material_name.toLowerCase().includes("back panel")
  );

  const backPanelAreaM2 = divisions.reduce(
    (sum, division) => sum + (num(division.width) * num(division.height) * num(division.quantity)) / 10000,
    0
  );
  const backPanelSheetArea = sheetAreaM2(backPanelItem?.dimensions);
  const estimatedBackPanelSheets = backPanelSheetArea
    ? Math.ceil((backPanelAreaM2 * 1.10) / backPanelSheetArea)
    : 0;
  const backPanelQuantity = backPanelSheets.trim() === ""
    ? estimatedBackPanelSheets
    : num(backPanelSheets);

  const backPanelLines: QuoteLine[] =
    backPanelQuantity > 0 && backPanelItem
      ? [{
          id: "back-panel",
          description: backPanelItem.material_name,
          quantity: backPanelQuantity,
          unit: backPanelItem.unit,
          unitPrice: backPanelItem.unit_price,
          group: "material",
        }]
      : [];

  const worktopItem = activeCatalogue.find(
    (item) => item.material_name.toLowerCase() === "worktop stone"
  );

  const worktopDimensions = (worktopItem?.dimensions || "").match(
    /(\d+(?:\.\d+)?)\s*[×x]\s*(\d+(?:\.\d+)?)/i
  );

  const worktopSheetArea = worktopDimensions
    ? Number(worktopDimensions[1]) * Number(worktopDimensions[2]) * 0.092903
    : 0;

  const worktopArea = (num(worktopLength) * num(worktopDepth)) / 10000;
  const estimatedWorktopSheets = worktopSheetArea
    ? Math.ceil((worktopArea * 1.1) / worktopSheetArea)
    : 0;

  const worktopQuantity = worktopSheets.trim() === ""
    ? estimatedWorktopSheets
    : num(worktopSheets);

  const worktopLines: QuoteLine[] =
    worktopQuantity > 0 && worktopItem
      ? [{
          id: "worktop",
          description: worktopItem.material_name,
          quantity: worktopQuantity,
          unit: worktopItem.unit,
          unitPrice: worktopItem.unit_price,
          group: "material",
        }]
      : [];

  const glassItem = activeCatalogue.find(
    (item) => item.material_name.toLowerCase() === "glass"
  );

  const glassLines: QuoteLine[] = glassItems.flatMap((glass) => {
    const width = num(glass.width);
    const height = num(glass.height);
    const quantity = num(glass.quantity);

    if (!glassItem || !width || !height || !quantity) return [];

    const referenceArea = 40 * 280;
    const requestedArea = width * height;
    const pricePerPiece = glassItem.unit_price * (requestedArea / referenceArea);

    return [{
      id: `glass-${glass.id}`,
      description: `Glass ${width} × ${height}cm`,
      quantity,
      unit: "piece",
      unitPrice: pricePerPiece,
      group: "material",
    }];
  });

  const hardwareLines: QuoteLine[] = [
    {
      id: "hinges",
      description: "Hinges",
      quantity: num(hingeOverride) || calculatedHinges,
      unit: "pair",
      unitPrice: findPrice("Hinges"),
      group: "hardware",
    },
    {
      id: "drawer-rails",
      description: "Undermount Drawer Rails",
      quantity: num(drawerRailOverride) || calculatedDrawerRails,
      unit: "pair",
      unitPrice: findPrice("Undermount Drawer Rails"),
      group: "hardware",
    },
    {
      id: "shelf-pins",
      description: "Shelf Pins",
      quantity: num(shelfPinOverride) || calculatedShelfPins,
      unit: "piece",
      unitPrice: findPrice("Shelf Pins"),
      group: "hardware",
    },
    {
      id: "cabinet-legs",
      description: "Cabinet Legs",
      quantity: num(legOverride) || calculatedLegSets,
      unit: "set of 4",
      unitPrice: findPrice("Cabinet Legs"),
      group: "hardware",
    },
    {
      id: "screws",
      description: "Screws Allowance",
      quantity: 1,
      unit: "allowance",
      unitPrice: findPrice("Screws Allowance") || 200,
      group: "hardware",
    },
  ];

  const glassProfileItem = activeCatalogue.find(
    (item) => item.material_name.toLowerCase() === "aluminium glass profile with handle 3m"
  );

  const glassProfileLines: QuoteLine[] =
    num(glassProfileLengths) > 0 && glassProfileItem
      ? [{
          id: "glass-profiles",
          description: glassProfileItem.material_name,
          quantity: num(glassProfileLengths),
          unit: glassProfileItem.unit,
          unitPrice: glassProfileItem.unit_price,
          group: "hardware",
        }]
      : [];

  const processingLines: QuoteLine[] = [
    {
      id: "edging",
      description: "Edging",
      quantity: num(edgingCount),
      unit: "cut",
      unitPrice: findPrice("Edging"),
      group: "processing",
    },
    {
      id: "cutting",
      description: "Cutting",
      quantity: num(cuttingCount),
      unit: "board",
      unitPrice: findPrice("Cutting"),
      group: "processing",
    },
    {
      id: "grooving",
      description: "Grooving",
      quantity: num(groovingCount),
      unit: "board",
      unitPrice: findPrice("Grooving"),
      group: "processing",
    },
  ];

  const accessoryLines: QuoteLine[] = Object.entries(selectedAccessories)
    .map(([id, quantity]) => {
      const item = itemById(id);
      return item && quantity > 0
        ? {
            id: `accessory-${id}`,
            description: item.material_name,
            quantity,
            unit: item.unit,
            unitPrice: item.unit_price,
            group: "accessory",
          }
        : null;
    })
    .filter((line): line is QuoteLine => line !== null);

  const labourLines: QuoteLine[] = [
    { id: "labour", description: "Cabinet fabrication & installation", quantity: num(labour), unit: "job", unitPrice: 1, group: "labour" },
    { id: "stone-labour", description: "Stone installation", quantity: num(stoneLabour), unit: "job", unitPrice: 1, group: "labour" },
    { id: "plumbing", description: "Plumbing", quantity: num(plumbing), unit: "job", unitPrice: 1, group: "labour" },
    { id: "electrical", description: "Electrical", quantity: num(electrical), unit: "job", unitPrice: 1, group: "labour" },
    { id: "glass-labour", description: "Glass fixing", quantity: num(glassLabour), unit: "job", unitPrice: 1, group: "labour" },
    { id: "transport", description: "Transport", quantity: num(transport), unit: "job", unitPrice: 1, group: "transport" },
    { id: "service", description: "KBX service charge", quantity: num(serviceCharge), unit: "job", unitPrice: 1, group: "labour" },
  ].filter((line) => line.quantity > 0);

  const allLines = [
    ...boardLines,
    ...backPanelLines,
    ...worktopLines,
    ...glassLines,
    ...hardwareLines.filter((line) => line.quantity > 0),
    ...glassProfileLines,
    ...processingLines.filter((line) => line.quantity > 0),
    ...accessoryLines,
    ...labourLines,
    ...manualLines,
  ];

  const lineTotal = (line: QuoteLine) =>
    line.group === "labour" || line.group === "transport"
      ? line.quantity
      : line.quantity * line.unitPrice;

  const mainProjectCost = allLines
    .filter((line) => line.group !== "accessory")
    .reduce((sum, line) => sum + lineTotal(line), 0);

  const accessoryTotal = accessoryLines.reduce(
    (sum, line) => sum + lineTotal(line),
    0
  );

  const markup = mainProjectCost * 0.1;
  const discount = (mainProjectCost + markup) * 0.07;
  const adjustedMain = mainProjectCost + markup - discount;
  const grandTotal = adjustedMain + accessoryTotal;

  const saveQuote = () => {
    if (!clientName.trim()) {
      setNotice("Enter the client's name before saving.");
      return;
    }

    const number = `KBX-${new Date().getFullYear()}-${String(quotes.length + 1).padStart(4, "0")}`;

    const quote: SavedQuote = {
      id: makeId(),
      number,
      date: new Date().toISOString(),
      client: clientName,
      project: projectName || projectType,
      total: grandTotal,
      status: "Draft",
      lines: allLines.map((line) => ({ ...line })),
      phone: clientPhone,
      email: clientEmail,
      location: projectLocation,
    };

    setQuotes((previous) => [quote, ...previous]);
    setNotice(`Quotation ${number} saved in this browser.`);
  };

  const downloadQuoteSummary = () => {
    const rows = allLines.map(
      (line) =>
        `${line.description} | ${line.quantity} ${line.unit} | ${money(lineTotal(line))}`
    ).join("\n");

    const content = [
      "KBX SPATIAL ATELIER",
      "INTERNAL ESTIMATE",
      `Client: ${clientName}`,
      `Phone: ${clientPhone}`,
      `Email: ${clientEmail}`,
      `Project: ${projectName || projectType}`,
      `Location: ${projectLocation}`,
      `Prepared by: ${issuer}`,
      "",
      rows,
      "",
      `Main project cost: ${money(mainProjectCost)}`,
      `Markup (10%): ${money(markup)}`,
      `Discount (7%): -${money(discount)}`,
      `Accessories: ${money(accessoryTotal)}`,
      `TOTAL: ${money(grandTotal)}`,
      "",
      "Payment terms: 70% deposit to commence, 30% during installation.",
      "Estimate only—not fabrication-ready drawings or cut list.",
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `KBX-${(clientName || "quotation").replace(/\s+/g, "-")}-estimate.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const saveCatalogueItem = (item: CatalogueItem) => {
    setCatalogue((previous) => {
      const exists = previous.some((entry) => entry.id === item.id);
      return exists
        ? previous.map((entry) => entry.id === item.id ? item : entry)
        : [...previous, item];
    });
    setEditingItem(null);
    setNotice("Catalogue item saved.");
  };

  const addManualLine = () => {
    setManualLines((previous) => [
      ...previous,
      {
        id: makeId(),
        description: "Additional item",
        quantity: 1,
        unit: "job",
        unitPrice: 0,
        group: "material",
      },
    ]);
  };

  return (
    <main className="min-h-screen bg-[#f6f6f4] text-[#171717]">
      <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <Image
              src="/kbx-logo.svg"
              alt="KBX Spatial Atelier"
              width={42}
              height={42}
              className="h-10 w-10 object-contain"
            />
            <div>
              <p className="text-sm font-bold tracking-wide">KBX SPATIAL ATELIER</p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-black/40">
                Pricing & quotations
              </p>
            </div>
          </div>
          <Link
            href="/admin"
            className="rounded-full border border-black/10 px-4 py-2 text-xs font-semibold transition hover:border-[#910B0A] hover:text-[#910B0A]"
          >
            Back to Admin
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8">
        <div className="mb-8 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#910B0A]">
              KBX management
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Pricing & quotations
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-black/45">
              Estimate materials, cabinet hardware, accessories, labour and project costs.
            </p>
          </div>
          <button
            onClick={() => setActiveTab("New Quotation")}
            className="rounded-full bg-[#910B0A] px-6 py-3 text-sm font-semibold text-white hover:opacity-90"
          >
            + Create quotation
          </button>
        </div>

        <nav className="mb-8 flex gap-2 overflow-x-auto border-b border-black/10 pb-3">
          {["Overview", "New Quotation", "Materials & Accessories", "Quotation History"].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`whitespace-nowrap rounded-full px-4 py-2.5 text-xs font-semibold transition ${
                activeTab === tab
                  ? "bg-[#171717] text-white"
                  : "bg-white text-black/55 hover:bg-black/[0.04]"
              }`}
            >
              {tab}
            </button>
          ))}
        </nav>

        {notice && (
          <div className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-[#910B0A]/15 bg-white px-5 py-3 text-sm">
            <span>{notice}</span>
            <button onClick={() => setNotice("")} className="text-xs font-semibold text-[#910B0A]">
              Dismiss
            </button>
          </div>
        )}

        {activeTab === "Overview" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat label="Saved quotations" value={String(quotes.length)} note="Saved in this browser" />
              <Stat label="Catalogue items" value={String(activeCatalogue.length)} note="Active materials and accessories" />
              <Stat label="Latest quotation" value={quotes[0] ? money(quotes[0].total) : "—"} note={quotes[0]?.client || "No quotation saved"} />
              <Stat label="Estimator" value="Ready" note="Wall runs, divisions and materials" />
            </div>

            <div className="mt-8 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
              <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Workflow</p>
                <h2 className="mt-2 text-xl font-semibold">Create a project estimate</h2>
                <p className="mt-2 max-w-xl text-sm leading-6 text-black/45">
                Enter the client&apos;s details , configure each wall and cabinet division,
                  select materials and accessories, then review the costing.
                </p>
                <button onClick={() => setActiveTab("New Quotation")} className="mt-6 rounded-full bg-[#910B0A] px-5 py-3 text-xs font-semibold text-white">
                  Start new quotation
                </button>
              </section>
              <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Important</p>
                <h2 className="mt-2 text-xl font-semibold">Estimation disclaimer</h2>
                <p className="mt-3 text-sm leading-6 text-black/55">
                  Quantities are preliminary estimates. Confirm dimensions, board
                  layouts, grain direction, joints and hardware specifications before
                  ordering materials or starting production.
                </p>
                <p className="mt-4 rounded-xl bg-[#f7f7f5] p-3 text-xs font-semibold leading-5">
                  Estimate only—not fabrication-ready drawings or cut list.
                </p>
              </section>
            </div>

            <section className="mt-8 rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">Recent quotations</h2>
                <button onClick={() => setActiveTab("Quotation History")} className="text-xs font-semibold text-[#910B0A]">
                  View history →
                </button>
              </div>
              {quotes.length === 0 ? (
                <p className="py-10 text-center text-sm text-black/40">No quotations saved yet.</p>
              ) : (
                <div className="mt-5 space-y-3">
                  {quotes.slice(0, 5).map((quote) => (
                    <div key={quote.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f7f7f5] p-4">
                      <div>
                        <p className="text-sm font-semibold">{quote.client}</p>
                        <p className="mt-1 text-xs text-black/45">{quote.number} · {quote.project}</p>
                      </div>
                      <p className="text-sm font-semibold">{money(quote.total)}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === "New Quotation" && (
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_370px]">
            <div className="space-y-6">
              <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Step 01</p>
                <h2 className="mt-2 text-lg font-semibold">Client & project information</h2>
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <Field label="Client name" value={clientName} onChange={setClientName} />
                  <Field label="Phone number" value={clientPhone} onChange={setClientPhone} />
                  <Field label="Email address" value={clientEmail} onChange={setClientEmail} />
                  <Field label="Project name" value={projectName} onChange={setProjectName} />
                  <label className="block">
                    <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-black/45">Project type</span>
                    <select value={projectType} onChange={(e) => setProjectType(e.target.value)} className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm">
                      {["Kitchen", "Wardrobe", "Walk-in Closet", "TV Unit", "Bedroom", "Full Interior", "Office", "Other"].map((type) => <option key={type}>{type}</option>)}
                    </select>
                  </label>
                  <Field label="Project location" value={projectLocation} onChange={setProjectLocation} />
                  <Field label="Prepared by" value={issuer} onChange={setIssuer} />
                  <Field label="Room height (cm)" value={roomHeight} onChange={setRoomHeight} type="number" min={1} />
                </div>
              </section>

              <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Step 02</p>
                    <h2 className="mt-2 text-lg font-semibold">Wall runs & room dimensions</h2>
                    <p className="mt-1 text-xs text-black/45">Enter each wall length separately. Maximum five walls.</p>
                  </div>
                  <span className="rounded-full bg-[#f7f7f5] px-3 py-2 text-xs font-semibold">{walls.length} / 5 walls</span>
                </div>

                <div className="mt-5 space-y-3">
                  {walls.map((wall, index) => (
                    <div key={wall.id} className="grid gap-3 rounded-2xl border border-black/[0.07] p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                      <Field label={`Wall ${index + 1} name`} value={wall.name} onChange={(value) => updateWall(wall.id, (current) => ({ ...current, name: value }))} />
                      <Field label="Wall length (cm)" value={wall.length} onChange={(value) => updateWall(wall.id, (current) => ({ ...current, length: value }))} type="number" min={0} placeholder="e.g. 320" />
                      <button disabled={walls.length === 1} onClick={() => setWalls((previous) => previous.filter((item) => item.id !== wall.id))} className="rounded-xl border border-red-200 px-4 py-3 text-xs font-semibold text-red-600 disabled:opacity-30">
                        Remove
                      </button>
                    </div>
                  ))}
                </div>

                <button disabled={walls.length >= 5} onClick={() => setWalls((previous) => [...previous, makeWall(previous.length)])} className="mt-4 rounded-full border border-[#910B0A]/25 px-5 py-2.5 text-xs font-semibold text-[#910B0A] disabled:opacity-30">
                  + Add another wall
                </button>

                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-[#f7f7f5] p-4">
                    <p className="text-xs text-black/45">Combined wall length</p>
                    <p className="mt-2 text-xl font-semibold">{totalWallLength.toFixed(1)} cm</p>
                  </div>
                  <div className="rounded-2xl bg-[#f7f7f5] p-4">
                    <p className="text-xs text-black/45">Room height</p>
                    <p className="mt-2 text-xl font-semibold">{num(roomHeight).toFixed(1)} cm</p>
                  </div>
                  <div className="rounded-2xl bg-[#f7f7f5] p-4">
                    <p className="text-xs text-black/45">Combined wall area</p>
                    <p className="mt-2 text-xl font-semibold">{totalWallArea.toFixed(2)} m²</p>
                  </div>
                </div>
                <p className="mt-3 text-[11px] leading-5 text-black/40">
                  Wall area is a room measurement reference. It is not the actual cabinet board surface area.
                </p>
              </section>

              <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Step 03</p>
                <h2 className="mt-2 text-lg font-semibold">Cabinet divisions</h2>
                <p className="mt-1 text-xs leading-5 text-black/45">
                  Add the cabinet units planned for each wall. Mix base, drawer, upper and tall cabinets.
                </p>

                <div className="mt-5 space-y-6">
                  {walls.map((wall, wallIndex) => (
                    <div key={wall.id} className="rounded-2xl border border-black/[0.07] p-4 sm:p-5">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-semibold">{wall.name || `Wall ${wallIndex + 1}`}</h3>
                          <p className="mt-1 text-xs text-black/45">Wall length: {num(wall.length)} cm</p>
                        </div>
                        <button onClick={() => updateWall(wall.id, (current) => ({ ...current, divisions: [...current.divisions, makeDivision("BC")] }))} className="rounded-full border border-[#910B0A]/25 px-4 py-2 text-xs font-semibold text-[#910B0A]">
                          + Add cabinet division
                        </button>
                      </div>

                      <div className="space-y-4">
                        {wall.divisions.map((division, index) => (
                          <div key={division.id} className="rounded-xl bg-[#f7f7f5] p-4">
                            <div className="mb-4 flex items-center justify-between">
                              <p className="text-xs font-bold uppercase tracking-wider">Division {index + 1}</p>
                              <button onClick={() => updateWall(wall.id, (current) => ({ ...current, divisions: current.divisions.filter((item) => item.id !== division.id) }))} className="text-xs font-semibold text-red-600">
                                Remove
                              </button>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                              <label className="block">
                                <span className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-black/45">Cabinet type</span>
                                <select value={division.type} onChange={(e) => {
                                  const type = e.target.value as CabinetType;
                                  const defaults = makeDivision(type);
                                  updateDivision(wall.id, division.id, { type, height: defaults.height, depth: defaults.depth, drawers: defaults.drawers, doors: defaults.doors, shelves: defaults.shelves, glassDoors: 0 });
                                }} className="w-full rounded-xl border border-black/10 bg-white px-3 py-3 text-sm">
                                  <option value="BC">Base cabinet (BC)</option>
                                  <option value="DC">Drawer cabinet (DC)</option>
                                  <option value="UC">Upper cabinet (UC)</option>
                                  <option value="TC">Tall cabinet (TC)</option>
                                </select>
                              </label>

                              <label className="block">
                                <span className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-black/45">Width (cm)</span>
                                <select value={division.width} onChange={(e) => updateDivision(wall.id, division.id, { width: Number(e.target.value) })} className="w-full rounded-xl border border-black/10 bg-white px-3 py-3 text-sm">
                                  {[30, 40, 50, 60, 80, 90, 100, 120].map((width) => <option key={width} value={width}>{width} cm</option>)}
                                </select>
                              </label>

                              <Field label="Quantity" value={division.quantity} onChange={(v) => updateDivision(wall.id, division.id, { quantity: num(v) })} type="number" min={1} />
                              <Field label="Cabinet height (cm)" value={division.height} onChange={(v) => updateDivision(wall.id, division.id, { height: num(v) })} type="number" min={1} />
                              <Field label="Cabinet depth (cm)" value={division.depth} onChange={(v) => updateDivision(wall.id, division.id, { depth: num(v) })} type="number" min={1} />
                              {division.type !== "DC" && (
                                <>
                                  <Field label="Doors per cabinet" value={division.doors} onChange={(v) => updateDivision(wall.id, division.id, { doors: num(v), glassDoors: Math.min(division.glassDoors, num(v)) })} type="number" min={0} />
                                  <Field label="Shelves per cabinet" value={division.shelves} onChange={(v) => updateDivision(wall.id, division.id, { shelves: num(v) })} type="number" min={0} />
                                  <Field label="Glass doors per cabinet" value={division.glassDoors} onChange={(v) => updateDivision(wall.id, division.id, { glassDoors: Math.min(num(v), num(division.doors)) })} type="number" min={0} />
                                </>
                              )}
                              {division.type === "DC" && (
                                <Field label="Drawers per cabinet" value={division.drawers} onChange={(v) => updateDivision(wall.id, division.id, { drawers: num(v), doors: 0, shelves: 0, glassDoors: 0 })} type="number" min={1} />
                              )}
                            </div>
                            {division.glassDoors > 0 && (
                              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                                Enter the actual glass dimensions in the Glass section below to calculate the glass cost.
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-4">
                  <Stat label="Cabinet units" value={String(divisionTotals.units)} note="Total units" />
                  <Stat label="Doors" value={String(divisionTotals.doors)} note="Configured doors" />
                  <Stat label="Drawers" value={String(divisionTotals.drawers)} note="Configured drawers" />
                  <Stat label="Glass doors" value={String(divisionTotals.glassDoors)} note="Configured glass doors" />
                </div>
              </section>

              <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Step 04</p>
                <h2 className="mt-2 text-lg font-semibold">Boards & worktop materials</h2>
                <p className="mt-1 text-xs text-black/45">Select the board types used in this project. Enter a quantity to override the preliminary estimate.</p>

                <div className="mt-5 space-y-4">
                  {cabinetTypes.map((type) => {
                    const selectedId = boardSelectionByType[type];
                    const selectedItem = boardCatalogue.find((item) => item.id === selectedId);
                    const allocation = boardAllocations.find((entry) => entry.type === type);
                    const overrideKey = `${type}:${selectedId}`;
                    return (
                      <div key={type} className="rounded-2xl border border-black/[0.07] p-4">
                        <div className="grid gap-3 sm:grid-cols-[1fr_1fr] sm:items-end">
                          <label className="block">
                            <span className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-black/45">{type} board selection</span>
                            <select
                              value={selectedId}
                              onChange={(e) => setBoardSelectionByType((previous) => ({ ...previous, [type]: e.target.value }))}
                              className="w-full rounded-xl border border-black/10 bg-white px-3 py-3 text-sm"
                            >
                              <option value="">Select board</option>
                              {boardCatalogue.map((item) => (
                                <option key={item.id} value={item.id}>{item.material_name} · {item.dimensions || "Sheet size not set"}</option>
                              ))}
                            </select>
                          </label>
                          <Field
                            label={`Sheets override · Auto ${allocation?.automaticSheets ?? 0}`}
                            value={boardQuantities[overrideKey] || ""}
                            onChange={(value) => setBoardQuantities((previous) => ({ ...previous, [overrideKey]: value }))}
                            type="number"
                            min={0}
                            placeholder="Use automatic estimate"
                          />
                        </div>
                        <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-black/50">
                          <span>Estimated component area: {(cabinetBoardAreas[type] || 0).toFixed(2)} m²</span>
                          <span>{selectedItem ? `${money(selectedItem.unit_price)} / ${selectedItem.unit}` : "Choose a board"}</span>
                          <strong className="text-[#910B0A]">{allocation?.quantity ?? 0} sheet(s)</strong>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 rounded-xl bg-[#f7f7f5] p-4 text-xs leading-5 text-black/55">
                  Each cabinet category has its own board selection and sheet estimate. The estimate includes a 15% waste allowance. It uses approximate component areas and does not optimize part nesting, grain direction, kerf or workshop cutting constraints.
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <Field label={`4mm back-panel sheets (estimated ${estimatedBackPanelSheets})`} value={backPanelSheets} onChange={setBackPanelSheets} type="number" min={0} placeholder="Automatic estimate" />
                  <Field label="Worktop length (cm)" value={worktopLength} onChange={setWorktopLength} type="number" min={0} />
                  <Field label="Worktop depth (cm)" value={worktopDepth} onChange={setWorktopDepth} type="number" min={0} />
                  <Field label={`Worktop sheets (estimated ${estimatedWorktopSheets})`} value={worktopSheets} onChange={setWorktopSheets} type="number" min={0} placeholder="Automatic estimate" />
                </div>
                <p className="mt-3 text-[11px] leading-5 text-black/40">
                  Worktop sheets are estimated from the entered length and depth with a 10% allowance. You can override the quantity. Back-panel sheets are estimated across all configured cabinet divisions with a 10% allowance; enter a value only to override.
                </p>
              </section>

              <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Step 05</p>
                <h2 className="mt-2 text-lg font-semibold">Glass dimensions & quantity</h2>
                <p className="mt-1 text-xs leading-5 text-black/45">
                  The catalogue reference is 40 × 280cm at GH₵350. Each glass entry is priced proportionally by area.
                </p>

                <div className="mt-5 space-y-3">
                  {glassItems.map((glass, index) => (
                    <div key={glass.id} className="grid gap-3 rounded-xl border border-black/[0.07] p-4 sm:grid-cols-[1fr_1fr_1fr_auto]">
                      <Field label={`Glass ${index + 1} width (cm)`} value={glass.width} onChange={(v) => setGlassItems((previous) => previous.map((item) => item.id === glass.id ? { ...item, width: v } : item))} type="number" min={1} />
                      <Field label="Height (cm)" value={glass.height} onChange={(v) => setGlassItems((previous) => previous.map((item) => item.id === glass.id ? { ...item, height: v } : item))} type="number" min={1} />
                      <Field label="Quantity" value={glass.quantity} onChange={(v) => setGlassItems((previous) => previous.map((item) => item.id === glass.id ? { ...item, quantity: v } : item))} type="number" min={1} />
                      <button onClick={() => setGlassItems((previous) => previous.filter((item) => item.id !== glass.id))} className="self-end rounded-xl border border-red-200 px-4 py-3 text-xs font-semibold text-red-600">Remove</button>
                    </div>
                  ))}
                </div>

                <button onClick={() => setGlassItems((previous) => [...previous, { id: makeId(), width: "", height: "", quantity: "1" }])} className="mt-4 rounded-full border border-[#910B0A]/25 px-5 py-2.5 text-xs font-semibold text-[#910B0A]">
                  + Add glass dimension
                </button>

                <div className="mt-5 max-w-xs">
                  <Field label="3m glass profile lengths" value={glassProfileLengths} onChange={setGlassProfileLengths} type="number" min={0} />
                </div>
              </section>

              <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Step 06</p>
                <h2 className="mt-2 text-lg font-semibold">Hardware & processing</h2>
                <p className="mt-1 text-xs leading-5 text-black/45">Suggested quantities are based on your cabinet divisions. Enter a manual quantity to override a suggestion.</p>

                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label={`Hinge pairs (suggested ${calculatedHinges})`} value={hingeOverride} onChange={setHingeOverride} type="number" min={0} placeholder="Automatic" />
                  <Field label={`Drawer rail pairs (suggested ${calculatedDrawerRails})`} value={drawerRailOverride} onChange={setDrawerRailOverride} type="number" min={0} placeholder="Automatic" />
                  <Field label={`Shelf pins (suggested ${calculatedShelfPins})`} value={shelfPinOverride} onChange={setShelfPinOverride} type="number" min={0} placeholder="Automatic" />
                  <Field label={`Cabinet leg sets (suggested ${calculatedLegSets})`} value={legOverride} onChange={setLegOverride} type="number" min={0} placeholder="Automatic" />
                  <Field label="Edging cuts" value={edgingCount} onChange={setEdgingCount} type="number" min={0} />
                  <Field label="Board cutting quantity" value={cuttingCount} onChange={setCuttingCount} type="number" min={0} />
                  <Field label="Grooving quantity" value={groovingCount} onChange={setGroovingCount} type="number" min={0} />
                </div>
                <p className="mt-4 rounded-xl bg-[#f7f7f5] p-3 text-[11px] leading-5 text-black/50">
                  The hinge suggestion uses three hinges per standard-height door and four per door above 180cm. Confirm actual hinge requirements based on door size and weight. Drawer rails are estimated from the drawer count.
                </p>
              </section>

              <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Step 07</p>
                <h2 className="mt-2 text-lg font-semibold">Accessories</h2>
                <p className="mt-1 text-xs text-black/45">Search and add accessories from the catalogue.</p>

                <input value={accessorySearch} onChange={(e) => setAccessorySearch(e.target.value)} placeholder="Search accessories..." className="mt-5 w-full rounded-xl border border-black/10 px-4 py-3 text-sm outline-none focus:border-[#910B0A]" />

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {activeCatalogue.filter((item) => item.item_type === "accessory" && item.material_name.toLowerCase().includes(accessorySearch.toLowerCase())).map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.07] p-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{item.material_name}</p>
                        <p className="mt-1 text-xs text-black/45">{money(item.unit_price)} / {item.unit}</p>
                      </div>
                      <button onClick={() => setSelectedAccessories((previous) => ({ ...previous, [item.id]: (previous[item.id] || 0) + 1 }))} className="rounded-full border border-[#910B0A]/20 px-3 py-2 text-xs font-semibold text-[#910B0A]">
                        Add
                      </button>
                    </div>
                  ))}
                </div>

                {accessoryLines.length > 0 && (
                  <div className="mt-6 border-t border-black/[0.06] pt-5">
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-black/45">Selected accessories</h3>
                    <div className="space-y-3">
                      {accessoryLines.map((line) => {
                        const id = line.id.replace("accessory-", "");
                        return (
                          <div key={line.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                            <span className="min-w-0 flex-1">{line.description}</span>
                            <input type="number" min="0" value={selectedAccessories[id] || 0} onChange={(e) => setSelectedAccessories((previous) => ({ ...previous, [id]: num(e.target.value) }))} className="w-20 rounded-lg border border-black/10 px-2 py-2 text-center" />
                            <span className="w-24 text-right text-xs font-semibold">{money(lineTotal(line))}</span>
                            <button onClick={() => setSelectedAccessories((previous) => { const next = { ...previous }; delete next[id]; return next; })} className="text-xs text-red-600">Remove</button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Step 08</p>
                <h2 className="mt-2 text-lg font-semibold">Labour, transport & service charge</h2>
                <p className="mt-1 text-xs text-black/45">Enter the amounts for this project. Leave unused items at zero.</p>
                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Cabinet fabrication & installation (GH₵)" value={labour} onChange={setLabour} type="number" min={0} />
                  <Field label="Stone installation (GH₵)" value={stoneLabour} onChange={setStoneLabour} type="number" min={0} />
                  <Field label="Plumbing (GH₵)" value={plumbing} onChange={setPlumbing} type="number" min={0} />
                  <Field label="Electrical (GH₵)" value={electrical} onChange={setElectrical} type="number" min={0} />
                  <Field label="Glass fixing (GH₵)" value={glassLabour} onChange={setGlassLabour} type="number" min={0} />
                  <Field label="Transport (GH₵)" value={transport} onChange={setTransport} type="number" min={0} />
                  <Field label="KBX service charge (GH₵)" value={serviceCharge} onChange={setServiceCharge} type="number" min={0} />
                </div>
              </section>

              <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Optional</p>
                    <h2 className="mt-2 text-lg font-semibold">Additional quotation lines</h2>
                  </div>
                  <button onClick={addManualLine} className="rounded-full border border-[#910B0A]/25 px-4 py-2 text-xs font-semibold text-[#910B0A]">+ Add line</button>
                </div>

                {manualLines.map((line) => (
                  <div key={line.id} className="mt-4 grid gap-3 rounded-xl bg-[#f7f7f5] p-4 sm:grid-cols-4">
                    <Field label="Description" value={line.description} onChange={(v) => setManualLines((previous) => previous.map((item) => item.id === line.id ? { ...item, description: v } : item))} />
                    <Field label="Quantity" value={line.quantity} onChange={(v) => setManualLines((previous) => previous.map((item) => item.id === line.id ? { ...item, quantity: num(v) } : item))} type="number" min={0} />
                    <Field label="Unit" value={line.unit} onChange={(v) => setManualLines((previous) => previous.map((item) => item.id === line.id ? { ...item, unit: v } : item))} />
                    <div className="flex items-end gap-2">
                      <div className="min-w-0 flex-1">
                        <Field label="Unit price (GH₵)" value={line.unitPrice} onChange={(v) => setManualLines((previous) => previous.map((item) => item.id === line.id ? { ...item, unitPrice: num(v) } : item))} type="number" min={0} />
                      </div>
                      <button onClick={() => setManualLines((previous) => previous.filter((item) => item.id !== line.id))} className="mb-1 rounded-lg border border-red-200 px-3 py-3 text-xs text-red-600">×</button>
                    </div>
                  </div>
                ))}
              </section>
            </div>

            <aside className="xl:sticky xl:top-[105px]">
              <div className="rounded-3xl bg-[#171717] p-6 text-white sm:p-7">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">Live internal estimate</p>
                <h2 className="mt-2 text-xl font-semibold">Cost breakdown</h2>

                <div className="mt-6 space-y-3 text-sm">
                  <div className="flex justify-between gap-3 text-white/60"><span>Wall area reference</span><span>{totalWallArea.toFixed(2)} m²</span></div>
                  <div className="flex justify-between gap-3 text-white/60"><span>Cabinet units</span><span>{divisionTotals.units}</span></div>
                  <div className="flex justify-between gap-3 text-white/60"><span>18mm component area</span><span>{total18mmBoardArea.toFixed(2)} m²</span></div>
                  <div className="flex justify-between gap-3 text-white/60"><span>Main project cost</span><span>{money(mainProjectCost)}</span></div>
                  <div className="flex justify-between gap-3 text-white/60"><span>10% markup</span><span>{money(markup)}</span></div>
                  <div className="flex justify-between gap-3 text-white/60"><span>7% discount</span><span>−{money(discount)}</span></div>
                  <div className="flex justify-between gap-3 border-t border-white/10 pt-3 font-semibold"><span>Adjusted main project</span><span>{money(adjustedMain)}</span></div>
                  <div className="flex justify-between gap-3 text-white/60"><span>Accessories</span><span>{money(accessoryTotal)}</span></div>
                </div>

                <div className="mt-6 border-t border-white/10 pt-5">
                  <p className="text-xs text-white/45">Estimated quotation total</p>
                  <p className="mt-2 text-3xl font-semibold tracking-tight">{money(grandTotal)}</p>
                </div>

                <div className="mt-6 space-y-2">
                  <button onClick={saveQuote} className="w-full rounded-full bg-[#910B0A] px-5 py-3 text-sm font-semibold text-white hover:opacity-90">Save quotation draft</button>
                  <button onClick={downloadQuoteSummary} className="w-full rounded-full border border-white/20 px-5 py-3 text-sm font-semibold text-white hover:bg-white/5">Download internal summary</button>
                </div>
                <p className="mt-5 text-[11px] leading-5 text-white/40">
                  Internal preview. The client quotation should not disclose the markup and discount calculation.
                </p>
              </div>

              <div className="mt-4 rounded-2xl border border-black/[0.06] bg-white p-5">
                <h3 className="text-sm font-semibold">Payment terms</h3>
                <div className="mt-3 flex justify-between text-sm"><span className="text-black/50">Deposit to commence</span><strong>70%</strong></div>
                <div className="mt-2 flex justify-between text-sm"><span className="text-black/50">During installation</span><strong>30%</strong></div>
              </div>
            </aside>
          </div>
        )}

        {activeTab === "Materials & Accessories" && (
          <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Catalogue management</p>
                <h2 className="mt-2 text-xl font-semibold">Materials & accessories</h2>
                <p className="mt-1 text-sm text-black/45">Update prices, edit items or add new catalogue products.</p>
              </div>
              <button onClick={() => setEditingItem({ id: makeId(), material_name: "", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 0, is_active: true })} className="rounded-full bg-[#910B0A] px-5 py-2.5 text-xs font-semibold text-white">
                + Add catalogue item
              </button>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search materials, hardware or accessories..." className="min-w-0 flex-1 rounded-xl border border-black/10 px-4 py-3 text-sm outline-none focus:border-[#910B0A]" />
              <select value={catalogueFilter} onChange={(e) => setCatalogueFilter(e.target.value)} className="rounded-xl border border-black/10 bg-white px-4 py-3 text-sm">
                <option value="all">All categories</option>
                <option value="material">Materials</option>
                <option value="hardware">Hardware</option>
                <option value="processing">Processing</option>
                <option value="accessory">Accessories</option>
                <option value="inactive">Inactive items</option>
              </select>
            </div>

            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-black/10 text-[10px] uppercase tracking-wider text-black/40">
                    <th className="px-3 py-3">Item</th>
                    <th className="px-3 py-3">Category</th>
                    <th className="px-3 py-3">Unit</th>
                    <th className="px-3 py-3 text-right">Unit price</th>
                    <th className="px-3 py-3 text-right">Status</th>
                    <th className="px-3 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {catalogue.filter((item) => {
                    const matchesSearch = item.material_name.toLowerCase().includes(search.toLowerCase());
                    const matchesFilter = catalogueFilter === "all" || (catalogueFilter === "inactive" && !item.is_active) || item.item_type === catalogueFilter;
                    return matchesSearch && matchesFilter;
                  }).map((item) => (
                    <tr key={item.id} className="border-b border-black/[0.05]">
                      <td className="px-3 py-4">
                        <p className="font-semibold">{item.material_name}</p>
                        <p className="mt-1 text-xs text-black/40">{item.dimensions || item.thickness || ""}</p>
                      </td>
                      <td className="px-3 py-4 text-black/55">{item.category}</td>
                      <td className="px-3 py-4 text-black/55">{item.unit}</td>
                      <td className="px-3 py-4 text-right font-semibold">{money(item.unit_price)}</td>
                      <td className="px-3 py-4 text-right">
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${item.is_active ? "bg-emerald-50 text-emerald-700" : "bg-black/5 text-black/45"}`}>
                          {item.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-3 py-4 text-right">
                        <button onClick={() => setEditingItem({ ...item })} className="text-xs font-semibold text-[#910B0A]">Edit</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {activeTab === "Quotation History" && (
          <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold">Quotation history</h2>
                <p className="mt-1 text-sm text-black/45">Review quotation drafts saved from this browser.</p>
              </div>
              <button onClick={() => setActiveTab("New Quotation")} className="rounded-full bg-[#910B0A] px-5 py-2.5 text-xs font-semibold text-white">+ New quotation</button>
            </div>

            {quotes.length === 0 ? (
              <div className="mt-7 rounded-2xl bg-[#f7f7f5] px-5 py-14 text-center">
                <p className="text-sm font-semibold">No quotations yet</p>
                <p className="mt-2 text-xs text-black/45">Your saved quotation drafts will appear here.</p>
              </div>
            ) : (
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-black/10 text-[10px] uppercase tracking-wider text-black/40">
                      <th className="px-3 py-3">Quotation</th>
                      <th className="px-3 py-3">Client</th>
                      <th className="px-3 py-3">Project</th>
                      <th className="px-3 py-3">Date</th>
                      <th className="px-3 py-3 text-right">Total</th>
                      <th className="px-3 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quotes.map((quote) => (
                      <tr key={quote.id} className="border-b border-black/[0.05]">
                        <td className="px-3 py-4 font-semibold">{quote.number}</td>
                        <td className="px-3 py-4">{quote.client}</td>
                        <td className="px-3 py-4">{quote.project}</td>
                        <td className="px-3 py-4 text-black/50">{new Date(quote.date).toLocaleDateString("en-GB")}</td>
                        <td className="px-3 py-4 text-right font-semibold">{money(quote.total)}</td>
                        <td className="px-3 py-4 text-right">
                          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700">{quote.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>

      <footer className="mt-10 border-t border-black/10 bg-white">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-3 px-5 py-7 text-xs text-black/40 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>© {new Date().getFullYear()} KBX Spatial Atelier</span>
          <span>Pricing · Estimating · Quotations</span>
        </div>
      </footer>

      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4">
          <div className="my-8 w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Catalogue management</p>
                <h2 className="mt-2 text-xl font-semibold">{catalogue.some((item) => item.id === editingItem.id) ? "Edit catalogue item" : "Add catalogue item"}</h2>
              </div>
              <button onClick={() => setEditingItem(null)} className="rounded-full border border-black/10 px-3 py-1.5 text-sm">✕</button>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Item name" value={editingItem.material_name} onChange={(v) => setEditingItem((p) => p ? { ...p, material_name: v } : p)} />
              </div>
              <Field label="Category" value={editingItem.category} onChange={(v) => setEditingItem((p) => p ? { ...p, category: v } : p)} />
              <Field label="Unit" value={editingItem.unit} onChange={(v) => setEditingItem((p) => p ? { ...p, unit: v } : p)} />
              <label className="block">
                <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-black/45">Item type</span>
                <select value={editingItem.item_type} onChange={(e) => setEditingItem((p) => p ? { ...p, item_type: e.target.value as ItemType } : p)} className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm">
                  <option value="material">Material</option>
                  <option value="hardware">Hardware</option>
                  <option value="processing">Processing</option>
                  <option value="accessory">Accessory</option>
                </select>
              </label>
              <Field label="Unit price (GH₵)" value={editingItem.unit_price} onChange={(v) => setEditingItem((p) => p ? { ...p, unit_price: num(v) } : p)} type="number" min={0} />
              <Field label="Thickness" value={editingItem.thickness || ""} onChange={(v) => setEditingItem((p) => p ? { ...p, thickness: v } : p)} />
              <Field label="Dimensions" value={editingItem.dimensions || ""} onChange={(v) => setEditingItem((p) => p ? { ...p, dimensions: v } : p)} />
              <Field label="Colour / finish" value={editingItem.colour || ""} onChange={(v) => setEditingItem((p) => p ? { ...p, colour: v } : p)} />
              <label className="block sm:col-span-2">
                <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-black/45">Description</span>
                <textarea rows={3} value={editingItem.description || ""} onChange={(e) => setEditingItem((p) => p ? { ...p, description: e.target.value } : p)} className="w-full rounded-xl border border-black/10 px-4 py-3 text-sm outline-none focus:border-[#910B0A]" />
              </label>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" checked={editingItem.is_active} onChange={(e) => setEditingItem((p) => p ? { ...p, is_active: e.target.checked } : p)} className="h-4 w-4 accent-[#910B0A]" />
                Active in catalogue
              </label>
            </div>

            <div className="mt-7 flex justify-end gap-3">
              <button onClick={() => setEditingItem(null)} className="rounded-full border border-black/10 px-5 py-2.5 text-xs font-semibold">Cancel</button>
              <button onClick={() => saveCatalogueItem(editingItem)} disabled={!editingItem.material_name.trim()} className="rounded-full bg-[#910B0A] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-40">Save item</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
