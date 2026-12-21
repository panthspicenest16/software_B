import { useEffect, useState } from "react";
import { api } from "./api/client";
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

  function showToast(message, isError = false) {
    setToast({ message, isError });
    setTimeout(() => setToast(null), 3200);
  }

  async function refreshProducts() {
    try {
      const data = await api.getProducts();
      const nextProducts = data.products || [];
      setProducts(nextProducts);
      // Keep cart quantities in sync with current stock
      const stockById = new Map(nextProducts.map((p) => [p._id, p.stock]));
      setCart((prev) => {
        const next = {};
        for (const [id, qty] of Object.entries(prev)) {
          const avail = stockById.get(id) ?? 0;
          if (avail > 0 && qty > 0) {
            next[id] = Math.min(qty, avail);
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

  useEffect(() => {
    refreshProducts();
    refreshExpenses();
    refreshTodaySummary();
  }, []);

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
      const { sale } = await api.createSale(payload);
      setCart({});
      await Promise.all([refreshProducts(), refreshTodaySummary()]);
      setReceiptSale(sale);
      showToast(`Bill #${sale.billNo} saved (${sale.paymentMode.toUpperCase()} ₹${sale.total.toFixed(2)})`);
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
      await api.createProduct(body);
      await refreshProducts();
      showToast("Product added");
    } catch (err) {
      showToast(err.message, true);
      throw err;
    }
  }

  async function handleUpdateProduct(id, body) {
    try {
      await api.updateProduct(id, body);
      await refreshProducts();
      showToast("Product updated");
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
      await api.deleteProduct(id);
      setCart((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      await refreshProducts();
      showToast("Product deleted");
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handleLoadReport(start, end) {
    setReportLoading(true);
    try {
      const data = await api.getReport(start, end);
      setReport(data);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setReportLoading(false);
    }
  }

  async function handleDeleteSale(id, billNo) {
    if (!window.confirm(`Delete Bill #${billNo}? Stock will be restored.`)) return;
    try {
      await api.deleteSale(id);
      await Promise.all([
        refreshProducts(),
        refreshTodaySummary(),
        handleLoadReport(report?.startDate, report?.endDate),
      ]);
      showToast(`Bill #${billNo} deleted & stock restored`);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handleCreateExpense(body) {
    try {
      await api.createExpense(body);
      await Promise.all([
        refreshExpenses(),
        report ? handleLoadReport(report.startDate, report.endDate) : Promise.resolve(),
      ]);
      showToast("Expense saved");
    } catch (err) {
      showToast(err.message, true);
      throw err;
    }
  }

  async function handleDeleteExpense(id, title) {
    if (!window.confirm(`Delete expense "${title}"?`)) return;
    try {
      await api.deleteExpense(id);
      await Promise.all([
        refreshExpenses(),
        report ? handleLoadReport(report.startDate, report.endDate) : Promise.resolve(),
      ]);
      showToast("Expense deleted");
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
      />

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
