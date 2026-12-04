export default function ProductCard({ product, qtyInCart, onAdd, onRemove }) {
  const outOfStock = product.stock <= 0;
  const lowStock = product.stock > 0 && product.stock <= 5;
  const initial = (product.name || "?").trim().charAt(0).toUpperCase();
  const hasMrpDiscount = product.mrp > product.sellPrice;

  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl border bg-white p-3 transition-all duration-200 ${
        qtyInCart > 0
          ? "border-zinc-900 shadow-sm ring-1 ring-zinc-900"
          : "border-zinc-200 hover:border-zinc-300 hover:shadow-xs"
      } ${outOfStock ? "bg-zinc-50 opacity-60" : ""}`}
    >
      {/* Left: Photo + Info */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {product.image ? (
          <img
            src={product.image}
            alt={product.name}
            loading="lazy"
            className="h-13 w-13 shrink-0 rounded-lg border border-zinc-200 bg-zinc-100 object-cover"
          />
        ) : (
          <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-100 text-base font-bold text-zinc-500">
            {initial}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate text-sm font-semibold text-zinc-900">{product.name}</h3>
            <span className="shrink-0 rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-700">
              {product.unit}
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-base font-bold tabular-nums text-zinc-900">
              ₹{product.sellPrice.toFixed(2)}
            </span>
            {hasMrpDiscount && (
              <span className="text-xs tabular-nums text-zinc-400 line-through">
                ₹{product.mrp.toFixed(0)}
              </span>
            )}
            <span
              className={`text-[11px] font-medium ${
                outOfStock
                  ? "text-red-600"
                  : lowStock
                  ? "text-amber-600"
                  : "text-zinc-500"
              }`}
            >
              {outOfStock ? "Out of stock" : `${product.stock} left`}
            </span>
          </div>
        </div>
      </div>

      {/* Right: - qty + Stepper */}
      <div className="flex shrink-0 items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
        <button
          type="button"
          onClick={() => onRemove(product)}
          disabled={qtyInCart <= 0}
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md bg-white text-base font-bold text-zinc-700 shadow-2xs transition-transform duration-100 hover:bg-zinc-100 active:scale-90 disabled:cursor-not-allowed disabled:opacity-35"
          aria-label={`Remove ${product.name}`}
        >
          −
        </button>

        <span className="min-w-7 text-center text-sm font-bold tabular-nums text-zinc-900">
          {qtyInCart}
        </span>

        <button
          type="button"
          onClick={() => onAdd(product)}
          disabled={outOfStock || qtyInCart >= product.stock}
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md bg-zinc-900 text-base font-bold text-white transition-transform duration-100 hover:bg-zinc-800 active:scale-90 disabled:cursor-not-allowed disabled:opacity-35"
          aria-label={`Add ${product.name}`}
        >
          +
        </button>
      </div>
    </div>
  );
}
