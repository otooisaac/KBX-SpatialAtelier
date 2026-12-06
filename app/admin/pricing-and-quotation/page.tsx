"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

const RED = "#910B0A";
const CATALOGUE_KEY = "kbxPricingCatalogue";
const QUOTATIONS_KEY = "kbxSavedQuotations";

type CatalogueItem = {
  id: string;
  material_name: string;
  category: string;
  item_type: "material" | "hardware" | "processing" | "accessory";
  unit: string;
  dimensions?: string;
  thickness?: string;
  colour?: string;
  unit_price: number;
  description?: string;
  image_path?: string;
  is_active: boolean;
};

type QuoteLine = {
  id: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  group: "material" | "hardware" | "processing" | "accessory" | "labour" | "transport";
};

type SavedQuote = {
  id: string;
  number: string;
  date: string;
  client: string;
  project: string;
  total: number;
  status: string;
};

const initialCatalogue: CatalogueItem[] = [
  { id: "m1", material_name: "Chipboard Matte 18mm", category: "Boards", item_type: "material", unit: "sheet", dimensions: "7 × 9 ft", thickness: "18mm", unit_price: 1150, is_active: true },
  { id: "m2", material_name: "Laminated Board Matte 18mm", category: "Boards", item_type: "material", unit: "sheet", dimensions: "4 × 8 ft", thickness: "18mm", unit_price: 460, is_active: true },
  { id: "m3", material_name: "Laminated Board Gloss 18mm", category: "Boards", item_type: "material", unit: "sheet", dimensions: "4 × 8 ft", thickness: "18mm", unit_price: 680, is_active: true },
  { id: "m4", material_name: "Laminated Back Panel 4mm", category: "Boards", item_type: "material", unit: "sheet", dimensions: "4 × 8 ft", thickness: "4mm", unit_price: 180, is_active: true },
  { id: "m5", material_name: "Worktop Stone", category: "Worktops", item_type: "material", unit: "sheet", dimensions: "7 × 9 ft", unit_price: 3500, description: "Provisional price – confirm with supplier", is_active: true },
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
  { id: "p1", material_name: "Edging", category: "Processing", item_type: "processing", unit: "cut", unit_price: 6, is_active: true },
  { id: "p2", material_name: "Cutting", category: "Processing", item_type: "processing", unit: "board", unit_price: 20, is_active: true },
  { id: "p3", material_name: "Grooving", category: "Processing", item_type: "processing", unit: "board", unit_price: 10, is_active: true },
  { id: "a1", material_name: "Retractable Single Waste Bin 20L", category: "Waste Bins", item_type: "accessory", unit: "piece", unit_price: 650, is_active: true },
  { id: "a2", material_name: "Retractable Double Waste Bin 30L", category: "Waste Bins", item_type: "accessory", unit: "piece", unit_price: 950, is_active: true },
  { id: "a3", material_name: "Retractable Single Waste Bin 40L", category: "Waste Bins", item_type: "accessory", unit: "piece", unit_price: 1200, is_active: true },
  { id: "a4", material_name: "Spice Rack 40cm", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 1400, is_active: true },
  { id: "a5", material_name: "Pull-down Plate Rack 60cm", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 2000, is_active: true },
  { id: "a6", material_name: "Pull-down Plate Rack 70cm", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 2200, is_active: true },
  { id: "a7", material_name: "Pull-down Plate Rack 90cm", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 2400, is_active: true },
  { id: "a8", material_name: "Cutlery Tray 60cm", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 170, is_active: true },
  { id: "a9", material_name: "Cutlery Tray 90cm", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 250, is_active: true },
  { id: "a10", material_name: "Supermarket Pull", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 4500, is_active: true },
  { id: "a11", material_name: "Supermarket Hinge", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 4500, is_active: true },
  { id: "a12", material_name: "Soft-close Lazy Susan", category: "Accessories", item_type: "accessory", unit: "piece", unit_price: 1900, is_active: true },
  { id: "a13", material_name: "Pull-down Clothes Hanger 80–90cm", category: "Wardrobe Accessories", item_type: "accessory", unit: "piece", unit_price: 600, is_active: true },
  { id: "a14", material_name: "Bi-fold Hinges for Top Cabinet", category: "Wardrobe Accessories", item_type: "accessory", unit: "pair", unit_price: 1000, is_active: true },
];

