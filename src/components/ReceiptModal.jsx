export default function ReceiptModal({ sale, onClose }) {
  if (!sale) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="animate-pop-in w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
        <div className="text-center">
          <h3 className="text-lg font-bold text-slate-900">Receipt #{sale.billNo}</h3>
          <p className="text-xs text-slate-500">
            {new Date(sale.createdAt).toLocaleString()} ·{" "}
            <span className="font-semibold uppercase">{sale.paymentMode}</span>
          </p>
          {sale.pendingSync && (
            <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
              Saved Offline · Pending Sync
            </span>
          )}
        </div>

        <table className="mt-4 w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-left text-slate-500">
              <th className="py-1.5">Item</th>
              <th className="py-1.5 text-right">Qty</th>
              <th className="py-1.5 text-right">Rate</th>
              <th className="py-1.5 text-right">Amt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sale.items.map((item, idx) => (
              <tr key={idx}>
                <td className="py-1.5 font-medium text-slate-800">
                  {item.productName} <span className="text-slate-400">({item.unit})</span>
                </td>
                <td className="py-1.5 text-right">{item.qty}</td>
                <td className="py-1.5 text-right">₹{item.sellPrice.toFixed(2)}</td>
                <td className="py-1.5 text-right font-semibold">₹{item.lineTotal.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-3 space-y-1 border-t border-dashed border-slate-300 pt-3 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span>₹{sale.subtotal.toFixed(2)}</span>
          </div>
          {sale.discountAmount > 0 && (
            <div className="flex justify-between text-amber-600">
              <span>Discount</span>
              <span>-₹{sale.discountAmount.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-extrabold text-slate-900">
            <span>Total Paid ({sale.paymentMode.toUpperCase()})</span>
            <span>₹{sale.total.toFixed(2)}</span>
          </div>
        </div>

        <div className="no-print mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            🖨️ Print
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-300"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
