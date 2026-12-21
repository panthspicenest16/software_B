import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  discardFailedOp,
  getFailedOps,
  getSyncStatus,
  resolveId,
  retryFailedOps,
  subscribeOfflineState,
  syncPendingQueue,
} from "./api/client";

function istDateStr(d = new Date()) {
  const ist = new Date(d.getTime() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}
import Navbar from "./components/Navbar";
import ReceiptModal from "./components/ReceiptModal";
import BillingPage from "./pages/BillingPage";
import ProductsPage from "./pages/ProductsPage";
import ExpensesPage from "./pages/ExpensesPage";
import ReportsPage from "./pages/ReportsPage";

export default function App() {
  const [activeTab, setActiveTab] = useState("billing");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [products, setProducts] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [cart, setCart] = useState({});
  const [todaySales, setTodaySales] = useState(0);
  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [submittingSale, setSubmittingSale] = useState(false);
  const [receiptSale, setReceiptSale] = useState(null);
  const [toast, setToast] = useState(null);
  const [syncStatus, setSyncStatus] = useState(() => getSyncStatus());
  const toastTimerRef = useRef(null);
  const prevOnlineRef = useRef(syncStatus.isOnline);
  const reportRef = useRef(null);

  useEffect(() => {
    reportRef.current = report;
  }, [report]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  function showToast(message, isError = false) {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ message, isError });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }

  async function refreshProducts() {
    try {
      const data = await api.getProducts();
      const nextProducts = data.products || [];
      setProducts(nextProducts);
      // Keep cart quantities in sync with current stock and resolve offline temp IDs
      const stockById = new Map(nextProducts.map((p) => [p._id, p.stock]));
      setCart((prev) => {
        const next = {};
        for (const [id, qty] of Object.entries(prev)) {
          const resolvedId = resolveId(id);
          const avail = stockById.get(resolvedId) ?? 0;
          if (avail > 0 && qty > 0) {
            next[resolvedId] = Math.min((next[resolvedId] || 0) + qty, avail);
          }
        }
        return next;
      });
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function refreshTodaySummary() {
    try {
      const data = await api.getReport();
      setTodaySales(data.summary?.netSales || 0);
    } catch {
      // ignore initial pill error
    }
  }

  async function refreshExpenses() {
    try {
      const data = await api.getExpenses();
      setExpenses(data.expenses || []);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  const handleLoadReport = useCallback(async (start, end) => {
    setReportLoading(true);
    try {
      const data = await api.getReport(start, end);
      setReport(data);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setReportLoading(false);
    }
  }, []);

  const handleSyncNow = useCallback(async ({ silent = false } = {}) => {
    const statusBefore = getSyncStatus();
    const result =
      !silent && statusBefore.failedCount > 0 && statusBefore.pendingCount === 0
        ? await retryFailedOps()
        : await syncPendingQueue();
    if (result.offline) {
      if (!silent) showToast("Still offline — changes saved locally", true);
      return result;
    }

    const currentReport = reportRef.current;
    await Promise.all([
      refreshProducts(),
      refreshExpenses(),
      refreshTodaySummary(),
      currentReport
        ? handleLoadReport(currentReport.startDate, currentReport.endDate)
        : Promise.resolve(),
    ]);

    if (result.error) {
      showToast(result.error, true);
    } else if (result.synced > 0 || result.skipped > 0) {
      const parts = [];
      if (result.synced > 0) parts.push(`Synced ${result.synced}`);
      if (result.skipped > 0) parts.push(`skipped ${result.skipped}`);
      if (result.remaining > 0) parts.push(`${result.remaining} remaining`);
      showToast(parts.join(" · "));
    } else if (!silent) {
      showToast("All changes are already synced");
    }
    return result;
  }, [handleLoadReport]);

  useEffect(() => {
    refreshProducts();
    refreshExpenses();
    refreshTodaySummary();

    const initial = getSyncStatus();
    if (initial.isOnline) {
      if (initial.pendingCount > 0) {
        handleSyncNow({ silent: true });
      }
      // Warm 30-day report cache silently so Reports presets work offline
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 29 * 86400000);
      api.getReport(istDateStr(thirtyDaysAgo), istDateStr(now)).catch(() => {});
    }

    let reconnectTimer = null;
    const triggerDelayedSync = () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        const status = getSyncStatus();
        if (status.isOnline && status.pendingCount > 0 && !status.syncing) {
          handleSyncNow({ silent: true });
        }
      }, 700);
    };

    const unsubscribe = subscribeOfflineState((nextStatus) => {
      setSyncStatus(nextStatus);
      const cameOnline = !prevOnlineRef.current && nextStatus.isOnline;
      prevOnlineRef.current = nextStatus.isOnline;
      if (cameOnline && nextStatus.pendingCount > 0 && !nextStatus.syncing) {
        triggerDelayedSync();
      }
    });

    const onWindowOnline = () => triggerDelayedSync();
    const onWindowFocus = () => {
      const status = getSyncStatus();
      if (status.isOnline && status.pendingCount > 0 && !status.syncing) {
        handleSyncNow({ silent: true });
      }
    };

    window.addEventListener("online", onWindowOnline);
    window.addEventListener("focus", onWindowFocus);

    const retryInterval = setInterval(() => {
      const status = getSyncStatus();
      if (status.isOnline && status.pendingCount > 0 && !status.syncing) {
        handleSyncNow({ silent: true });
      }
    }, 10000);

    return () => {
      unsubscribe();
      window.removeEventListener("online", onWindowOnline);
      window.removeEventListener("focus", onWindowFocus);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(retryInterval);
    };
  }, [handleSyncNow]);

  function handleTabChange(tab) {
    setActiveTab(tab);
    setSearchOpen(false);
    setSearchQuery("");
  }

  function handleToggleSearch() {
    setSearchOpen((prev) => {
      if (prev) setSearchQuery("");
      return !prev;
    });
  }

  function handleAddToCart(product) {
    setCart((prev) => {
      const current = prev[product._id] || 0;
      if (current >= product.stock) return prev;
      return { ...prev, [product._id]: current + 1 };
    });
  }

  function handleRemoveFromCart(product) {
    setCart((prev) => {
      const current = prev[product._id] || 0;
      if (current <= 1) {
        const copy = { ...prev };
        delete copy[product._id];
        return copy;
      }
      return { ...prev, [product._id]: current - 1 };
    });
  }

  async function handleCheckout(payload) {
    setSubmittingSale(true);
    try {
      const res = await api.createSale(payload);
      const { sale } = res;
      setCart({});
      await Promise.all([
        refreshProducts(),
        refreshTodaySummary(),
        report ? handleLoadReport(report.startDate, report.endDate) : Promise.resolve(),
      ]);
      setReceiptSale(sale);
      const prefix = res.offline ? "Saved offline · " : "";
      showToast(`${prefix}Bill #${sale.billNo} (${sale.paymentMode.toUpperCase()} ₹${sale.total.toFixed(2)})`);
      return true;
    } catch (err) {
      showToast(err.message, true);
      return false;
    } finally {
      setSubmittingSale(false);
    }
  }

  async function handleCreateProduct(body) {
    try {
      const res = await api.createProduct(body);
      await refreshProducts();
      showToast(res?.offline ? "Product saved offline (pending sync)" : "Product added");
    } catch (err) {
      showToast(err.message, true);
      throw err;
    }
  }

  async function handleUpdateProduct(id, body) {
    try {
      const res = await api.updateProduct(id, body);
      await refreshProducts();
      showToast(res?.offline ? "Product update saved offline" : "Product updated");
    } catch (err) {
      showToast(err.message, true);
      throw err;
    }
  }

  async function handleAdjustStock(id, delta) {
    try {
      await api.adjustStock(id, delta);
      await refreshProducts();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handleDeleteProduct(id, name) {
    if (!window.confirm(`Delete "${name}"?`)) return;
    try {
      const res = await api.deleteProduct(id);
      setCart((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      await refreshProducts();
      showToast(res?.offline ? "Product delete queued offline" : "Product deleted");
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handleDeleteSale(id, billNo) {
    if (!window.confirm(`Delete Bill #${billNo}? Stock will be restored.`)) return;
    try {
      const res = await api.deleteSale(id);
      await Promise.all([
        refreshProducts(),
        refreshTodaySummary(),
        handleLoadReport(report?.startDate, report?.endDate),
      ]);
      showToast(
        res?.offline
          ? `Bill #${billNo} deleted offline & stock restored`
          : `Bill #${billNo} deleted & stock restored`
      );
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handleCreateExpense(body) {
    try {
      const res = await api.createExpense(body);
      await Promise.all([
        refreshExpenses(),
        report ? handleLoadReport(report.startDate, report.endDate) : Promise.resolve(),
      ]);
      showToast(res?.offline ? "Expense saved offline (pending sync)" : "Expense saved");
    } catch (err) {
      showToast(err.message, true);
      throw err;
    }
  }

  async function handleDeleteExpense(id, title) {
    if (!window.confirm(`Delete expense "${title}"?`)) return;
    try {
      const res = await api.deleteExpense(id);
      await Promise.all([
        refreshExpenses(),
        report ? handleLoadReport(report.startDate, report.endDate) : Promise.resolve(),
      ]);
      showToast(res?.offline ? "Expense delete queued offline" : "Expense deleted");
    } catch (err) {
      showToast(err.message, true);
    }
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-zinc-50 text-zinc-900">
      <Navbar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        todaySales={todaySales}
        searchOpen={searchOpen}
        onToggleSearch={handleToggleSearch}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        syncStatus={syncStatus}
        onSyncNow={() => handleSyncNow({ silent: false })}
      />

      {syncStatus.failedCount > 0 && (() => {
        const failedOps = getFailedOps();
        const firstErr = failedOps[0]?.lastError || "Sync error";
        return (
          <div className="no-print shrink-0 border-b border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 sm:px-5">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
              <span className="font-medium">
                <strong>{syncStatus.failedCount}</strong> offline change(s) failed to sync: {firstErr}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!syncStatus.isOnline || syncStatus.syncing}
                  onClick={() => handleSyncNow({ silent: false })}
                  className="cursor-pointer rounded-md bg-red-700 px-2.5 py-1 font-semibold text-white hover:bg-red-800 disabled:opacity-45"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => {
                    for (const op of failedOps) discardFailedOp(op.id);
                    setSyncStatus(getSyncStatus());
                    showToast("Discarded failed sync item(s)");
                  }}
                  className="cursor-pointer rounded-md border border-red-300 bg-white px-2.5 py-1 font-semibold text-red-700 hover:bg-red-100"
                >
                  Discard
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <main className="no-print flex-1 min-h-0 overflow-hidden">
        {activeTab === "billing" && (
          <BillingPage
            products={products}
            searchQuery={searchQuery}
            cart={cart}
            onAddToCart={handleAddToCart}
            onRemoveFromCart={handleRemoveFromCart}
            onClearCart={() => setCart({})}
            onCheckout={handleCheckout}
            submitting={submittingSale}
            onGoToProducts={() => handleTabChange("products")}
          />
        )}

        {activeTab === "products" && (
          <ProductsPage
            products={products}
            searchQuery={searchQuery}
            onCreateProduct={handleCreateProduct}
            onUpdateProduct={handleUpdateProduct}
            onAdjustStock={handleAdjustStock}
            onDeleteProduct={handleDeleteProduct}
          />
        )}

        {activeTab === "expenses" && (
          <ExpensesPage
            expenses={expenses}
            onCreateExpense={handleCreateExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        )}

        {activeTab === "reports" && (
          <ReportsPage
            report={report}
            loading={reportLoading}
            onLoadReport={handleLoadReport}
            onViewReceipt={setReceiptSale}
            onDeleteSale={handleDeleteSale}
          />
        )}
      </main>

      <ReceiptModal sale={receiptSale} onClose={() => setReceiptSale(null)} />

      {toast && (
        <div
          className={`animate-toast-up no-print fixed right-4 bottom-28 z-50 rounded-lg px-4 py-2.5 text-xs font-semibold text-white shadow-lg lg:bottom-5 ${
            toast.isError ? "bg-red-600" : "bg-zinc-900"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
