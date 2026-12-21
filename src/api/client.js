import {
  discardFailedOp as storeDiscardFailedOp,
  generateClientId,
  getCachedExpenses,
  getCachedProducts,
  getCachedReport,
  getCachedStockHistory,
  getFailedOps,
  getLastSyncAt,
  getPendingCount,
  getPendingQueue,
  localDateStr,
  overlayPendingOnExpenses,
  overlayPendingOnProducts,
  overlayPendingOnReport,
  queueOfflineAdjustStock,
  queueOfflineCreateExpense,
  queueOfflineCreateProduct,
  queueOfflineDeleteExpense,
  queueOfflineDeleteProduct,
  queueOfflineDeleteSale,
  queueOfflineSale,
  queueOfflineUpdateProduct,
  recordOnlineDeleteSale,
  recordOnlineSale,
  removeCachedExpense,
  removeCachedProduct,
  replaySyncQueue,
  requeueFailedOps,
  resolveId,
  setCachedExpenses,
  setCachedProducts,
  setCachedReport,
  setCachedStockHistory,
  upsertCachedExpense,
  upsertCachedProduct,
} from "../utils/offlineStore";

const PROD_FALLBACK_URL = "https://software-f.onrender.com";
const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? PROD_FALLBACK_URL : "")
).replace(/\/$/, "");
const REQUEST_TIMEOUT_MS = 10000;

let syncInFlight = null;
let lastSyncError = null;

export function isOnline() {
  return typeof navigator !== "undefined" ? navigator.onLine !== false : true;
}

export function isNetworkError(err) {
  if (!err) return false;
  if (err.isNetworkError) return true;
  if (err.name === "AbortError" || err.name === "TypeError") return true;
  const msg = String(err.message || "").toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("load failed") ||
    msg.includes("network request failed")
  );
}

async function rawRequest(path, options = {}) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;

  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers: { "Content-Type": "application/json", ...options.headers },
      signal: controller ? controller.signal : undefined,
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.isNetworkError = res.status === 502 || res.status === 503 || res.status === 504;
      throw err;
    }
    return data;
  } catch (err) {
    if (err.name === "AbortError" || err.name === "TypeError") {
      err.isNetworkError = true;
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function filterCachedExpenses(start, end) {
  const all = getCachedExpenses();
  if (!start && !end) return all;
  let s = (start || end).trim();
  let e = (end || start).trim();
  if (s > e) [s, e] = [e, s];
  return all.filter((exp) => exp.expenseDate >= s && exp.expenseDate <= e);
}

async function executeQueuedOp(type, payload) {
  switch (type) {
    case "createSale":
      return rawRequest("/api/sales", { method: "POST", body: JSON.stringify(payload) });
    case "createProduct":
      return rawRequest("/api/products", { method: "POST", body: JSON.stringify(payload) });
    case "updateProduct":
      return rawRequest(`/api/products/${payload.id}`, {
        method: "PUT",
        body: JSON.stringify(payload.body),
      });
    case "adjustStock":
      return rawRequest(`/api/products/${payload.id}/stock`, {
        method: "PATCH",
        body: JSON.stringify({ delta: payload.delta }),
      });
    case "deleteProduct":
      return rawRequest(`/api/products/${payload.id}`, { method: "DELETE" });
    case "createExpense":
      return rawRequest("/api/expenses", { method: "POST", body: JSON.stringify(payload) });
    case "deleteExpense":
      return rawRequest(`/api/expenses/${payload.id}`, { method: "DELETE" });
    case "deleteSale":
      return rawRequest(`/api/sales/${payload.id}`, { method: "DELETE" });
    default:
      throw new Error(`Unknown queued operation type: ${type}`);
  }
}

function getRolling30DayRange() {
  const now = new Date();
  const end = localDateStr(now);
  const startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const start = localDateStr(startDate);
  return { start, end };
}

export async function syncPendingQueue() {
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    emitSyncStatus();
    try {
      const result = await replaySyncQueue({
        executeOp: executeQueuedOp,
        isNetworkError,
        isOnline,
      });
      lastSyncError = result.error || null;

      if (result.remaining === 0 && isOnline()) {
        const { start, end } = getRolling30DayRange();
        await Promise.allSettled([
          rawRequest("/api/products").then((d) => setCachedProducts(d.products || [])),
          rawRequest("/api/expenses").then((d) => setCachedExpenses(d.expenses || [])),
          rawRequest(`/api/sales/report?start=${start}&end=${end}`).then((d) =>
            setCachedReport(d)
          ),
        ]);
      }

      return result;
    } finally {
      syncInFlight = null;
      emitSyncStatus();
    }
  })();

  return syncInFlight;
}

