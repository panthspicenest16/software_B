import { useEffect, useMemo, useState } from "react";
import ProductCard from "../components/ProductCard";
import BillPanel from "../components/BillPanel";

const round2 = (n) => {
  if (!Number.isFinite(n) || n === 0) return 0;
  const sign = n < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(n) * 100 + 1e-9)) / 100;
};

export default function BillingPage({
  products,
  searchQuery,
  cart,
  onAddToCart,
  onRemoveFromCart,
  onClearCart,
  onCheckout,
  submitting,
  onGoToProducts,
}) {
  const [filterMode, setFilterMode] = useState("all");
  const [discountType, setDiscountType] = useState("flat");
  const [discountValue, setDiscountValue] = useState("");

  const inCartCount = useMemo(
    () => Object.values(cart).filter((q) => q > 0).length,
    [cart]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (filterMode === "in_cart" && !(cart[p._id] > 0)) return false;
      if (filterMode === "in_stock" && p.stock <= 0) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.unit.toLowerCase().includes(q);
    });
  }, [products, searchQuery, filterMode, cart]);

  const cartItems = useMemo(() => {
    const byId = new Map(products.map((p) => [p._id, p]));
    return Object.entries(cart)
      .map(([id, qty]) => ({ product: byId.get(id), qty }))
      .filter((entry) => entry.product && entry.qty > 0);
  }, [products, cart]);

  const subtotal = useMemo(
    () =>
      round2(
        cartItems.reduce((sum, item) => sum + round2(item.product.sellPrice * item.qty), 0)
      ),
    [cartItems]
  );

  const parsedDiscount = Number.isFinite(Number(discountValue))
    ? Math.max(0, Number(discountValue))
    : 0;
  const clampedDiscountValue =
    discountType === "percent" ? Math.min(parsedDiscount, 100) : Math.min(parsedDiscount, subtotal);
  const discountAmount =
    discountType === "percent"
      ? round2(subtotal * (clampedDiscountValue / 100))
      : round2(clampedDiscountValue);
  const total = round2(Math.max(0, subtotal - discountAmount));

  useEffect(() => {
    if (discountValue === "") return;
    const num = Number(discountValue);
    if (!Number.isFinite(num) || num < 0) {
      setDiscountValue("0");
      return;
    }
    const maxVal = discountType === "percent" ? 100 : subtotal;
    if (num > maxVal) {
      setDiscountValue(String(maxVal));
    }
  }, [subtotal, discountType, discountValue]);

  function handleDiscountTypeChange(nextType) {
    setDiscountType(nextType);
    setDiscountValue("");
  }

  function handleDiscountValueChange(rawVal) {
    if (rawVal === "") {
      setDiscountValue("");
      return;
    }
    const num = Number(rawVal);
    if (!Number.isFinite(num) || num < 0) {
      setDiscountValue("0");
      return;
    }
    const maxVal = discountType === "percent" ? 100 : subtotal;
    if (num > maxVal) {
      setDiscountValue(String(maxVal));
      return;
    }
    setDiscountValue(rawVal);
  }

  async function handleCheckout(paymentMode) {
    const ok = await onCheckout({
      paymentMode,
      items: cartItems.map((i) => ({ productId: i.product._id, qty: i.qty })),
      discountType,
      discountValue: clampedDiscountValue,
    });
    if (ok) {
      setDiscountValue("");
      setFilterMode("all");
    }
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-7xl flex-col overflow-hidden lg:flex-row">
      {/* Only this product list area scrolls */}
      <section className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5">
        {/* Quick Filter Pills for Phone */}
        {products.length > 0 && (
          <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {[
              { id: "all", label: `All (${products.length})` },
              { id: "in_stock", label: "In Stock" },
              { id: "in_cart", label: `In Bill (${inCartCount})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                  filterMode === f.id
                    ? "bg-zinc-900 text-white"
                    : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        {filteredProducts.length === 0 ? (
          <div className="animate-pop-in rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center">
            <p className="text-sm font-semibold text-zinc-700">No products found</p>
            <p className="mt-1 text-xs text-zinc-500">
              {filterMode === "in_cart"
                ? "No items added to bill yet."
                : "Add products from the menu to start billing."}
            </p>
            {products.length === 0 && (
              <button
                type="button"
                onClick={onGoToProducts}
                className="mt-4 cursor-pointer rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                + Add Product
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product._id}
                product={product}
                qtyInCart={cart[product._id] || 0}
                onAdd={onAddToCart}
                onRemove={onRemoveFromCart}
              />
            ))}
          </div>
        )}
      </section>

      {/* Fixed Bottom Cart on Mobile / Right Panel on Desktop */}
      <BillPanel
        cartItems={cartItems}
        subtotal={subtotal}
        discountType={discountType}
        discountValue={discountValue}
        discountAmount={discountAmount}
        total={total}
        onAddToCart={onAddToCart}
        onRemoveFromCart={onRemoveFromCart}
        onDiscountTypeChange={handleDiscountTypeChange}
        onDiscountValueChange={handleDiscountValueChange}
        onClearCart={() => {
          onClearCart();
          setDiscountValue("");
        }}
        onCheckout={handleCheckout}
        submitting={submitting}
      />
    </div>
  );
}
