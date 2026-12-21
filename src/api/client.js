import {
  generateClientId,
  getCachedExpenses,
  getCachedProducts,
  getCachedReport,
  getLastSyncAt,
  getPendingCount,
  getPendingQueue,
  localDateStr,
  queueOfflineAdjustStock,
  queueOfflineCreateExpense,
  queueOfflineCreateProduct,
  queueOfflineDeleteExpense,
  queueOfflineDeleteProduct,
  queueOfflineDeleteSale,
  queueOfflineSale,
  queueOfflineUpdateProduct,
  removeCachedExpense,
  removeCachedProduct,
  replaySyncQueue,
  resolveId,
  setCachedExpenses,
  setCachedProducts,
  setCachedReport,
  upsertCachedExpense,
  upsertCachedProduct,
} from "../utils/offlineStore";

const BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const REQUEST_TIMEOUT_MS = 25000;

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

      // Refresh local caches once queue is completely drained
      if (result.remaining === 0 && isOnline()) {
        await Promise.allSettled([
          rawRequest("/api/products").then((d) => setCachedProducts(d.products || [])),
          rawRequest("/api/expenses").then((d) => setCachedExpenses(d.expenses || [])),
          rawRequest("/api/sales/report").then((d) => setCachedReport(d)),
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

export function getSyncStatus() {
  return {
    isOnline: isOnline(),
    pendingCount: getPendingCount(),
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

export { getPendingCount, getPendingQueue };

export const api = {
  async getProducts() {
    if (!isOnline() || getPendingCount() > 0) {
      return { products: getCachedProducts(), offline: !isOnline() };
    }
    try {
      const data = await rawRequest("/api/products");
      setCachedProducts(data.products || []);
      return data;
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
      return data;
    } catch (err) {
      if (isNetworkError(err)) {
        return queueOfflineSale(enriched);
      }
      throw err;
    }
  },

  async getReport(start, end) {
    if (!isOnline() || getPendingCount() > 0) {
      return getCachedReport(start, end);
    }
    const params = new URLSearchParams();
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    const qs = params.toString();
    try {
      const data = await rawRequest(`/api/sales/report${qs ? `?${qs}` : ""}`);
      setCachedReport(data);
      return data;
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
      return await rawRequest(`/api/sales/${resolved}`, { method: "DELETE" });
    } catch (err) {
      if (isNetworkError(err)) {
        return queueOfflineDeleteSale(id);
      }
      throw err;
    }
  },

  async getExpenses(start, end) {
    if (!isOnline() || getPendingCount() > 0) {
      return { expenses: filterCachedExpenses(start, end), offline: !isOnline() };
    }
    const params = new URLSearchParams();
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    const qs = params.toString();
    try {
      const data = await rawRequest(`/api/expenses${qs ? `?${qs}` : ""}`);
      if (!start && !end) {
        setCachedExpenses(data.expenses || []);
      }
      return data;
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