export async function retryFailedOps() {
  const count = requeueFailedOps();
  emitSyncStatus();
  if (count === 0) {
    return {
      synced: 0,
      skipped: 0,
      failed: 0,
      remaining: getPendingCount(),
      failedCount: 0,
    };
  }
  return syncPendingQueue();
}

export function discardFailedOp(id) {
  const removed = storeDiscardFailedOp(id);
  emitSyncStatus();
  return removed;
}

export function getSyncStatus() {
  return {
    isOnline: isOnline(),
    pendingCount: getPendingCount(),
    failedCount: getFailedOps().length,
    syncing: Boolean(syncInFlight),
    lastSyncAt: getLastSyncAt(),
    lastError: lastSyncError,
  };
}

function emitSyncStatus() {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new CustomEvent("pos:sync-status", { detail: getSyncStatus() }));
  }
}

export function subscribeOfflineState(listener) {
  if (typeof window === "undefined" || typeof listener !== "function") {
    return () => {};
  }
  const notify = () => listener(getSyncStatus());
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  window.addEventListener("pos:offline-change", notify);
  window.addEventListener("pos:sync-status", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
    window.removeEventListener("pos:offline-change", notify);
    window.removeEventListener("pos:sync-status", notify);
  };
}

export { getFailedOps, getPendingCount, getPendingQueue, resolveId };