const money = (value: number) =>
  new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS", maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0);

function Field({ label, value, onChange, type = "text", placeholder = "", min }: {
  label: string; value: string | number; onChange: (value: string) => void; type?: string; placeholder?: string; min?: number;
}) {
  return <label className="block"><span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-black/45">{label}</span><input type={type} min={min} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#910B0A] focus:ring-2 focus:ring-[#910B0A]/10" /></label>;
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="rounded-2xl border border-black/[0.06] bg-white p-5"><p className="text-xs font-medium text-black/45">{label}</p><p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p><p className="mt-1 text-xs text-black/35">{note}</p></div>;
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
  const [length, setLength] = useState("300");
  const [height, setHeight] = useState("240");
  const [depth, setDepth] = useState("60");
  const [boardId, setBoardId] = useState("m2");
  const [boardCount, setBoardCount] = useState("0");
  const [edgingCount, setEdgingCount] = useState("0");
  const [cuttingCount, setCuttingCount] = useState("0");
  const [groovingCount, setGroovingCount] = useState("0");
  const [hingePairs, setHingePairs] = useState("0");
  const [drawerPairs, setDrawerPairs] = useState("0");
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
  const [newItem, setNewItem] = useState(false);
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
    } catch { /* Keep the built-in starter catalogue if browser storage is unavailable. */ }
  }, []);

  useEffect(() => {
    try { localStorage.setItem(CATALOGUE_KEY, JSON.stringify(catalogue)); } catch { /* ignore */ }
  }, [catalogue]);

  const activeCatalogue = catalogue.filter(item => item.is_active);
  const boards = activeCatalogue.filter(item => item.item_type === "material" && item.category === "Boards");
  const selectedBoard = catalogue.find(item => item.id === boardId);
  const accessories = activeCatalogue.filter(item => item.item_type === "accessory");
  const filteredCatalogue = catalogue.filter(item => {
    const matchesSearch = `${item.material_name} ${item.category} ${item.dimensions ?? ""}`.toLowerCase().includes(search.toLowerCase());
    const matchesType = catalogueFilter === "all" || item.item_type === catalogueFilter;
    return matchesSearch && matchesType;
  });

  const estimateLines = useMemo<QuoteLine[]>(() => {
    const rows: QuoteLine[] = [];
    const add = (id: string, description: string, quantity: number, unit: string, price: number, group: QuoteLine["group"]) => {
      if (quantity > 0) rows.push({ id, description, quantity, unit, unitPrice: price, group });
    };
    if (selectedBoard) add("board", selectedBoard.material_name, Number(boardCount), selectedBoard.unit, selectedBoard.unit_price, "material");
    const find = (id: string) => catalogue.find(item => item.id === id);
    [["p1", Number(edgingCount)], ["p2", Number(cuttingCount)], ["p3", Number(groovingCount)], ["h1", Number(hingePairs)], ["h2", Number(drawerPairs)], ["h5", 1]].forEach(([id, qty]) => {
      const item = find(String(id));
      if (item) add(String(id), item.material_name, Number(qty), item.unit, item.unit_price, item.item_type);
    });
    Object.entries(selectedAccessories).forEach(([id, qty]) => {
      const item = find(id);
      if (item) add(id, item.material_name, qty, item.unit, item.unit_price, "accessory");
    });
    manualLines.forEach(line => rows.push(line));
    const labourRows: [string, string][] = [
      ["Cabinet fabrication & installation", labour], ["Stone installation", stoneLabour],
      ["Plumbing", plumbing], ["Electrical", electrical], ["Glass fixing", glassLabour], ["Transport", transport],
      ["KBX service charge", serviceCharge],
    ];
    labourRows.forEach(([description, raw]) => add(description, description, Number(raw), "allowance", 1, description === "Transport" ? "transport" : "labour"));
    return rows;
  }, [catalogue, selectedBoard, boardCount, edgingCount, cuttingCount, groovingCount, hingePairs, drawerPairs, selectedAccessories, manualLines, labour, stoneLabour, plumbing, electrical, glassLabour, transport, serviceCharge]);

  const baseMainCost = estimateLines.filter(line => line.group !== "accessory").reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
  const accessoryTotal = estimateLines.filter(line => line.group === "accessory").reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
  const markedUp = baseMainCost * 1.10;
  const discount = markedUp * 0.07;
  const adjustedMain = markedUp - discount;
  const grandTotal = adjustedMain + accessoryTotal;
  const totalCatalogueValue = catalogue.filter(item => item.is_active).length;

  function updateCatalogueItem(item: CatalogueItem) {
    setCatalogue(previous => {
      const exists = previous.some(row => row.id === item.id);
      return exists ? previous.map(row => row.id === item.id ? item : row) : [item, ...previous];
    });
    setEditingItem(null);
    setNewItem(false);
    setNotice("Catalogue item saved in this browser. Database connection will be added next.");
  }

  function addAccessory(item: CatalogueItem) {
    setSelectedAccessories(previous => ({ ...previous, [item.id]: (previous[item.id] || 0) + 1 }));
  }

  function saveQuote() {
    if (!clientName.trim() || !projectName.trim()) {
      setNotice("Enter the client name and project name before saving the quotation.");
      return;
    }
    const now = new Date();
    const id = `KBX-${now.getFullYear()}-${String(now.getTime()).slice(-6)}`;
    const quote: SavedQuote = { id, number: id, date: now.toISOString(), client: clientName, project: projectName, total: grandTotal, status: "Draft" };
    const next = [quote, ...quotes];
    setQuotes(next);
    try { localStorage.setItem(QUOTATIONS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    setNotice(`Quotation ${id} saved as a draft in this browser.`);
    setActiveTab("History");
  }

  function downloadQuoteSummary() {
    const lines = [
      "KBX SPATIAL ATELIER — QUOTATION SUMMARY",
      `Client: ${clientName}`, `Project: ${projectName}`, `Project type: ${projectType}`,
      `Location: ${projectLocation}`, "",
      "DESCRIPTION | QTY | UNIT | UNIT PRICE | TOTAL",
      ...estimateLines.map(line => `${line.description} | ${line.quantity} | ${line.unit} | ${money(line.unitPrice)} | ${money(line.quantity * line.unitPrice)}`),
      "", `Main project amount: ${money(adjustedMain)}`, `Accessories: ${money(accessoryTotal)}`, `TOTAL: ${money(grandTotal)}`,
      "", "Payment terms: 70% deposit to commence work; 30% during installation.",
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${projectName || "KBX-quotation"}-summary.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const tabs = ["Overview", "New Quotation", "Materials & Accessories", "Quotation History"];
  const navButton = (tab: string) => (
    <button key={tab} onClick={() => { setActiveTab(tab); setNotice(""); }} className={`whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-medium transition ${activeTab === tab ? "bg-[#910B0A] text-white" : "text-black/55 hover:bg-black/[0.045] hover:text-black"}`}>{tab}</button>
  );

  return (
    <main className="min-h-screen bg-[#f7f7f5] text-[#171717]">
      <header className="sticky top-0 z-40 border-b border-black/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex min-h-[86px] max-w-[1500px] items-center justify-between gap-5 px-5 sm:px-8">
          <div className="flex items-center gap-4">
            <Link href="/admin" className="relative block h-[54px] w-[112px] shrink-0">
              <Image src="/kbx-logo.svg" alt="KBX Spatial Atelier" fill priority sizes="112px" className="object-contain object-left" />
            </Link>
            <div className="hidden border-l border-black/10 pl-4 sm:block">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#910B0A]">Admin workspace</p>
              <p className="mt-1 text-sm font-semibold">Pricing & Quotations</p>
            </div>
          </div>
          <Link href="/admin" className="rounded-full border border-black/10 px-4 py-2 text-xs font-semibold transition hover:border-black/25">← Admin home</Link>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8 lg:py-10">
        <div className="mb-8 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#910B0A]">KBX Spatial Atelier</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Pricing & Quotations</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-black/50">Manage your material catalogue, estimate project costs and prepare client quotations from one workspace.</p>
          </div>
          <button onClick={() => { setActiveTab("New Quotation"); setNotice(""); }} className="rounded-full bg-[#910B0A] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:opacity-90">＋ Create quotation</button>
        </div>

        <div className="mb-7 flex gap-2 overflow-x-auto rounded-2xl border border-black/[0.06] bg-white p-2">{tabs.map(navButton)}</div>
        {notice && <div className="mb-6 rounded-xl border border-[#910B0A]/15 bg-[#910B0A]/[0.045] px-4 py-3 text-sm text-[#750907]">{notice}</div>}

        {activeTab === "Overview" && <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Catalogue items" value={String(totalCatalogueValue)} note="Active materials, hardware and accessories" />
            <Stat label="Saved quotations" value={String(quotes.length)} note="Drafts saved in this browser" />
            <Stat label="Latest quotation" value={quotes[0]?.number ?? "—"} note={quotes[0] ? quotes[0].client : "No quotation created yet"} />
            <Stat label="Quotation currency" value="GH₵ GHS" note="Prices are entered in Ghana cedis" />
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
            <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
              <div className="flex items-center justify-between gap-4"><div><h2 className="text-lg font-semibold">Workspace</h2><p className="mt-1 text-sm text-black/45">Choose where you want to work.</p></div><span className="rounded-full bg-[#f7f7f5] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-black/45">KBX system</span></div>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {[
                  ["01", "Create a quotation", "Enter client details, dimensions and project costs.", "New Quotation"],
                  ["02", "Manage catalogue", "Review material prices and accessory options.", "Materials & Accessories"],
                  ["03", "Review quotations", "Access quotation drafts saved from this browser.", "Quotation History"],
                  ["04", "Costing method", "Review the internal markup and discount calculation.", "New Quotation"],
                ].map(([n, title, desc, tab]) => <button key={n} onClick={() => setActiveTab(tab)} className="rounded-2xl border border-black/[0.07] p-5 text-left transition hover:border-[#910B0A]/35 hover:bg-[#f7f7f5]/60"><span className="text-xs font-bold tracking-widest text-[#910B0A]">{n}</span><h3 className="mt-3 text-sm font-semibold">{title}</h3><p className="mt-1 text-xs leading-5 text-black/45">{desc}</p><span className="mt-4 inline-block text-xs font-semibold text-[#910B0A]">Open section →</span></button>)}
              </div>
            </section>
            <section className="rounded-3xl bg-[#171717] p-6 text-white sm:p-8"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">Pricing formula</p><h2 className="mt-3 text-xl font-semibold">Main project pricing</h2><p className="mt-2 text-sm leading-6 text-white/55">The internal estimate applies the agreed markup and discount to the main project cost. Accessories are added separately.</p><div className="mt-6 space-y-3 border-t border-white/10 pt-5 text-sm"><div className="flex justify-between"><span className="text-white/55">Base main project cost</span><span>100%</span></div><div className="flex justify-between"><span className="text-white/55">Markup</span><span>+10%</span></div><div className="flex justify-between"><span className="text-white/55">Discount on marked-up price</span><span>−7%</span></div><div className="flex justify-between border-t border-white/10 pt-3 font-semibold"><span>Adjusted main project amount</span><span>102.3% of base</span></div></div><p className="mt-5 rounded-xl bg-white/[0.06] p-3 text-xs leading-5 text-white/50">The client-facing quotation should show the agreed final amount, not the internal markup and discount calculation.</p></section>
          </div>
          <section className="mt-6 rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8"><div className="flex items-center justify-between"><div><h2 className="text-lg font-semibold">Recent quotations</h2><p className="mt-1 text-sm text-black/45">Your latest saved quotation drafts.</p></div><button onClick={() => setActiveTab("Quotation History")} className="text-xs font-semibold text-[#910B0A]">View history →</button></div>{quotes.length === 0 ? <p className="mt-6 rounded-2xl bg-[#f7f7f5] p-6 text-center text-sm text-black/45">No quotations saved yet. Create your first quotation to see it here.</p> : <div className="mt-5 divide-y divide-black/[0.06]">{quotes.slice(0, 5).map(q => <div key={q.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="text-sm font-semibold">{q.project}</p><p className="mt-1 text-xs text-black/45">{q.number} · {q.client}</p></div><div className="text-right"><p className="text-sm font-semibold">{money(q.total)}</p><p className="mt-1 text-xs text-black/40">{q.status}</p></div></div>)}</div>}</section>
        </>}

        {activeTab === "Materials & Accessories" && <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><h2 className="text-xl font-semibold">Materials & Accessories Catalogue</h2><p className="mt-1 text-sm text-black/45">Review catalogue prices and maintain your working price list.</p></div><button onClick={() => { setEditingItem({ id: `new-${Date.now()}`, material_name: "", category: "Materials", item_type: "material", unit: "piece", unit_price: 0, is_active: true }); setNewItem(true); }} className="rounded-full bg-[#910B0A] px-5 py-2.5 text-xs font-semibold text-white">＋ Add catalogue item</button></div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search catalogue..." className="min-w-0 flex-1 rounded-xl border border-black/10 px-4 py-3 text-sm outline-none focus:border-[#910B0A]" /><select value={catalogueFilter} onChange={e => setCatalogueFilter(e.target.value)} className="rounded-xl border border-black/10 bg-white px-4 py-3 text-sm outline-none focus:border-[#910B0A]"><option value="all">All item types</option><option value="material">Materials</option><option value="hardware">Hardware</option><option value="processing">Processing</option><option value="accessory">Accessories</option></select></div>
          <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-black/10 text-[10px] uppercase tracking-wider text-black/40"><th className="px-3 py-3 font-semibold">Item</th><th className="px-3 py-3 font-semibold">Category</th><th className="px-3 py-3 font-semibold">Unit</th><th className="px-3 py-3 text-right font-semibold">Unit price</th><th className="px-3 py-3 text-center font-semibold">Status</th><th className="px-3 py-3 text-right font-semibold">Action</th></tr></thead><tbody>{filteredCatalogue.map(item => <tr key={item.id} className="border-b border-black/[0.05] last:border-0"><td className="px-3 py-4"><p className="font-semibold">{item.material_name}</p><p className="mt-1 text-xs text-black/40">{[item.thickness, item.dimensions].filter(Boolean).join(" · ")}</p></td><td className="px-3 py-4 text-black/55">{item.category}</td><td className="px-3 py-4 text-black/55">{item.unit}</td><td className="px-3 py-4 text-right font-semibold tabular-nums">{money(item.unit_price)}</td><td className="px-3 py-4 text-center"><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${item.is_active ? "bg-green-50 text-green-700" : "bg-black/[0.05] text-black/40"}`}>{item.is_active ? "Active" : "Inactive"}</span></td><td className="px-3 py-4 text-right"><button onClick={() => { setEditingItem({ ...item }); setNewItem(false); }} className="text-xs font-semibold text-[#910B0A]">Edit</button></td></tr>)}</tbody></table>{filteredCatalogue.length === 0 && <p className="py-10 text-center text-sm text-black/40">No matching catalogue items.</p>}</div>
          <p className="mt-5 rounded-xl bg-[#f7f7f5] p-4 text-xs leading-5 text-black/45">This first interface saves catalogue edits in this browser only. We will connect it to your Supabase table and Storage bucket after the layout is approved.</p>
        </section>}

        {activeTab === "New Quotation" && <div className="grid items-start gap-6 xl:grid-cols-[1fr_390px]">
          <div className="space-y-6">
            <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8"><div className="mb-6"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Step 01</p><h2 className="mt-2 text-lg font-semibold">Client & project information</h2></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Client name *" value={clientName} onChange={setClientName} placeholder="Full name" /><Field label="Phone number" value={clientPhone} onChange={setClientPhone} placeholder="+233..." /><Field label="Email address" value={clientEmail} onChange={setClientEmail} placeholder="client@email.com" /><Field label="Project name *" value={projectName} onChange={setProjectName} placeholder="e.g. Otoo Residence Kitchen" /><label className="block"><span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-black/45">Project type</span><select value={projectType} onChange={e => setProjectType(e.target.value)} className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm outline-none focus:border-[#910B0A]">{["Kitchen", "Wardrobe", "Walk-in Closet", "TV Unit", "Bed", "Full Interior", "Other"].map(x => <option key={x}>{x}</option>)}</select></label><Field label="Project location" value={projectLocation} onChange={setProjectLocation} placeholder="e.g. East Legon, Accra" /></div></section>
            <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8"><div className="mb-6"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Step 02</p><h2 className="mt-2 text-lg font-semibold">Space dimensions & board selection</h2><p className="mt-1 text-xs leading-5 text-black/45">Enter dimensions in centimetres. These inputs support an initial estimate; they are not a fabrication cut-list.</p></div><div className="grid gap-4 sm:grid-cols-3"><Field label="Overall run length (cm)" value={length} onChange={setLength} type="number" min={0} /><Field label="Cabinet height (cm)" value={height} onChange={setHeight} type="number" min={0} /><Field label="Cabinet depth (cm)" value={depth} onChange={setDepth} type="number" min={0} /></div><div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="block"><span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-black/45">Board selection</span><select value={boardId} onChange={e => setBoardId(e.target.value)} className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm outline-none focus:border-[#910B0A]">{boards.map(b => <option key={b.id} value={b.id}>{b.material_name} — {money(b.unit_price)}/{b.unit}</option>)}</select></label><Field label="Estimated board quantity" value={boardCount} onChange={setBoardCount} type="number" min={0} /></div><div className="mt-5 rounded-2xl bg-[#f7f7f5] p-4 text-xs leading-5 text-black/50">Cabinet divisions, door/drawer configuration and detailed board optimisation will be added as the next estimating layer. For now, enter the board quantity after reviewing the layout and site measurements.</div></section>
            <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8"><div className="mb-6"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Step 03</p><h2 className="mt-2 text-lg font-semibold">Processing & hardware quantities</h2></div><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><Field label="Edging cuts" value={edgingCount} onChange={setEdgingCount} type="number" min={0} /><Field label="Boards for cutting" value={cuttingCount} onChange={setCuttingCount} type="number" min={0} /><Field label="Boards for grooving" value={groovingCount} onChange={setGroovingCount} type="number" min={0} /><Field label="Hinge pairs" value={hingePairs} onChange={setHingePairs} type="number" min={0} /><Field label="Drawer rail pairs" value={drawerPairs} onChange={setDrawerPairs} type="number" min={0} /></div><p className="mt-4 text-xs text-black/40">A fixed screws allowance is included automatically in the estimate.</p></section>
            <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8"><div className="mb-6"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Step 04</p><h2 className="mt-2 text-lg font-semibold">Accessories</h2><p className="mt-1 text-xs text-black/45">Search the catalogue and add each selected accessory to this quotation.</p></div><input value={accessorySearch} onChange={e => setAccessorySearch(e.target.value)} placeholder="Search accessories..." className="w-full rounded-xl border border-black/10 px-4 py-3 text-sm outline-none focus:border-[#910B0A]" /><div className="mt-4 grid gap-2 sm:grid-cols-2">{accessories.filter(a => a.material_name.toLowerCase().includes(accessorySearch.toLowerCase())).map(item => <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.07] p-3"><div className="min-w-0"><p className="text-sm font-semibold">{item.material_name}</p><p className="mt-1 text-xs text-black/40">{money(item.unit_price)} / {item.unit}</p></div><button onClick={() => addAccessory(item)} className="shrink-0 rounded-full border border-[#910B0A]/20 px-3 py-1.5 text-xs font-semibold text-[#910B0A] hover:bg-[#910B0A]/5">Add</button></div>)}</div>{Object.keys(selectedAccessories).length > 0 && <div className="mt-5 border-t border-black/[0.06] pt-4"><p className="mb-3 text-xs font-semibold uppercase tracking-wider text-black/45">Selected accessories</p>{Object.entries(selectedAccessories).map(([id, qty]) => { const item = catalogue.find(x => x.id === id); if (!item) return null; return <div key={id} className="flex items-center justify-between gap-3 py-2 text-sm"><span>{item.material_name}</span><div className="flex items-center gap-3"><input aria-label={`${item.material_name} quantity`} type="number" min="0" value={qty} onChange={e => setSelectedAccessories(p => ({ ...p, [id]: Math.max(0, Number(e.target.value)) }))} className="w-16 rounded-lg border border-black/10 px-2 py-1 text-center" /><span className="w-24 text-right text-xs font-semibold">{money(qty * item.unit_price)}</span><button onClick={() => setSelectedAccessories(p => { const n = { ...p }; delete n[id]; return n; })} className="text-xs text-red-600">Remove</button></div></div>; })}</div>}</section>
            <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8"><div className="mb-6"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Step 05</p><h2 className="mt-2 text-lg font-semibold">Labour, transport & service charge</h2><p className="mt-1 text-xs text-black/45">Enter the allowances for this project. Leave unused items at zero.</p></div><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><Field label="Cabinet fabrication & installation (GH₵)" value={labour} onChange={setLabour} type="number" min={0} /><Field label="Stone installation (GH₵)" value={stoneLabour} onChange={setStoneLabour} type="number" min={0} /><Field label="Plumbing (GH₵)" value={plumbing} onChange={setPlumbing} type="number" min={0} /><Field label="Electrical (GH₵)" value={electrical} onChange={setElectrical} type="number" min={0} /><Field label="Glass fixing (GH₵)" value={glassLabour} onChange={setGlassLabour} type="number" min={0} /><Field label="Transport (GH₵)" value={transport} onChange={setTransport} type="number" min={0} /><Field label="KBX service charge (GH₵)" value={serviceCharge} onChange={setServiceCharge} type="number" min={0} /></div></section>
          </div>
          <aside className="xl:sticky xl:top-[110px]"><div className="rounded-3xl bg-[#171717] p-6 text-white sm:p-7"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">Live internal estimate</p><h2 className="mt-2 text-xl font-semibold">Cost breakdown</h2><div className="mt-6 space-y-3 text-sm"><div className="flex justify-between text-white/60"><span>Main project base cost</span><span>{money(baseMainCost)}</span></div><div className="flex justify-between text-white/60"><span>10% markup</span><span>{money(baseMainCost * .10)}</span></div><div className="flex justify-between text-white/60"><span>7% discount</span><span>−{money(discount)}</span></div><div className="flex justify-between border-t border-white/10 pt-3 font-semibold"><span>Adjusted main project</span><span>{money(adjustedMain)}</span></div><div className="flex justify-between text-white/60"><span>Accessories</span><span>{money(accessoryTotal)}</span></div></div><div className="mt-6 border-t border-white/10 pt-5"><p className="text-xs text-white/45">Estimated quotation total</p><p className="mt-2 text-3xl font-semibold tracking-tight">{money(grandTotal)}</p></div><div className="mt-6 space-y-2"><button onClick={saveQuote} className="w-full rounded-full bg-[#910B0A] px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90">Save quotation draft</button><button onClick={downloadQuoteSummary} className="w-full rounded-full border border-white/20 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/5">Download cost summary</button></div><p className="mt-5 text-[11px] leading-5 text-white/40">Internal preview only. The client quotation will not disclose the markup and discount calculation.</p></div><div className="mt-4 rounded-2xl border border-black/[0.06] bg-white p-5"><h3 className="text-sm font-semibold">Payment terms</h3><div className="mt-3 flex justify-between text-sm"><span className="text-black/50">Deposit to commence</span><strong>70%</strong></div><div className="mt-2 flex justify-between text-sm"><span className="text-black/50">During installation</span><strong>30%</strong></div></div></aside>
        </div>}

        {activeTab === "Quotation History" && <section className="rounded-3xl border border-black/[0.06] bg-white p-6 sm:p-8"><div className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="text-xl font-semibold">Quotation History</h2><p className="mt-1 text-sm text-black/45">Review quotation drafts saved from this browser.</p></div><button onClick={() => setActiveTab("New Quotation")} className="rounded-full bg-[#910B0A] px-5 py-2.5 text-xs font-semibold text-white">＋ New quotation</button></div>{quotes.length === 0 ? <div className="mt-7 rounded-2xl bg-[#f7f7f5] px-5 py-14 text-center"><p className="text-sm font-semibold">No quotations yet</p><p className="mt-2 text-xs text-black/45">Your saved quotation drafts will appear here.</p></div> : <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead><tr className="border-b border-black/10 text-[10px] uppercase tracking-wider text-black/40"><th className="px-3 py-3">Quotation</th><th className="px-3 py-3">Client</th><th className="px-3 py-3">Project</th><th className="px-3 py-3">Date</th><th className="px-3 py-3 text-right">Total</th><th className="px-3 py-3 text-right">Status</th></tr></thead><tbody>{quotes.map(q => <tr key={q.id} className="border-b border-black/[0.05]"><td className="px-3 py-4 font-semibold">{q.number}</td><td className="px-3 py-4">{q.client}</td><td className="px-3 py-4">{q.project}</td><td className="px-3 py-4 text-black/50">{new Date(q.date).toLocaleDateString("en-GB")}</td><td className="px-3 py-4 text-right font-semibold">{money(q.total)}</td><td className="px-3 py-4 text-right"><span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700">{q.status}</span></td></tr>)}</tbody></table></div>}</section>}
      </div>

      <footer className="mt-10 border-t border-black/10 bg-white"><div className="mx-auto flex max-w-[1500px] flex-col gap-3 px-5 py-7 text-xs text-black/40 sm:flex-row sm:items-center sm:justify-between sm:px-8"><span>© {new Date().getFullYear()} KBX Spatial Atelier</span><span>Pricing · Estimating · Quotations</span></div></footer>

      {(editingItem || newItem) && editingItem && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4"><div className="my-8 w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl sm:p-8"><div className="flex items-start justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#910B0A]">Catalogue management</p><h2 className="mt-2 text-xl font-semibold">{newItem ? "Add catalogue item" : "Edit catalogue item"}</h2></div><button onClick={() => { setEditingItem(null); setNewItem(false); }} className="rounded-full border border-black/10 px-3 py-1.5 text-sm">✕</button></div><div className="mt-6 grid gap-4 sm:grid-cols-2"><div className="sm:col-span-2"><Field label="Item name" value={editingItem.material_name} onChange={v => setEditingItem(p => p ? { ...p, material_name: v } : p)} /></div><Field label="Category" value={editingItem.category} onChange={v => setEditingItem(p => p ? { ...p, category: v } : p)} /><Field label="Unit" value={editingItem.unit} onChange={v => setEditingItem(p => p ? { ...p, unit: v } : p)} /><label className="block"><span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-black/45">Item type</span><select value={editingItem.item_type} onChange={e => setEditingItem(p => p ? { ...p, item_type: e.target.value as CatalogueItem["item_type"] } : p)} className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm">{["material", "hardware", "processing", "accessory"].map(x => <option key={x}>{x}</option>)}</select></label><Field label="Unit price (GH₵)" value={editingItem.unit_price} onChange={v => setEditingItem(p => p ? { ...p, unit_price: Number(v) } : p)} type="number" min={0} /><Field label="Thickness" value={editingItem.thickness || ""} onChange={v => setEditingItem(p => p ? { ...p, thickness: v } : p)} /><Field label="Dimensions" value={editingItem.dimensions || ""} onChange={v => setEditingItem(p => p ? { ...p, dimensions: v } : p)} /><Field label="Colour / finish" value={editingItem.colour || ""} onChange={v => setEditingItem(p => p ? { ...p, colour: v } : p)} /><label className="block sm:col-span-2"><span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-black/45">Description</span><textarea rows={3} value={editingItem.description || ""} onChange={e => setEditingItem(p => p ? { ...p, description: e.target.value } : p)} className="w-full rounded-xl border border-black/10 px-4 py-3 text-sm outline-none focus:border-[#910B0A]" /></label><label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={editingItem.is_active} onChange={e => setEditingItem(p => p ? { ...p, is_active: e.target.checked } : p)} className="h-4 w-4 accent-[#910B0A]" /> Active in catalogue</label></div><div className="mt-7 flex justify-end gap-3"><button onClick={() => { setEditingItem(null); setNewItem(false); }} className="rounded-full border border-black/10 px-5 py-2.5 text-xs font-semibold">Cancel</button><button onClick={() => updateCatalogueItem(editingItem)} disabled={!editingItem.material_name.trim()} className="rounded-full bg-[#910B0A] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-40">Save item</button></div></div></div>}
    </main>
  );
}
