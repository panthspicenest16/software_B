import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/client";
import { compressImage } from "../utils/image";

const round2 = (n) => {
  if (!Number.isFinite(n) || n === 0) return 0;
  const sign = n < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(n) * 100 + 1e-9)) / 100;
};

const UNIT_PRESETS = ["250 gm", "500 gm", "1 kg", "1 pcs", "1 ltr", "1 pkt"];

const EMPTY_FORM = {
  id: "",
  name: "",
  unit: "",
  costPrice: "",
  mrp: "",
  sellPrice: "",
  stock: "",
  image: "",
};

export default function ProductsPage({
  products,
  searchQuery,
  onCreateProduct,
  onUpdateProduct,
  onAdjustStock,
  onDeleteProduct,
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [stockFilter, setStockFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [stockHistory, setStockHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyOffline, setHistoryOffline] = useState(false);
  const fileInputRef = useRef(null);
  const scrollContainerRef = useRef(null);

  const selectedProduct = useMemo(
    () => products.find((p) => p._id === selectedProductId) || null,
    [products, selectedProductId]
  );

  useEffect(() => {
    if (form.id && !products.some((p) => p._id === form.id)) {
      setForm(EMPTY_FORM);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
    if (selectedProductId && !products.some((p) => p._id === selectedProductId)) {
      setSelectedProductId("");
      setStockHistory([]);
    }
  }, [products, form.id, selectedProductId]);

  useEffect(() => {
    if (!selectedProductId) {
      setStockHistory([]);
      return;
    }
    let cancelled = false;
    setHistoryLoading(true);
    api
      .getStockHistory(selectedProductId)
      .then((data) => {
        if (cancelled) return;
        setStockHistory(data.history || []);
        setHistoryOffline(Boolean(data.offline));
      })
      .catch(() => {
        if (!cancelled) setStockHistory([]);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedProductId, selectedProduct?.stock]);

  const inventoryStats = useMemo(() => {
    let stockCostValue = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    for (const p of products) {
      stockCostValue += (p.costPrice || 0) * p.stock;
      if (p.stock === 0) outOfStockCount += 1;
      else if (p.stock <= 5) lowStockCount += 1;
    }
    return {
      total: products.length,
      stockCostValue: round2(stockCostValue),
      lowStockCount,
      outOfStockCount,
    };
  }, [products]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (stockFilter === "low" && !(p.stock > 0 && p.stock <= 5)) return false;
      if (stockFilter === "out" && p.stock !== 0) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.unit.toLowerCase().includes(q);
    });
  }, [products, searchQuery, stockFilter]);

  const sellNum = Number.isFinite(Number(form.sellPrice)) ? Number(form.sellPrice) : 0;
  const costNum = Number.isFinite(Number(form.costPrice)) ? Number(form.costPrice) : 0;
  const mrpNum =
    form.mrp !== "" && Number.isFinite(Number(form.mrp)) ? Number(form.mrp) : sellNum;
  const previewMargin = round2(sellNum - costNum);
  const previewMrpDiscount = round2(Math.max(0, mrpNum - sellNum));

  async function handlePhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError("");
    try {
      const dataUrl = await compressImage(file);
      setForm((prev) => ({ ...prev, image: dataUrl }));
    } catch (err) {
      setPhotoError(err.message || "Could not load photo");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const costPrice = Number(form.costPrice || 0);
    const sellPrice = Number(form.sellPrice);
    const mrp = form.mrp !== "" ? Number(form.mrp) : sellPrice;
    const stock = Math.floor(Number(form.stock || 0));
    if (
      !Number.isFinite(costPrice) ||
      costPrice < 0 ||
      !Number.isFinite(sellPrice) ||
      sellPrice < 0 ||
      !Number.isFinite(mrp) ||
      mrp < 0 ||
      !Number.isFinite(stock) ||
      stock < 0
    ) {
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name,
        unit: form.unit,
        costPrice,
        mrp,
        sellPrice,
        stock,
        image: form.image || "",
      };
      if (form.id) {
        await onUpdateProduct(form.id, payload);
      } else {
        await onCreateProduct(payload);
      }
      setForm(EMPTY_FORM);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } finally {
      setSaving(false);
    }
  }

  function startEdit(p) {
    setForm({
      id: p._id,
      name: p.name,
      unit: p.unit,
      costPrice: String(p.costPrice),
      mrp: String(p.mrp ?? p.sellPrice),
      sellPrice: String(p.sellPrice),
      stock: String(p.stock),
      image: p.image || "",
    });
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div ref={scrollContainerRef} className="h-full overflow-y-auto p-3 sm:p-5">
      <div className="mx-auto max-w-7xl space-y-4">
        {/* Inventory Summary Strip */}
        <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-3">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">Total Products</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-zinc-900">
              {inventoryStats.total}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">Stock Value (Cost)</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-zinc-900">
              ₹{inventoryStats.stockCostValue.toFixed(0)}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">Low Stock (≤5)</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-amber-600">
              {inventoryStats.lowStockCount}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">Out of Stock</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-red-600">
              {inventoryStats.outOfStockCount}
            </p>
          </div>
        </section>

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[360px_1fr]">
          {/* Add / Edit Product Card */}
          <section className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
            <h2 className="text-sm font-bold text-zinc-900">
              {form.id ? "Edit Product" : "Add Product"}
            </h2>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {/* Photo Upload */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Product Photo (Optional)
                </label>
                <div className="flex items-center gap-3">
                  {form.image ? (
                    <img
                      src={form.image}
                      alt="Preview"
                      className="h-14 w-14 shrink-0 rounded-xl border border-zinc-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 text-xs font-medium text-zinc-400">
                      Photo
                    </div>
                  )}

                  <div className="flex flex-1 flex-wrap gap-2">
                    <label className="cursor-pointer rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 active:scale-95">
                      {form.image ? "Change Photo" : "Upload Photo"}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoChange}
                        className="hidden"
                      />
                    </label>
                    {form.image && (
                      <button
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, image: "" }));
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        className="cursor-pointer rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                {photoError && <p className="mt-1 text-xs text-red-600">{photoError}</p>}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">Product Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Basmati Rice, Milk, Soap"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">Weight / Unit *</label>
                <input
                  type="text"
                  required
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  placeholder="e.g. 1 kg, 500 gm, 1 pcs"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {UNIT_PRESETS.map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setForm({ ...form, unit: u })}
                      className={`cursor-pointer rounded-md border px-2 py-0.5 text-xs font-medium transition active:scale-95 ${
                        form.unit === u
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100"
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3 Prices: MRP, Selling Price, Purchase Cost */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-700">
                    MRP (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.mrp}
                    onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                    placeholder="0"
                    className="w-full rounded-lg border border-zinc-300 px-2.5 py-2 text-sm tabular-nums focus:border-zinc-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-700">
                    Selling Price *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.sellPrice}
                    onChange={(e) => setForm({ ...form, sellPrice: e.target.value })}
                    placeholder="0"
                    className="w-full rounded-lg border border-zinc-300 px-2.5 py-2 text-sm font-semibold tabular-nums focus:border-zinc-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    className="mb-1 block text-[11px] font-semibold text-zinc-700"
                    title="Your purchase cost (kitne me padti hai)"
                  >
                    Your Cost (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.costPrice}
                    onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                    placeholder="0"
                    className="w-full rounded-lg border border-zinc-300 px-2.5 py-2 text-sm tabular-nums focus:border-zinc-900 focus:outline-none"
                  />
                </div>
              </div>

              {form.sellPrice !== "" && (
                <div className="flex items-center justify-between rounded-lg bg-zinc-50 px-3 py-2 text-xs font-medium">
                  <div>
                    <span className="text-zinc-500">Profit: </span>
                    <span className={previewMargin >= 0 ? "font-bold text-emerald-600" : "font-bold text-red-600"}>
                      ₹{previewMargin.toFixed(2)}
                    </span>
                  </div>
                  {previewMrpDiscount > 0 && (
                    <div>
                      <span className="text-zinc-500">MRP Off: </span>
                      <span className="font-bold text-amber-600">₹{previewMrpDiscount.toFixed(2)}</span>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">Stock Quantity *</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  placeholder="0"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm tabular-nums focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 cursor-pointer rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-800 active:scale-[0.98] disabled:opacity-50"
                >
                  {saving ? "Saving..." : form.id ? "Update Product" : "Save Product"}
                </button>
                {form.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setForm(EMPTY_FORM);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="cursor-pointer rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </section>

          {/* Inventory + Stock History Column */}
          <div className="space-y-4">
          <section className="rounded-xl border border-zinc-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 sm:px-5">
              <h2 className="text-sm font-bold text-zinc-900">Inventory ({filtered.length})</h2>
              <div className="flex gap-1 rounded-lg bg-zinc-100 p-0.5">
                {[
                  { id: "all", label: "All" },
                  { id: "low", label: "Low" },
                  { id: "out", label: "Out" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStockFilter(f.id)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                      stockFilter === f.id
                        ? "bg-white text-zinc-900 shadow-2xs"
                        : "text-zinc-600 hover:text-zinc-900"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <p className="py-10 text-center text-xs text-zinc-400">No products found.</p>
            ) : (
              <>
                {/* Mobile Inventory Cards */}
                <div className="divide-y divide-zinc-100 md:hidden">
                  {filtered.map((p) => {
                    const margin = round2(p.sellPrice - p.costPrice);
                    const isSelected = selectedProductId === p._id;
                    return (
                      <div
                        key={p._id}
                        onClick={() => setSelectedProductId(p._id)}
                        className={`cursor-pointer space-y-2.5 p-3.5 transition ${
                          isSelected ? "bg-zinc-100/80 ring-1 ring-inset ring-zinc-900" : "hover:bg-zinc-50"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          {p.image ? (
                            <img
                              src={p.image}
                              alt={p.name}
                              className="h-11 w-11 shrink-0 rounded-lg border border-zinc-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-100 text-sm font-bold text-zinc-500">
                              {p.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-sm font-semibold text-zinc-900">{p.name}</p>
                              <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-600">
                                {p.unit}
                              </span>
                              {p.pendingSync && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                  Pending
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-zinc-500 tabular-nums">
                              Sell ₹{p.sellPrice.toFixed(0)}
                              {p.mrp > p.sellPrice ? ` (MRP ₹${p.mrp.toFixed(0)})` : ""} · Cost ₹{p.costPrice.toFixed(0)} ·{" "}
                              <span
                                className={
                                  margin >= 0 ? "font-semibold text-emerald-600" : "font-semibold text-red-600"
                                }
                              >
                                Profit ₹{margin.toFixed(0)}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 p-0.5">
                            <button
                              type="button"
                              onClick={() => onAdjustStock(p._id, -1)}
                              disabled={p.stock <= 0}
                              className="cursor-pointer rounded bg-white px-2.5 py-1 text-xs font-bold text-zinc-700 active:scale-95 disabled:opacity-40"
                            >
                              -1
                            </button>
                            <span className="min-w-7 text-center text-xs font-bold tabular-nums">
                              {p.stock}
                            </span>
                            <button
                              type="button"
                              onClick={() => onAdjustStock(p._id, 5)}
                              className="cursor-pointer rounded bg-white px-2 py-1 text-xs font-bold text-zinc-700 active:scale-95"
                            >
                              +5
                            </button>
                            <button
                              type="button"
                              onClick={() => onAdjustStock(p._id, 10)}
                              className="cursor-pointer rounded bg-zinc-900 px-2.5 py-1 text-xs font-bold text-white active:scale-95"
                            >
                              +10
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEdit(p)}
                              className="cursor-pointer rounded-md border border-zinc-200 bg-white px-3 py-1 text-xs font-semibold text-zinc-700 active:scale-95"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteProduct(p._id, p.name)}
                              className="cursor-pointer rounded-md bg-red-50 px-3 py-1 text-xs font-semibold text-red-600 active:scale-95"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto p-4 md:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-zinc-200 text-left text-xs font-semibold uppercase text-zinc-500">
                        <th className="px-2.5 py-2">Product</th>
                        <th className="px-2.5 py-2">Unit</th>
                        <th className="px-2.5 py-2 text-right">Cost</th>
                        <th className="px-2.5 py-2 text-right">MRP</th>
                        <th className="px-2.5 py-2 text-right">Sell Price</th>
                        <th className="px-2.5 py-2 text-right">Profit</th>
                        <th className="px-2.5 py-2 text-right">Stock</th>
                        <th className="px-2.5 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {filtered.map((p) => {
                        const margin = round2(p.sellPrice - p.costPrice);
                        const isSelected = selectedProductId === p._id;
                        return (
                          <tr
                            key={p._id}
                            onClick={() => setSelectedProductId(p._id)}
                            className={`cursor-pointer transition ${
                              isSelected ? "bg-zinc-100/90" : "hover:bg-zinc-50"
                            }`}
                          >
                            <td className="px-2.5 py-2.5">
                              <div className="flex items-center gap-2.5">
                                {p.image ? (
                                  <img
                                    src={p.image}
                                    alt={p.name}
                                    className="h-9 w-9 rounded-lg border border-zinc-200 object-cover"
                                  />
                                ) : (
                                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-100 text-xs font-bold text-zinc-500">
                                    {p.name.charAt(0).toUpperCase()}
                                  </div>
                                )}
                                <span className="font-semibold text-zinc-900">{p.name}</span>
                                {p.pendingSync && (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                    Pending
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-2.5 py-2.5 text-xs text-zinc-600">{p.unit}</td>
                            <td className="px-2.5 py-2.5 text-right tabular-nums text-zinc-600">
                              ₹{p.costPrice.toFixed(2)}
                            </td>
                            <td className="px-2.5 py-2.5 text-right tabular-nums text-zinc-400">
                              ₹{(p.mrp ?? p.sellPrice).toFixed(2)}
                            </td>
                            <td className="px-2.5 py-2.5 text-right font-semibold tabular-nums text-zinc-900">
                              ₹{p.sellPrice.toFixed(2)}
                            </td>
                            <td
                              className={`px-2.5 py-2.5 text-right font-semibold tabular-nums ${
                                margin >= 0 ? "text-emerald-600" : "text-red-600"
                              }`}
                            >
                              ₹{margin.toFixed(2)}
                            </td>
                            <td className="px-2.5 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 p-0.5">
                                <button
                                  type="button"
                                  onClick={() => onAdjustStock(p._id, -1)}
                                  disabled={p.stock <= 0}
                                  className="cursor-pointer rounded bg-white px-2 py-0.5 text-xs font-bold text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
                                >
                                  -1
                                </button>
                                <span className="min-w-7 text-center text-xs font-bold tabular-nums">
                                  {p.stock}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onAdjustStock(p._id, 5)}
                                  className="cursor-pointer rounded bg-white px-2 py-0.5 text-xs font-bold text-zinc-700 hover:bg-zinc-100"
                                >
                                  +5
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onAdjustStock(p._id, 10)}
                                  className="cursor-pointer rounded bg-zinc-900 px-2 py-0.5 text-xs font-bold text-white hover:bg-zinc-800"
                                >
                                  +10
                                </button>
                              </div>
                            </td>
                            <td className="px-2.5 py-2.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => startEdit(p)}
                                className="mr-1.5 cursor-pointer rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteProduct(p._id, p.name)}
                                className="cursor-pointer rounded-md bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* Stock Update History Panel */}
          <section className="rounded-xl border border-zinc-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 sm:px-5">
              <div>
                <h2 className="text-sm font-bold text-zinc-900">
                  Stock Update History
                  {selectedProduct ? ` — ${selectedProduct.name} (${selectedProduct.unit})` : ""}
                </h2>
                {!selectedProduct && (
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Click any product row above to view its stock additions, deductions, and edits.
                  </p>
                )}
              </div>
              {selectedProduct && (
                <div className="flex items-center gap-2">
                  {historyOffline && (
                    <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                      Cached
                    </span>
                  )}
                  <span className="rounded-md bg-zinc-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-zinc-700">
                    Current: {selectedProduct.stock}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedProductId("")}
                    className="cursor-pointer rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-600 hover:bg-zinc-50"
                  >
                    Close
                  </button>
                </div>
              )}
            </div>

            {!selectedProduct ? null : historyLoading ? (
              <p className="py-8 text-center text-xs text-zinc-400">Loading stock history...</p>
            ) : stockHistory.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-400">
                No stock updates recorded yet for this product.
              </p>
            ) : (
              <div className="overflow-x-auto p-4">
                <table className="w-full text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-left text-xs font-semibold uppercase text-zinc-500">
                      <th className="px-2.5 py-2">Date &amp; Time</th>
                      <th className="px-2.5 py-2">Reason</th>
                      <th className="px-2.5 py-2 text-right">Change</th>
                      <th className="px-2.5 py-2 text-right">Stock (Before → After)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {stockHistory.map((h) => (
                      <tr key={h._id || `${h.createdAt}-${h.reason}`} className="hover:bg-zinc-50">
                        <td className="px-2.5 py-2 whitespace-nowrap text-zinc-600">
                          {h.createdAt ? new Date(h.createdAt).toLocaleString() : h.date}
                        </td>
                        <td className="px-2.5 py-2 font-medium text-zinc-800">{h.reason}</td>
                        <td
                          className={`px-2.5 py-2 text-right font-bold tabular-nums ${
                            h.change >= 0 ? "text-emerald-600" : "text-red-600"
                          }`}
                        >
                          {h.change > 0 ? `+${h.change}` : h.change}
                        </td>
                        <td className="px-2.5 py-2 text-right tabular-nums text-zinc-700">
                          {h.previousStock} → <span className="font-bold text-zinc-900">{h.newStock}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          </div>
        </div>
      </div>
    </div>
  );
}