export const api = {
  async getProducts() {
    if (!isOnline()) {
      return { products: getCachedProducts(), offline: true };
    }
    try {
      const data = await rawRequest("/api/products");
      const serverProducts = data.products || [];
      if (getPendingCount() === 0) {
        setCachedProducts(serverProducts);
        return data;
      }
      const merged = overlayPendingOnProducts(serverProducts);
      setCachedProducts(merged);
      return { ...data, products: merged };
    } catch (err) {
      if (isNetworkError(err)) {
        return { products: getCachedProducts(), offline: true };
      }
      throw err;
    }
  },

  async createProduct(body) {
    if (!isOnline()) {
      return queueOfflineCreateProduct(body);
    }
    try {
      const data = await rawRequest("/api/products", {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (data?.product) upsertCachedProduct(data.product);
      return data;
    } catch (err) {
      if (isNetworkError(err)) {
        return queueOfflineCreateProduct(body);
      }
      throw err;
    }
  },

  async updateProduct(id, body) {
    const resolved = resolveId(id);
    if (!isOnline() || String(resolved).startsWith("offline_prod_")) {
      return queueOfflineUpdateProduct(id, body);
    }
    try {
      const data = await rawRequest(`/api/products/${resolved}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      if (data?.product) upsertCachedProduct(data.product);
      return data;
    } catch (err) {
      if (isNetworkError(err)) {
        return queueOfflineUpdateProduct(id, body);
      }
      throw err;
    }
  },

  async adjustStock(id, delta) {
    const resolved = resolveId(id);
    if (!isOnline() || String(resolved).startsWith("offline_prod_")) {
      return queueOfflineAdjustStock(id, delta);
    }
    try {
      const data = await rawRequest(`/api/products/${resolved}/stock`, {
        method: "PATCH",
        body: JSON.stringify({ delta }),
      });
      if (data?.product) upsertCachedProduct(data.product);
      return data;
    } catch (err) {
      if (isNetworkError(err)) {
        return queueOfflineAdjustStock(id, delta);
      }
      throw err;
    }
  },

  async deleteProduct(id) {
    const resolved = resolveId(id);
    if (!isOnline() || String(resolved).startsWith("offline_prod_")) {
      return queueOfflineDeleteProduct(id);
    }
    try {
      const data = await rawRequest(`/api/products/${resolved}`, { method: "DELETE" });
      removeCachedProduct(resolved);
      return data;
    } catch (err) {
      if (isNetworkError(err)) {
        return queueOfflineDeleteProduct(id);
      }
      throw err;
    }
  },

  async getStockHistory(id) {
    const resolved = resolveId(id);
    if (!resolved || String(resolved).startsWith("offline_prod_")) {
      return { history: [] };
    }
    if (!isOnline()) {
      return { history: getCachedStockHistory(resolved), offline: true };
    }
    try {
      const data = await rawRequest(`/api/products/${resolved}/stock-history`);
      setCachedStockHistory(resolved, data.history || []);
      return data;
    } catch (err) {
      if (isNetworkError(err)) {
        return { history: getCachedStockHistory(resolved), offline: true };
      }
      throw err;
    }
  },

  async createSale(body) {
    const enriched = {
      ...body,
      clientId: body?.clientId || generateClientId(),
      createdAt: body?.createdAt || new Date().toISOString(),
    };
    const hasOfflineProduct = (enriched.items || []).some((i) =>
      String(resolveId(i.productId)).startsWith("offline_prod_")
    );

    if (!isOnline() || hasOfflineProduct) {
      return queueOfflineSale(enriched);
    }
    try {
      const resolvedItems = (enriched.items || []).map((i) => ({
        ...i,
        productId: resolveId(i.productId),
      }));
      const data = await rawRequest("/api/sales", {
        method: "POST",
        body: JSON.stringify({ ...enriched, items: resolvedItems }),
      });
      if (data?.sale) {
        recordOnlineSale(data.sale, resolvedItems);
      }
      return data;
    } catch (err) {
      if (isNetworkError(err)) {
        return queueOfflineSale(enriched);
      }
      throw err;
    }
  },

  async getReport(start, end) {
    if (!isOnline()) {
      return getCachedReport(start, end);
    }
    const params = new URLSearchParams();
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    const qs = params.toString();
    try {
      const data = await rawRequest(`/api/sales/report${qs ? `?${qs}` : ""}`);
      setCachedReport(data);
      if (getPendingCount() === 0) {
        return data;
      }
      return overlayPendingOnReport(data);
    } catch (err) {
      if (isNetworkError(err)) {
        return getCachedReport(start, end);
      }
      throw err;
    }
  },

  async deleteSale(id) {
    const resolved = resolveId(id);
    if (!isOnline() || String(resolved).startsWith("offline_sale_")) {
      return queueOfflineDeleteSale(id);
    }
    try {
      const data = await rawRequest(`/api/sales/${resolved}`, { method: "DELETE" });
      recordOnlineDeleteSale(resolved);
      return data;
    } catch (err) {
      if (isNetworkError(err)) {
        return queueOfflineDeleteSale(id);
      }
      throw err;
    }
  },

  async getExpenses(start, end) {
    if (!isOnline()) {
      return { expenses: filterCachedExpenses(start, end), offline: true };
    }
    const params = new URLSearchParams();
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    const qs = params.toString();
    try {
      const data = await rawRequest(`/api/expenses${qs ? `?${qs}` : ""}`);
      const serverExpenses = data.expenses || [];
      if (!start && !end && getPendingCount() === 0) {
        setCachedExpenses(serverExpenses);
        return data;
      }
      const merged = overlayPendingOnExpenses(serverExpenses, start, end);
      if (!start && !end) {
        setCachedExpenses(merged);
      }
      return { ...data, expenses: merged };
    } catch (err) {
      if (isNetworkError(err)) {
        return { expenses: filterCachedExpenses(start, end), offline: true };
      }
      throw err;
    }
  },

  async createExpense(body) {
    const enriched = {
      ...body,
      clientId: body?.clientId || generateClientId(),
      expenseDate: body?.expenseDate || localDateStr(),
      createdAt: body?.createdAt || new Date().toISOString(),
    };
    if (!isOnline()) {
      return queueOfflineCreateExpense(enriched);
    }
    try {
      const data = await rawRequest("/api/expenses", {
        method: "POST",
        body: JSON.stringify(enriched),
      });
      if (data?.expense) upsertCachedExpense(data.expense);
      return data;
    } catch (err) {
      if (isNetworkError(err)) {
        return queueOfflineCreateExpense(enriched);
      }
      throw err;
    }
  },

  async deleteExpense(id) {
    const resolved = resolveId(id);
    if (!isOnline() || String(resolved).startsWith("offline_exp_")) {
      return queueOfflineDeleteExpense(id);
    }
    try {
      const data = await rawRequest(`/api/expenses/${resolved}`, { method: "DELETE" });
      removeCachedExpense(resolved);
      return data;
    } catch (err) {
      if (isNetworkError(err)) {
        return queueOfflineDeleteExpense(id);
      }
      throw err;
    }
  },
};
