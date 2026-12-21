import { useState } from "react";
import { ChevronIcon } from "./Icons";

export default function BillPanel({
  cartItems,
  subtotal,
  discountType,
  discountValue,
  discountAmount,
  total,
  onAddToCart,
  onRemoveFromCart,
  onDiscountTypeChange,
  onDiscountValueChange,
  onClearCart,
  onCheckout,
  submitting,
}) {
  const [itemsOpen, setItemsOpen] = useState(false);
  const [paymentMode, setPaymentMode] = useState("cash");
  const totalQty = cartItems.reduce((sum, item) => sum + item.qty, 0);

  return (
    <aside className="shrink-0 border-t border-zinc-200 bg-white shadow-[0_-4px_16px_rgba(0,0,0,0.06)] lg:flex lg:h-full lg:w-96 lg:flex-col lg:border-t-0 lg:border-l lg:shadow-none">
      {/* Summary Header / Mobile Expand Toggle */}
      <div className="flex items-center justify-between border-b border-zinc-100 px-3.5 py-2.5 sm:px-4">
        <button
          type="button"
          onClick={() => setItemsOpen((v) => !v)}
          disabled={cartItems.length === 0}
          className="flex cursor-pointer items-center gap-1.5 text-left disabled:cursor-default"
        >
          <span className="text-sm font-bold text-zinc-900">
            Bill ({totalQty} {totalQty === 1 ? "item" : "items"})
          </span>
          <span className="text-xs font-medium tabular-nums text-zinc-500">
            · ₹{subtotal.toFixed(2)}
          </span>
          {cartItems.length > 0 && (
            <ChevronIcon up={itemsOpen} className="h-4 w-4 text-zinc-500 lg:hidden" />
          )}
        </button>

        <button
          type="button"
          onClick={onClearCart}
          disabled={cartItems.length === 0 || submitting}
          className="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Clear
        </button>
      </div>

      {/* Added Items List (always visible on desktop, expandable on mobile) */}
      <div
        className={`${
          itemsOpen ? "animate-slide-down max-h-48 block" : "hidden"
        } overflow-y-auto border-b border-zinc-100 px-3.5 py-1 divide-y divide-zinc-100 lg:block lg:max-h-none lg:flex-1 lg:px-4`}
      >
        {cartItems.length === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-400">
            Tap + on a product to add it to the bill.
          </p>
        ) : (
          cartItems.map((item) => (
            <div key={item.product._id} className="flex items-center justify-between gap-2 py-2 text-xs">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-zinc-800">{item.product.name}</p>
                <p className="text-zinc-500">
                  {item.product.unit} · ₹{item.product.sellPrice.toFixed(2)}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onRemoveFromCart(item.product)}
                  className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-zinc-200 bg-zinc-50 font-bold text-zinc-700 hover:bg-zinc-100 active:scale-90"
                >
                  −
                </button>
                <span className="min-w-4 text-center font-bold tabular-nums">{item.qty}</span>
                <button
                  type="button"
                  onClick={() => onAddToCart(item.product)}
                  disabled={item.qty >= item.product.stock}
                  className="flex h-6 w-6 cursor-pointer items-center justify-center rounded bg-zinc-900 font-bold text-white hover:bg-zinc-800 active:scale-90 disabled:opacity-35"
                >
                  +
                </button>
              </div>

              <span className="min-w-14 shrink-0 text-right font-bold tabular-nums text-zinc-900">
                ₹{(Math.round(item.product.sellPrice * item.qty * 100) / 100).toFixed(2)}
              </span>
            </div>
          ))
        )}
      </div>

      {/* Controls: Discount + Payment Mode Toggle + Receive Button */}
      <div className="space-y-2.5 p-3.5 sm:px-4 sm:py-3">
        {/* Clean Single-Row Discount Control */}
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="discountInput" className="text-xs font-semibold text-zinc-600">
            Discount
          </label>

          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5">
              <button
                type="button"
                onClick={() => onDiscountTypeChange("flat")}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-bold transition ${
                  discountType === "flat"
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                ₹
              </button>
              <button
                type="button"
                onClick={() => onDiscountTypeChange("percent")}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-bold transition ${
                  discountType === "percent"
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                %
              </button>
            </div>

            <input
              id="discountInput"
              type="number"
              min="0"
              max={discountType === "percent" ? 100 : subtotal}
              step="any"
              value={discountValue}
              onKeyDown={(e) => {
                if (["e", "E", "+", "-"].includes(e.key)) e.preventDefault();
              }}
              onChange={(e) => onDiscountValueChange(e.target.value)}
              placeholder="0"
              className="w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-right text-sm font-semibold tabular-nums text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none"
            />

            <span className="min-w-14 text-right text-xs font-semibold tabular-nums text-amber-600">
              -₹{discountAmount.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Payment Mode Toggle + Receive Action */}
        <div className="flex items-center gap-2">
          <div className="inline-flex shrink-0 rounded-xl border border-zinc-200 bg-zinc-100 p-0.5">
            <button
              type="button"
              onClick={() => setPaymentMode("cash")}
              className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-bold transition ${
                paymentMode === "cash"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Cash
            </button>
            <button
              type="button"
              onClick={() => setPaymentMode("online")}
              className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-bold transition ${
                paymentMode === "online"
                  ? "bg-sky-600 text-white shadow-2xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Online
            </button>
          </div>

          <button
            type="button"
            disabled={cartItems.length === 0 || submitting}
            onClick={() => onCheckout(paymentMode)}
            className={`flex-1 cursor-pointer rounded-xl px-4 py-2.5 text-sm font-bold text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${
              paymentMode === "cash"
                ? "bg-emerald-600 hover:bg-emerald-700"
                : "bg-sky-600 hover:bg-sky-700"
            }`}
          >
            {submitting ? "Saving..." : `Received · ₹${total.toFixed(2)}`}
          </button>
        </div>
      </div>
    </aside>
  );
}
