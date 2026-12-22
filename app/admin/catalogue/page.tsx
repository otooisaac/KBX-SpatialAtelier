"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type CatalogueItem = {
  id: string;
  material_name: string;
  category: string;
  item_type?: string | null;
  thickness?: string | null;
  dimensions?: string | null;
  colour?: string | null;
  unit: string;
  description?: string | null;
  image_path?: string | null;
  signed_image_url?: string | null;
  unit_price: number | string;
  is_active: boolean;
};

type ItemForm = {
  material_name: string;
  category: string;
  item_type: string;
  thickness: string;
  dimensions: string;
  colour: string;
  unit: string;
  description: string;
  unit_price: string;
  is_active: boolean;
};

const RED = "#910B0A";
const EMPTY_FORM: ItemForm = {
  material_name: "",
  category: "",
  item_type: "material",
  thickness: "",
  dimensions: "",
  colour: "",
  unit: "piece(s)",
  description: "",
  unit_price: "0",
  is_active: true,
};

const money = (value: number | string) =>
  `GH₵${Number(value || 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function CatalogueManagementPage() {
  const [items, setItems] = useState<CatalogueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("active");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ItemForm>(EMPTY_FORM);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/cabinetry-materials", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || result.success === false) {
        throw new Error(result.error || "Unable to load the catalogue.");
      }
      setItems(Array.isArray(result) ? result : result.materials || result.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load the catalogue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const categories = useMemo(
    () => Array.from(new Set(items.map((item) => item.category).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [items]
  );

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchesStatus = statusFilter === "all" || (statusFilter === "active" ? item.is_active !== false : item.is_active === false);
      const matchesCategory = categoryFilter === "all" || item.category === categoryFilter;
      const matchesSearch = !term || [item.material_name, item.category, item.item_type, item.thickness, item.dimensions, item.colour, item.unit]
        .some((value) => String(value || "").toLowerCase().includes(term));
      return matchesStatus && matchesCategory && matchesSearch;
    });
  }, [items, search, categoryFilter, statusFilter]);

  function startNew() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
    setError("");
    setNotice("");
  }

  function startEdit(item: CatalogueItem) {
    setEditingId(item.id);
    setForm({
      material_name: item.material_name || "",
      category: item.category || "",
      item_type: item.item_type || "material",
      thickness: item.thickness || "",
      dimensions: item.dimensions || "",
      colour: item.colour || "",
      unit: item.unit || "piece(s)",
      description: item.description || "",
      unit_price: String(item.unit_price ?? 0),
      is_active: item.is_active !== false,
    });
    setFormOpen(true);
    setError("");
    setNotice("");
  }

  async function saveItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const price = Number(form.unit_price);
      if (!Number.isFinite(price) || price < 0) throw new Error("Enter a valid unit price (zero or greater).");
      const payload = {
        ...form,
        unit_price: price,
        thickness: form.thickness || null,
        dimensions: form.dimensions || null,
        colour: form.colour || null,
        description: form.description || null,
      };
      const response = await fetch("/api/admin/cabinetry-materials", {
        method: editingId ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingId ? { id: editingId, ...payload } : payload),
      });
      const result = await response.json();
      if (!response.ok || result.success === false) throw new Error(result.error || "Unable to save this item.");
      setFormOpen(false);
      setEditingId(null);
      setNotice(editingId ? "Catalogue item updated." : "New catalogue item added.");
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save this item.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: CatalogueItem) {
    const nextActive = item.is_active === false;
    const message = nextActive ? `Reactivate “${item.material_name}”?` : `Deactivate “${item.material_name}”? It will no longer be available for new selections.`;
    if (!window.confirm(message)) return;
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/cabinetry-materials", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, is_active: nextActive }),
      });
      const result = await response.json();
      if (!response.ok || result.success === false) throw new Error(result.error || "Unable to update item status.");
      setNotice(nextActive ? "Catalogue item reactivated." : "Catalogue item deactivated.");
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update item status.");
    }
  }

  const fieldClass = "w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-neutral-900";
  const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-neutral-600";

  return (
    <main className="min-h-screen bg-[#f5f5f4] px-4 py-6 text-neutral-900 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 border-b border-neutral-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link href="/admin/project" className="text-xs font-semibold text-neutral-500 hover:text-black">← Back to Project Management</Link>
            <p className="mt-3 text-xs font-bold uppercase tracking-[0.22em]" style={{ color: RED }}>KBX Spatial Atelier · Admin</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Materials & Accessories Catalogue</h1>
            <p className="mt-2 max-w-2xl text-sm text-neutral-500">Manage the materials, hardware, accessories and their current unit prices used by the quotation estimator.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/pricing-and-quotations" className="rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold hover:border-black">Pricing & Quotations</Link>
            <button onClick={() => void loadItems()} className="rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold hover:border-black">Refresh</button>
            <button onClick={startNew} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-white" style={{ background: RED }}>+ Add catalogue item</button>
          </div>
        </header>

        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
        {notice && <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>}

        {formOpen && (
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{editingId ? "Edit catalogue item" : "Add catalogue item"}</h2>
                <p className="mt-1 text-xs text-neutral-500">Required fields are item name, category, unit and unit price.</p>
              </div>
              <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg px-3 py-2 text-sm font-semibold text-neutral-500 hover:bg-neutral-100">Close</button>
            </div>
            <form onSubmit={saveItem} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label><span className={labelClass}>Item name *</span><input required className={fieldClass} value={form.material_name} onChange={(e) => setForm({ ...form, material_name: e.target.value })} placeholder="e.g. Laminated Matte Board" /></label>
              <label><span className={labelClass}>Category *</span><input required list="catalogue-categories" className={fieldClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="e.g. Boards" /><datalist id="catalogue-categories">{categories.map((category) => <option key={category} value={category} />)}</datalist></label>
              <label><span className={labelClass}>Item type</span><select className={fieldClass} value={form.item_type} onChange={(e) => setForm({ ...form, item_type: e.target.value })}><option value="material">Material</option><option value="hardware">Hardware</option><option value="accessory">Accessory</option><option value="service">Service / Processing</option><option value="other">Other</option></select></label>
              <label><span className={labelClass}>Unit *</span><input required className={fieldClass} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="e.g. sheet(s), metre, piece(s)" /></label>
              <label><span className={labelClass}>Unit price (GH₵) *</span><input required type="number" min="0" step="0.01" className={fieldClass} value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} /></label>
              <label><span className={labelClass}>Thickness</span><input className={fieldClass} value={form.thickness} onChange={(e) => setForm({ ...form, thickness: e.target.value })} placeholder="e.g. 18mm" /></label>
              <label><span className={labelClass}>Dimensions</span><input className={fieldClass} value={form.dimensions} onChange={(e) => setForm({ ...form, dimensions: e.target.value })} placeholder="e.g. 4 × 8ft" /></label>
              <label><span className={labelClass}>Colour / Finish</span><input className={fieldClass} value={form.colour} onChange={(e) => setForm({ ...form, colour: e.target.value })} /></label>
              <label className="sm:col-span-2 lg:col-span-1"><span className={labelClass}>Description</span><input className={fieldClass} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
              <label className="flex items-center gap-3 self-end rounded-xl border border-neutral-200 px-3 py-3 text-sm"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Available for new quotations</label>
              <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
                <button disabled={saving} className="rounded-xl px-5 py-3 text-sm font-semibold text-white disabled:opacity-50" style={{ background: RED }}>{saving ? "Saving…" : editingId ? "Save changes" : "Add item"}</button>
                <button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-neutral-300 px-5 py-3 text-sm font-semibold">Cancel</button>
              </div>
            </form>
          </section>
        )}

        <section className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-neutral-200 bg-white p-4"><p className="text-xs font-medium text-neutral-500">Total catalogue records</p><p className="mt-1 text-2xl font-semibold">{items.length}</p></div>
          <div className="rounded-2xl border border-neutral-200 bg-white p-4"><p className="text-xs font-medium text-neutral-500">Active items</p><p className="mt-1 text-2xl font-semibold">{items.filter((item) => item.is_active !== false).length}</p></div>
          <div className="rounded-2xl border border-neutral-200 bg-white p-4"><p className="text-xs font-medium text-neutral-500">Inactive items</p><p className="mt-1 text-2xl font-semibold">{items.filter((item) => item.is_active === false).length}</p></div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
          <div className="grid gap-3 border-b border-neutral-200 p-4 sm:grid-cols-3">
            <input className={fieldClass} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, category, size…" />
            <select className={fieldClass} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}><option value="all">All categories</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select>
            <select className={fieldClass} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="active">Active items</option><option value="inactive">Inactive items</option><option value="all">All items</option></select>
          </div>
          {loading ? <div className="p-10 text-center text-sm text-neutral-500">Loading catalogue…</div> : filteredItems.length === 0 ? <div className="p-10 text-center text-sm text-neutral-500">No catalogue items match this filter.</div> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500"><tr><th className="px-4 py-3">Item</th><th className="px-4 py-3">Category / Type</th><th className="px-4 py-3">Specifications</th><th className="px-4 py-3">Unit</th><th className="px-4 py-3 text-right">Unit price</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
                <tbody className="divide-y divide-neutral-100">
                  {filteredItems.map((item) => <tr key={item.id} className="hover:bg-neutral-50/70">
                    <td className="px-4 py-4"><p className="font-semibold">{item.material_name}</p>{item.description && <p className="mt-1 max-w-xs text-xs text-neutral-500">{item.description}</p>}</td>
                    <td className="px-4 py-4"><p>{item.category}</p><p className="mt-1 text-xs capitalize text-neutral-500">{item.item_type || "material"}</p></td>
                    <td className="px-4 py-4 text-xs text-neutral-600">{[item.thickness, item.dimensions, item.colour].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="px-4 py-4">{item.unit}</td>
                    <td className="px-4 py-4 text-right font-semibold tabular-nums">{money(item.unit_price)}</td>
                    <td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.is_active === false ? "bg-neutral-100 text-neutral-500" : "bg-green-50 text-green-700"}`}>{item.is_active === false ? "Inactive" : "Active"}</span></td>
                    <td className="px-4 py-4"><div className="flex justify-end gap-2"><button onClick={() => startEdit(item)} className="rounded-lg border border-neutral-300 px-3 py-2 text-xs font-semibold hover:border-black">Edit</button><button onClick={() => void toggleActive(item)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${item.is_active === false ? "bg-neutral-900 text-white" : "border border-red-200 text-red-700 hover:bg-red-50"}`}>{item.is_active === false ? "Reactivate" : "Deactivate"}</button></div></td>
                  </tr>)}
                </tbody>
              </table>
            </div>
          )}
          <div className="border-t border-neutral-200 px-4 py-3 text-xs text-neutral-500">Showing {filteredItems.length} of {items.length} catalogue records. Deactivated items are retained in the database and hidden from active selections.</div>
        </section>

        <p className="text-xs leading-5 text-neutral-500">Price changes affect future estimator calculations that use the selected catalogue record. Previously saved quotation revisions should retain their recorded prices. Some estimator costs are still hardcoded and will need a separate, controlled migration into this catalogue before they can be managed here.</p>
      </div>
    </main>
  );
}
