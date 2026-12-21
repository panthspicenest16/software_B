const KEYS = {
  PRODUCTS: "pos_offline_products_v1",
  EXPENSES: "pos_offline_expenses_v1",
  SALES: "pos_offline_sales_v1",
  REPORT: "pos_offline_report_v1",
  REPORTS_MAP: "pos_offline_reports_map_v1",
  STOCK_HISTORY_MAP: "pos_offline_stock_history_v1",
  QUEUE: "pos_offline_queue_v1",
  FAILED_OPS: "pos_offline_failed_ops_v1",
  ID_MAP: "pos_offline_id_map_v1",
  BILL_SEQ: "pos_offline_bill_seq_v1",
  LAST_SYNC: "pos_offline_last_sync_v1",
};

const IST_OFFSET_MS = 330 * 60 * 1000;

const round2 = (n) => {
  const num = Number(n || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Math.sign(num) * 1e-9) * 100) / 100;
};

export function localDateStr(d = new Date()) {
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return localDateStr(new Date());
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const yyyy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(ist.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function generateClientId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `cid_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function readJson(key, fallback) {
  try {
    if (typeof localStorage === "undefined") return fallback;
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    if (typeof localStorage === "undefined") return false;
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function emitChange() {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new CustomEvent("pos:offline-change"));
  }
}

function sortProducts(list) {
  return [...list].sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""), "en", { sensitivity: "base" })
  );
}

function sortExpenses(list) {
  return [...list].sort((a, b) => {
    const da = String(a.expenseDate || "");
    const db = String(b.expenseDate || "");
    if (da !== db) return db.localeCompare(da);
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });
}

function sortSales(list) {
  return [...list].sort((a, b) =>
    String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
  );
}

// --- ID Mapping (temp offline IDs -> server Mongo IDs) ---

export function getIdMap() {
  return readJson(KEYS.ID_MAP, {});
}

export function resolveId(id) {
  if (!id) return id;
  const map = getIdMap();
  return map[id] || id;
}

export function setMappedId(tempId, realId) {
  if (!tempId || !realId || tempId === realId) return;
  const map = getIdMap();
  map[tempId] = realId;
  writeJson(KEYS.ID_MAP, map);
}

// --- Products Cache ---

export function getCachedProducts() {
  const list = readJson(KEYS.PRODUCTS, []);
  return Array.isArray(list) ? list : [];
}

export function setCachedProducts(products) {
  if (!Array.isArray(products)) return;
  writeJson(KEYS.PRODUCTS, sortProducts(products));
}

export function upsertCachedProduct(product) {
  if (!product?._id) return;
  const list = getCachedProducts();
  const idx = list.findIndex((p) => p._id === product._id);
  if (idx >= 0) {
    list[idx] = product;
  } else {
    list.push(product);
  }
  setCachedProducts(list);
}

export function removeCachedProduct(id) {
  const resolved = resolveId(id);
  const list = getCachedProducts().filter((p) => p._id !== id && p._id !== resolved);
  setCachedProducts(list);
}

// --- Expenses Cache ---

export function getCachedExpenses() {
  const list = readJson(KEYS.EXPENSES, []);
  return Array.isArray(list) ? list : [];
}

export function setCachedExpenses(expenses) {
  if (!Array.isArray(expenses)) return;
  writeJson(KEYS.EXPENSES, sortExpenses(expenses));
}

export function mergeCachedExpenses(expenses) {
  if (!Array.isArray(expenses) || expenses.length === 0) return;
  const byId = new Map(getCachedExpenses().map((e) => [e._id, e]));
  for (const exp of expenses) {
    if (exp?._id) byId.set(exp._id, exp);
  }
  setCachedExpenses(Array.from(byId.values()).slice(0, 500));
}

export function upsertCachedExpense(expense) {
  if (!expense?._id) return;
  const list = getCachedExpenses();
  const idx = list.findIndex((e) => e._id === expense._id);
  if (idx >= 0) {
    list[idx] = expense;
  } else {
    list.unshift(expense);
  }
  setCachedExpenses(list);
}

export function removeCachedExpense(id) {
  const resolved = resolveId(id);
  const list = getCachedExpenses().filter((e) => e._id !== id && e._id !== resolved);
  setCachedExpenses(list);
}

// --- Stock History Cache (per productId) ---

export function getCachedStockHistory(productId) {
  const resolved = resolveId(productId);
  if (!resolved) return [];
  const map = readJson(KEYS.STOCK_HISTORY_MAP, {});
  const entry = map[resolved];
  return Array.isArray(entry?.history) ? entry.history : [];
}

export function setCachedStockHistory(productId, history) {
  const resolved = resolveId(productId);
  if (!resolved || !Array.isArray(history)) return;
  const map = readJson(KEYS.STOCK_HISTORY_MAP, {});
  map[resolved] = {
    history: history.slice(0, 100),
    cachedAt: new Date().toISOString(),
  };
  const keys = Object.keys(map);
  if (keys.length > 50) {
    keys.sort((a, b) =>
      String(map[a].cachedAt || "").localeCompare(String(map[b].cachedAt || ""))
    );
    for (const k of keys.slice(0, keys.length - 50)) {
      delete map[k];
    }
  }
  writeJson(KEYS.STOCK_HISTORY_MAP, map);
}

// --- Rolling Sales Cache ---

export function getCachedSales() {
  const list = readJson(KEYS.SALES, []);
  return Array.isArray(list) ? list : [];
}

export function mergeCachedSales(sales) {
  if (!Array.isArray(sales) || sales.length === 0) return;
  const byId = new Map(getCachedSales().map((s) => [s._id, s]));
  for (const s of sales) {
    if (s?._id) byId.set(s._id, s);
  }
  const merged = sortSales(Array.from(byId.values())).slice(0, 500);
  writeJson(KEYS.SALES, merged);
}

export function recordOnlineSale(sale, soldItems = []) {
  const products = getCachedProducts();
  if (products.length > 0 && Array.isArray(soldItems) && soldItems.length > 0) {
    const qtyByPid = new Map();
    for (const item of soldItems) {
      const pid = resolveId(item.productId);
      qtyByPid.set(pid, (qtyByPid.get(pid) || 0) + Number(item.qty || 0));
    }
    const nextProducts = products.map((p) => {
      const sold = qtyByPid.get(p._id) || 0;
      return sold > 0 ? { ...p, stock: Math.max(0, (p.stock || 0) - sold) } : p;
    });
    setCachedProducts(nextProducts);
  }
  if (sale?._id) {
    mergeCachedSales([sale]);
  }
}

export function recordOnlineDeleteSale(id) {
  const resolved = resolveId(id);
  const sales = getCachedSales();
  const target =
    sales.find((s) => s._id === id || s._id === resolved) ||
    readJson(KEYS.REPORT, null)?.sales?.find((s) => s._id === id || s._id === resolved);

  if (target?.items?.length) {
    const products = getCachedProducts();
    const byId = new Map(products.map((p) => [p._id, { ...p }]));
    for (const item of target.items) {
      const pid = resolveId(item.productId);
      const prod = byId.get(pid) || byId.get(item.productId);
      if (prod) {
        prod.stock = (prod.stock || 0) + Number(item.qty || 0);
        byId.set(prod._id, prod);
      }
    }
    setCachedProducts(Array.from(byId.values()));
  }

  if (sales.length > 0) {
    writeJson(
      KEYS.SALES,
      sales.filter((s) => s._id !== id && s._id !== resolved)
    );
  }
}

// --- Report Cache & Offline Synthesis ---

export function setCachedReport(report) {
  if (!report || typeof report !== "object") return;
  writeJson(KEYS.REPORT, report);
  if (Array.isArray(report.sales)) mergeCachedSales(report.sales);
  if (Array.isArray(report.expenses)) mergeCachedExpenses(report.expenses);
  if (report.startDate && report.endDate) {
    const map = readJson(KEYS.REPORTS_MAP, {});
    map[`${report.startDate}:${report.endDate}`] = {
      ...report,
      _cachedAt: new Date().toISOString(),
    };
    const keys = Object.keys(map);
    if (keys.length > 12) {
      keys.sort((a, b) =>
        String(map[a]._cachedAt || "").localeCompare(String(map[b]._cachedAt || ""))
      );
      for (const k of keys.slice(0, keys.length - 12)) {
        delete map[k];
      }
    }
    writeJson(KEYS.REPORTS_MAP, map);
  }
}

function buildReportFromLists(s, e, baseSales, baseExpenses, extraMeta = {}) {
  const queue = getPendingQueue();
  const deletedSaleIds = new Set(
    queue.filter((op) => op.type === "deleteSale").map((op) => resolveId(op.payload?.id))
  );
  const deletedExpenseIds = new Set(
    queue.filter((op) => op.type === "deleteExpense").map((op) => resolveId(op.payload?.id))
  );

  const filteredBaseSales = baseSales.filter((sale) => {
    if (deletedSaleIds.has(sale._id)) return false;
    const day = localDateStr(new Date(sale.createdAt));
    return day >= s && day <= e;
  });

  const filteredBaseExpenses = baseExpenses.filter((exp) => {
    if (deletedExpenseIds.has(exp._id)) return false;
    return exp.expenseDate >= s && exp.expenseDate <= e;
  });

  const seenSaleIds = new Set(filteredBaseSales.map((x) => x.clientId || x._id));
  const pendingSales = [];
  for (const op of queue) {
    if (op.type === "createSale" && op.meta?.sale) {
      const sale = op.meta.sale;
      const day = localDateStr(new Date(sale.createdAt));
      if (day >= s && day <= e && !seenSaleIds.has(sale.clientId || sale._id)) {
        pendingSales.push(sale);
        seenSaleIds.add(sale.clientId || sale._id);
      }
    }
  }

  const seenExpIds = new Set(filteredBaseExpenses.map((x) => x.clientId || x._id));
  const pendingExpenses = [];
  for (const op of queue) {
    if (op.type === "createExpense" && op.meta?.expense) {
      const exp = op.meta.expense;
      if (
        exp.expenseDate >= s &&
        exp.expenseDate <= e &&
        !seenExpIds.has(exp.clientId || exp._id)
      ) {
        pendingExpenses.push(exp);
        seenExpIds.add(exp.clientId || exp._id);
      }
    }
  }

  const sales = sortSales([...pendingSales, ...filteredBaseSales]);
  const expenses = sortExpenses([...pendingExpenses, ...filteredBaseExpenses]);

  const summary = {
    billCount: sales.length,
    grossSales: 0,
    totalDiscount: 0,
    totalMrpDiscount: 0,
    netSales: 0,
    totalCost: 0,
    salesProfit: 0,
    totalExpense: 0,
    totalProfit: 0,
    cashSales: 0,
    onlineSales: 0,
    cashBills: 0,
    onlineBills: 0,
  };

  const dailyMap = new Map();
  const ensureDay = (dayKey) => {
    if (!dailyMap.has(dayKey)) {
      dailyMap.set(dayKey, {
        day: dayKey,
        billCount: 0,
        cashSales: 0,
        onlineSales: 0,
        totalDiscount: 0,
        netSales: 0,
        totalCost: 0,
        salesProfit: 0,
        totalExpense: 0,
        totalProfit: 0,
      });
    }
    return dailyMap.get(dayKey);
  };

  for (const sale of sales) {
    summary.grossSales = round2(summary.grossSales + (sale.subtotal || 0));
    summary.totalDiscount = round2(summary.totalDiscount + (sale.discountAmount || 0));
    summary.totalMrpDiscount = round2(summary.totalMrpDiscount + (sale.mrpDiscountTotal || 0));
    summary.netSales = round2(summary.netSales + (sale.total || 0));
    summary.totalCost = round2(summary.totalCost + (sale.totalCost || 0));
    summary.salesProfit = round2(summary.salesProfit + (sale.profit || 0));

    if (sale.paymentMode === "cash") {
      summary.cashSales = round2(summary.cashSales + (sale.total || 0));
      summary.cashBills += 1;
    } else {
      summary.onlineSales = round2(summary.onlineSales + (sale.total || 0));
      summary.onlineBills += 1;
    }

    const d = ensureDay(localDateStr(new Date(sale.createdAt)));
    d.billCount += 1;
    if (sale.paymentMode === "cash") d.cashSales = round2(d.cashSales + (sale.total || 0));
    else d.onlineSales = round2(d.onlineSales + (sale.total || 0));
    d.totalDiscount = round2(d.totalDiscount + (sale.discountAmount || 0));
    d.netSales = round2(d.netSales + (sale.total || 0));
    d.totalCost = round2(d.totalCost + (sale.totalCost || 0));
    d.salesProfit = round2(d.salesProfit + (sale.profit || 0));
  }

  for (const exp of expenses) {
    summary.totalExpense = round2(summary.totalExpense + (exp.amount || 0));
    const d = ensureDay(exp.expenseDate);
    d.totalExpense = round2(d.totalExpense + (exp.amount || 0));
  }

  summary.totalProfit = round2(summary.salesProfit - summary.totalExpense);

  const daily = Array.from(dailyMap.values())
    .map((d) => ({
      ...d,
      totalProfit: round2(d.salesProfit - d.totalExpense),
    }))
    .sort((a, b) => (a.day < b.day ? 1 : -1));

  return {
    startDate: s,
    endDate: e,
    summary,
    daily,
    sales,
    expenses,
    ...extraMeta,
  };
}

export function getCachedReport(start, end) {
  const today = localDateStr();
  let s = (start || today).trim();
  let e = (end || s).trim();
  if (s > e) [s, e] = [e, s];

  const map = readJson(KEYS.REPORTS_MAP, {});
  const exact = map[`${s}:${e}`];
  const last = readJson(KEYS.REPORT, null);
  const exactBase = exact || (last && last.startDate === s && last.endDate === e ? last : null);

  const baseSales = exactBase?.sales || getCachedSales();
  const baseExpenses = exactBase?.expenses || getCachedExpenses();

  return buildReportFromLists(s, e, baseSales, baseExpenses, {
    offline: true,
    hasCachedBase: Boolean(exactBase || baseSales.length > 0 || baseExpenses.length > 0),
  });
}

// Overlay pending offline mutations onto fresh online server data
export function overlayPendingOnProducts(serverProducts) {
  const queue = getPendingQueue();
  if (queue.length === 0) return serverProducts;

  const byId = new Map((serverProducts || []).map((p) => [p._id, { ...p }]));
  for (const op of queue) {
    if (op.type === "createProduct" && op.meta?.tempId) {
      const p = op.payload;
      byId.set(op.meta.tempId, {
        _id: op.meta.tempId,
        ...p,
        offline: true,
        pendingSync: true,
      });
    } else if (op.type === "updateProduct") {
      const pid = resolveId(op.payload?.id);
      const existing = byId.get(pid);
      if (existing) {
        byId.set(pid, { ...existing, ...op.payload.body, pendingSync: true });
      }
    } else if (op.type === "adjustStock") {
      const pid = resolveId(op.payload?.id);
      const existing = byId.get(pid);
      if (existing) {
        byId.set(pid, {
          ...existing,
          stock: Math.max(0, (existing.stock || 0) + Number(op.payload.delta || 0)),
          pendingSync: true,
        });
      }
    } else if (op.type === "deleteProduct") {
      byId.delete(resolveId(op.payload?.id));
    } else if (op.type === "createSale") {
      for (const item of op.payload?.items || []) {
        const pid = resolveId(item.productId);
        const existing = byId.get(pid);
        if (existing) {
          byId.set(pid, {
            ...existing,
            stock: Math.max(0, (existing.stock || 0) - Number(item.qty || 0)),
          });
        }
      }
    }
  }
  return sortProducts(Array.from(byId.values()));
}

export function overlayPendingOnExpenses(serverExpenses, start, end) {
  const queue = getPendingQueue();
  if (queue.length === 0) return serverExpenses;

  const deletedIds = new Set(
    queue.filter((op) => op.type === "deleteExpense").map((op) => resolveId(op.payload?.id))
  );
  const base = (serverExpenses || []).filter((e) => !deletedIds.has(e._id));
  const seen = new Set(base.map((e) => e.clientId || e._id));

  let s = start ? start.trim() : null;
  let e = end ? end.trim() : s;
  if (s && e && s > e) [s, e] = [e, s];

  const pending = [];
  for (const op of queue) {
    if (op.type === "createExpense" && op.meta?.expense) {
      const exp = op.meta.expense;
      if (seen.has(exp.clientId || exp._id)) continue;
      if (s && e && (exp.expenseDate < s || exp.expenseDate > e)) continue;
      pending.push(exp);
      seen.add(exp.clientId || exp._id);
    }
  }

  return sortExpenses([...pending, ...base]);
}

export function overlayPendingOnReport(serverReport) {
  if (!serverReport || getPendingCount() === 0) return serverReport;
  return buildReportFromLists(
    serverReport.startDate,
    serverReport.endDate,
    serverReport.sales || [],
    serverReport.expenses || [],
    { offline: false }
  );
}

// --- Persistent FIFO Sync Queue & Failed Ops ---

export function getPendingQueue() {
  const q = readJson(KEYS.QUEUE, []);
  return Array.isArray(q) ? q : [];
}

export function getPendingCount() {
  return getPendingQueue().length;
}

function saveQueue(queue) {
  writeJson(KEYS.QUEUE, queue);
  emitChange();
}

export function getFailedOps() {
  const list = readJson(KEYS.FAILED_OPS, []);
  return Array.isArray(list) ? list : [];
}

function saveFailedOps(list) {
  writeJson(KEYS.FAILED_OPS, list);
  emitChange();
}

export function requeueFailedOps() {
  const failed = getFailedOps();
  if (failed.length === 0) return 0;
  const queue = getPendingQueue();
  const reset = failed.map((op) => ({
    ...op,
    attempts: 0,
    lastError: null,
  }));
  saveQueue([...queue, ...reset]);
  saveFailedOps([]);
  return reset.length;
}

export function discardFailedOp(id) {
  const failed = getFailedOps();
  const next = failed.filter((op) => op.id !== id);
  saveFailedOps(next);
  return next.length !== failed.length;
}

export function enqueueOperation(op) {
  const queue = getPendingQueue();
  const entry = {
    id: op.id || generateClientId(),
    type: op.type,
    payload: op.payload,
    meta: op.meta || {},
    createdAt: op.createdAt || new Date().toISOString(),
    attempts: 0,
    lastError: null,
  };
  queue.push(entry);
  saveQueue(queue);
  return entry;
}

export function getLastSyncAt() {
  return readJson(KEYS.LAST_SYNC, null);
}

function nextOfflineBillNo() {
  const current = Number(readJson(KEYS.BILL_SEQ, 0)) || 0;
  const next = current + 1;
  writeJson(KEYS.BILL_SEQ, next);
  return `OFF-${next}`;
}

// --- Optimistic Offline Operations ---

export function queueOfflineSale(body) {
  const { paymentMode, items = [], discountType = "flat", discountValue = 0 } = body || {};
  if (!["cash", "online"].includes(paymentMode)) {
    throw new Error("paymentMode must be 'cash' or 'online'");
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Cart is empty");
  }

  const qtyMap = new Map();
  for (const item of items) {
    const pid = String(item.productId || "");
    const qty = Math.floor(Number(item.qty || 0));
    if (!pid || !Number.isFinite(qty) || qty <= 0) {
      throw new Error("Invalid product or quantity in cart");
    }
    qtyMap.set(pid, (qtyMap.get(pid) || 0) + qty);
  }

  const products = getCachedProducts();
  const byId = new Map(products.map((p) => [p._id, { ...p }]));

  const resolvedItems = [];
  let subtotal = 0;
  let totalCost = 0;
  let mrpDiscountTotal = 0;

  for (const [pid, qty] of qtyMap.entries()) {
    const prod = byId.get(pid) || byId.get(resolveId(pid));
    if (!prod) {
      throw new Error("One of the products was not found in offline cache");
    }
    if ((prod.stock || 0) < qty) {
      throw new Error(`Insufficient stock for '${prod.name}' (available: ${prod.stock})`);
    }
  }

  for (const [pid, qty] of qtyMap.entries()) {
    const prod = byId.get(pid) || byId.get(resolveId(pid));
    prod.stock = Math.max(0, (prod.stock || 0) - qty);
    byId.set(prod._id, prod);

    const lineTotal = round2(prod.sellPrice * qty);
    const lineCost = round2((prod.costPrice || 0) * qty);
    const itemMrp = prod.mrp && prod.mrp > prod.sellPrice ? prod.mrp : prod.sellPrice;
    const mrpDiscount = round2((itemMrp - prod.sellPrice) * qty);

    subtotal = round2(subtotal + lineTotal);
    totalCost = round2(totalCost + lineCost);
    mrpDiscountTotal = round2(mrpDiscountTotal + mrpDiscount);

    resolvedItems.push({
      productId: prod._id,
      productName: prod.name,
      unit: prod.unit,
      qty,
      costPrice: prod.costPrice || 0,
      mrp: itemMrp,
      sellPrice: prod.sellPrice,
      lineTotal,
      lineCost,
      mrpDiscount,
    });
  }

  const dType = discountType === "percent" ? "percent" : "flat";
  let dVal = Math.max(0, Number(discountValue || 0));
  if (!Number.isFinite(dVal)) dVal = 0;

  let discountAmount = 0;
  if (dType === "percent") {
    dVal = Math.min(dVal, 100);
    discountAmount = round2(subtotal * (dVal / 100));
  } else {
    discountAmount = round2(Math.min(dVal, subtotal));
  }

  const total = round2(Math.max(0, subtotal - discountAmount));
  const profit = round2(total - totalCost);

  const clientId = body.clientId || generateClientId();
  const createdAt = body.createdAt || new Date().toISOString();
  const tempId = `offline_sale_${clientId}`;

  const sale = {
    _id: tempId,
    clientId,
    billNo: nextOfflineBillNo(),
    paymentMode,
    items: resolvedItems,
    subtotal,
    discountType: dType,
    discountValue: round2(dVal),
    discountAmount,
    mrpDiscountTotal,
    total,
    totalCost,
    profit,
    createdAt,
    offline: true,
    pendingSync: true,
  };

  setCachedProducts(Array.from(byId.values()));

  enqueueOperation({
    id: clientId,
    type: "createSale",
    payload: {
      paymentMode,
      items: Array.from(qtyMap.entries()).map(([productId, qty]) => ({ productId, qty })),
      discountType: dType,
      discountValue: round2(dVal),
      clientId,
      createdAt,
    },
    meta: { tempId, sale },
    createdAt,
  });

  return { sale, offline: true };
}

export function queueOfflineCreateProduct(body) {
  const { name, unit, costPrice = 0, mrp, sellPrice, stock = 0, image = "" } = body || {};
  if (!name?.trim() || !unit?.trim()) {
    throw new Error("Product name and unit are required");
  }
  const parsedSell = Number(sellPrice);
  const parsedCost = Number(costPrice || 0);
  const parsedMrp = mrp !== undefined && mrp !== "" ? Number(mrp) : parsedSell;
  const parsedStock = Math.floor(Number(stock || 0));

  if (
    !Number.isFinite(parsedSell) ||
    !Number.isFinite(parsedCost) ||
    !Number.isFinite(parsedMrp) ||
    !Number.isFinite(parsedStock) ||
    parsedSell < 0 ||
    parsedCost < 0 ||
    parsedMrp < 0 ||
    parsedStock < 0
  ) {
    throw new Error("Prices and stock must be valid non-negative numbers");
  }

  const clientId = generateClientId();
  const tempId = `offline_prod_${clientId}`;
  const product = {
    _id: tempId,
    name: name.trim(),
    unit: unit.trim(),
    costPrice: round2(parsedCost),
    mrp: round2(parsedMrp),
    sellPrice: round2(parsedSell),
    stock: parsedStock,
    image: typeof image === "string" ? image.trim() : "",
    offline: true,
    pendingSync: true,
  };

  upsertCachedProduct(product);
  enqueueOperation({
    id: clientId,
    type: "createProduct",
    payload: {
      name: product.name,
      unit: product.unit,
      costPrice: product.costPrice,
      mrp: product.mrp,
      sellPrice: product.sellPrice,
      stock: product.stock,
      image: product.image,
    },
    meta: { tempId },
  });

  return { product, offline: true };
}

export function queueOfflineUpdateProduct(id, body) {
  const products = getCachedProducts();
  const resolved = resolveId(id);
  const existing = products.find((p) => p._id === id || p._id === resolved);
  if (!existing) {
    throw new Error("Product not found in offline cache");
  }

  const updated = { ...existing };
  if (body.name !== undefined) {
    if (!String(body.name).trim()) throw new Error("Product name cannot be empty");
    updated.name = String(body.name).trim();
  }
  if (body.unit !== undefined) {
    if (!String(body.unit).trim()) throw new Error("Unit cannot be empty");
    updated.unit = String(body.unit).trim();
  }
  if (body.costPrice !== undefined) updated.costPrice = round2(Number(body.costPrice));
  if (body.mrp !== undefined) updated.mrp = round2(Number(body.mrp));
  if (body.sellPrice !== undefined) updated.sellPrice = round2(Number(body.sellPrice));
  if (body.stock !== undefined) updated.stock = Math.max(0, Math.floor(Number(body.stock)));
  if (body.image !== undefined) updated.image = String(body.image || "").trim();
  updated.pendingSync = true;

  upsertCachedProduct(updated);
  enqueueOperation({
    type: "updateProduct",
    payload: { id: resolved, body },
  });

  return { product: updated, offline: true };
}

export function queueOfflineAdjustStock(id, delta) {
  const numDelta = Math.trunc(Number(delta || 0));
  if (!Number.isFinite(numDelta) || numDelta === 0) {
    throw new Error("Valid non-zero stock delta is required");
  }

  const products = getCachedProducts();
  const resolved = resolveId(id);
  const existing = products.find((p) => p._id === id || p._id === resolved);
  if (!existing) {
    throw new Error("Product not found in offline cache");
  }

  const nextStock = (existing.stock || 0) + numDelta;
  if (nextStock < 0) {
    throw new Error("Stock cannot go below 0");
  }

  const updated = { ...existing, stock: nextStock, pendingSync: true };
  upsertCachedProduct(updated);

  enqueueOperation({
    type: "adjustStock",
    payload: { id: resolved, delta: numDelta },
  });

  return { product: updated, offline: true };
}

export function queueOfflineDeleteProduct(id) {
  const resolved = resolveId(id);
  const queue = getPendingQueue();

  const referencedInPendingSale = queue.some(
    (op) =>
      op.type === "createSale" &&
      (op.payload?.items || []).some(
        (item) => item.productId === id || resolveId(item.productId) === resolved
      )
  );
  if (referencedInPendingSale) {
    throw new Error("Cannot delete product while offline sales for it are pending sync");
  }

  removeCachedProduct(id);

  const hasUnsyncedCreate = queue.some(
    (op) => op.type === "createProduct" && op.meta?.tempId === id
  );

  if (hasUnsyncedCreate) {
    const filtered = queue.filter((op) => {
      if (op.type === "createProduct" && op.meta?.tempId === id) return false;
      if (
        (op.type === "updateProduct" || op.type === "adjustStock") &&
        op.payload?.id === id
      ) {
        return false;
      }
      return true;
    });
    saveQueue(filtered);
  } else {
    enqueueOperation({
      type: "deleteProduct",
      payload: { id: resolved },
    });
  }

  return { ok: true, offline: true };
}

export function queueOfflineCreateExpense(body) {
  const { title, category = "General", amount, paymentMode = "cash", note = "", expenseDate } =
    body || {};
  if (!title?.trim()) {
    throw new Error("Expense title is required");
  }
  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    throw new Error("Amount must be greater than 0");
  }

  const clientId = body.clientId || generateClientId();
  const createdAt = body.createdAt || new Date().toISOString();
  const dateStr =
    typeof expenseDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(expenseDate.trim())
      ? expenseDate.trim()
      : localDateStr();

  const tempId = `offline_exp_${clientId}`;
  const expense = {
    _id: tempId,
    clientId,
    title: title.trim(),
    category: String(category || "General").trim() || "General",
    amount: round2(parsedAmount),
    paymentMode: paymentMode === "online" ? "online" : "cash",
    note: String(note || "").trim(),
    expenseDate: dateStr,
    createdAt,
    offline: true,
    pendingSync: true,
  };

  upsertCachedExpense(expense);
  enqueueOperation({
    id: clientId,
    type: "createExpense",
    payload: {
      title: expense.title,
      category: expense.category,
      amount: expense.amount,
      paymentMode: expense.paymentMode,
      note: expense.note,
      expenseDate: expense.expenseDate,
      clientId,
      createdAt,
    },
    meta: { tempId, expense },
    createdAt,
  });

  return { expense, offline: true };
}

export function queueOfflineDeleteExpense(id) {
  const resolved = resolveId(id);
  removeCachedExpense(id);

  const queue = getPendingQueue();
  const hasUnsyncedCreate = queue.some(
    (op) => op.type === "createExpense" && op.meta?.tempId === id
  );

  if (hasUnsyncedCreate) {
    saveQueue(queue.filter((op) => !(op.type === "createExpense" && op.meta?.tempId === id)));
  } else {
    enqueueOperation({
      type: "deleteExpense",
      payload: { id: resolved },
    });
  }

  return { ok: true, offline: true };
}

export function queueOfflineDeleteSale(id) {
  const resolved = resolveId(id);
  const queue = getPendingQueue();
  const pendingCreate = queue.find(
    (op) => op.type === "createSale" && op.meta?.tempId === id
  );

  if (pendingCreate) {
    const items = pendingCreate.meta?.sale?.items || pendingCreate.payload?.items || [];
    const products = getCachedProducts();
    const byId = new Map(products.map((p) => [p._id, { ...p }]));
    for (const item of items) {
      const pid = resolveId(item.productId);
      const prod = byId.get(pid) || byId.get(item.productId);
      if (prod) {
        prod.stock = (prod.stock || 0) + Number(item.qty || 0);
        byId.set(prod._id, prod);
      }
    }
    setCachedProducts(Array.from(byId.values()));
    saveQueue(queue.filter((op) => op !== pendingCreate));
    return { ok: true, offline: true };
  }

  recordOnlineDeleteSale(id);

  enqueueOperation({
    type: "deleteSale",
    payload: { id: resolved },
  });

  return { ok: true, offline: true };
}

// --- FIFO Queue Replay ---

function isDuplicateOrAlreadyDone(op, err) {
  const status = err?.status;
  const msg = String(err?.message || "").toLowerCase();

  if (status === 409 || msg.includes("duplicate")) {
    return true;
  }
  if (
    (op.type === "deleteProduct" ||
      op.type === "deleteExpense" ||
      op.type === "deleteSale" ||
      op.type === "updateProduct" ||
      op.type === "adjustStock") &&
    status === 404
  ) {
    return true;
  }
  return false;
}

export async function replaySyncQueue({ executeOp, isNetworkError, isOnline }) {
  if (typeof isOnline === "function" && !isOnline()) {
    return {
      synced: 0,
      skipped: 0,
      failed: 0,
      remaining: getPendingCount(),
      offline: true,
    };
  }

  let synced = 0;
  let skipped = 0;
  let failed = 0;
  let lastError = null;

  const initialQueue = getPendingQueue();
  for (const opSnapshot of initialQueue) {
    const currentQueue = getPendingQueue();
    const idx = currentQueue.findIndex((q) => q.id === opSnapshot.id);
    if (idx === -1) continue;

    const op = currentQueue[idx];
    const resolvedPayload = resolveOpPayload(op);

    try {
      const res = await executeOp(op.type, resolvedPayload);

      if (op.type === "createProduct" && op.meta?.tempId && res?.product?._id) {
        setMappedId(op.meta.tempId, res.product._id);
      } else if (op.type === "createExpense" && op.meta?.tempId && res?.expense?._id) {
        setMappedId(op.meta.tempId, res.expense._id);
      } else if (op.type === "createSale" && op.meta?.tempId && res?.sale?._id) {
        setMappedId(op.meta.tempId, res.sale._id);
      }

      const afterQueue = getPendingQueue().filter((q) => q.id !== op.id);
      saveQueue(afterQueue);
      synced += 1;
    } catch (err) {
      if (isDuplicateOrAlreadyDone(op, err)) {
        const afterQueue = getPendingQueue().filter((q) => q.id !== op.id);
        saveQueue(afterQueue);
        skipped += 1;
        continue;
      }

      if (typeof isNetworkError === "function" && isNetworkError(err)) {
        const updatedQueue = getPendingQueue().map((q) =>
          q.id === op.id
            ? { ...q, attempts: (q.attempts || 0) + 1, lastError: err?.message || "Network error" }
            : q
        );
        saveQueue(updatedQueue);
        return {
          synced,
          skipped,
          failed: failed + 1,
          remaining: getPendingCount(),
          offline: true,
          error: err?.message || "Network error",
        };
      }

      // Non-network 4xx error: move to failedOps so it never jams the FIFO queue forever
      const afterQueue = getPendingQueue().filter((q) => q.id !== op.id);
      saveQueue(afterQueue);

      const failedList = getFailedOps();
      failedList.push({
        ...op,
        attempts: (op.attempts || 0) + 1,
        lastError: err?.message || "Sync failed",
        failedAt: new Date().toISOString(),
      });
      saveFailedOps(failedList);

      failed += 1;
      lastError = err?.message || "Sync failed";
    }
  }

  if (synced > 0 || skipped > 0) {
    writeJson(KEYS.LAST_SYNC, new Date().toISOString());
    emitChange();
  }

  return {
    synced,
    skipped,
    failed,
    remaining: getPendingCount(),
    failedCount: getFailedOps().length,
    offline: false,
    error: lastError,
  };
}

function resolveOpPayload(op) {
  const p = op.payload || {};
  if (op.type === "createSale") {
    return {
      ...p,
      items: (p.items || []).map((item) => ({
        ...item,
        productId: resolveId(item.productId),
      })),
    };
  }
  if (
    op.type === "updateProduct" ||
    op.type === "adjustStock" ||
    op.type === "deleteProduct" ||
    op.type === "deleteExpense" ||
    op.type === "deleteSale"
  ) {
    return { ...p, id: resolveId(p.id) };
  }
  return p;
}
