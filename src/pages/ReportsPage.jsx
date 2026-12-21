import { useEffect, useState } from "react";

function formatDate(d = new Date()) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export default function ReportsPage({ report, loading, onLoadReport, onViewReceipt, onDeleteSale }) {
  const today = formatDate();
  const [preset, setPreset] = useState("today");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);

  useEffect(() => {
    onLoadReport(startDate, endDate);
  }, []);

  function applyPreset(key) {
    setPreset(key);
    const now = new Date();
    const currentToday = formatDate(now);
    let s = currentToday;
    let e = currentToday;
    if (key === "yesterday") {
      const y = new Date(now);
      y.setDate(now.getDate() - 1);
      s = e = formatDate(y);
    } else if (key === "7days") {
      const d = new Date(now);
      d.setDate(now.getDate() - 6);
      s = formatDate(d);
    } else if (key === "month") {
      s = formatDate(new Date(now.getFullYear(), now.getMonth(), 1));
    }
    setStartDate(s);
    setEndDate(e);
    onLoadReport(s, e);
  }

  function exportCsv() {
    if (!report?.sales?.length) return;
    const csvCell = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const header = [
      "BillNo",
      "DateTime",
      "PaymentMode",
      "Items",
      "Subtotal",
      "Discount",
      "Total",
      "Cost",
      "ProfitLoss",
    ];
    const rows = report.sales.map((s) => {
      const itemsText = s.items.map((i) => `${i.productName} (${i.unit}) x${i.qty}`).join("; ");
      return [
        csvCell(s.billNo),
        csvCell(new Date(s.createdAt).toLocaleString()),
        csvCell(s.paymentMode),
        csvCell(itemsText),
        s.subtotal,
        s.discountAmount,
        s.total,
        s.totalCost,
        s.profit,
      ].join(",");
    });
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sales-report-${startDate}-to-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const summary = report?.summary || {
    billCount: 0,
    grossSales: 0,
    totalDiscount: 0,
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

  return (
    <div className="h-full overflow-y-auto p-3 sm:p-5">
      <div className="mx-auto max-w-7xl space-y-4">
        {/* Date Filter Bar */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3.5">
          <div className="flex flex-wrap gap-1 rounded-lg bg-zinc-100 p-0.5">
            {[
              { id: "today", label: "Today" },
              { id: "yesterday", label: "Yesterday" },
              { id: "7days", label: "7 Days" },
              { id: "month", label: "Month" },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  preset === p.id
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-zinc-700">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setPreset("custom");
                setStartDate(e.target.value);
              }}
              className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs focus:border-zinc-900 focus:outline-none"
            />
            <span className="text-zinc-400">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setPreset("custom");
                setEndDate(e.target.value);
              }}
              className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs focus:border-zinc-900 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => onLoadReport(startDate, endDate)}
              disabled={loading}
              className="cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              {loading ? "Loading..." : "Apply"}
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={!report?.sales?.length}
              className="cursor-pointer rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
            >
              Export CSV
            </button>
          </div>
        </section>

        {/* Offline / Pending Sync Notice */}
        {report?.offline && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
            Showing cached &amp; offline-recorded data. Connect to internet and sync for the full server report.
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">Net Sales</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-zinc-900">
              ₹{summary.netSales.toFixed(2)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">{summary.billCount} bills</p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">Cash / Online</p>
            <p className="mt-1 text-base font-bold tabular-nums text-zinc-900">
              ₹{summary.cashSales.toFixed(0)} / ₹{summary.onlineSales.toFixed(0)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              {summary.cashBills} Cash · {summary.onlineBills} Online
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">Discount Given</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-amber-600">
              ₹{summary.totalDiscount.toFixed(2)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              MRP Off ₹{(summary.totalMrpDiscount || 0).toFixed(0)} · Gross ₹{summary.grossSales.toFixed(0)}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">Product Cost</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-zinc-900">
              ₹{summary.totalCost.toFixed(2)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              Sales Profit ₹{(summary.salesProfit ?? summary.totalProfit).toFixed(0)}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">Expenses</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-red-600">
              ₹{(summary.totalExpense || 0).toFixed(2)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              {report?.expenses?.length || 0} entries
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">Net Profit / Loss</p>
            <p
              className={`mt-1 text-xl font-bold tabular-nums ${
                summary.totalProfit >= 0 ? "text-emerald-600" : "text-red-600"
              }`}
            >
              ₹{summary.totalProfit.toFixed(2)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              {summary.totalProfit >= 0 ? "After Expenses" : "Net Loss"}
            </p>
          </div>
        </section>

        {/* Per-Day Breakdown */}
        <section className="rounded-xl border border-zinc-200 bg-white">
          <div className="border-b border-zinc-200 px-4 py-3">
            <h2 className="text-sm font-bold text-zinc-900">Per-Day Breakdown</h2>
          </div>

          {!report?.daily?.length ? (
            <p className="py-8 text-center text-xs text-zinc-400">No sales recorded in this date range.</p>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="divide-y divide-zinc-100 md:hidden">
                {report.daily.map((d) => (
                  <div key={d.day} className="space-y-1.5 p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-zinc-900">{d.day}</span>
                      <span className="font-bold tabular-nums text-zinc-900">
                        Sales ₹{d.netSales.toFixed(2)} ({d.billCount} bills)
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-zinc-500 tabular-nums">
                      <span>Cash ₹{d.cashSales.toFixed(0)} · Online ₹{d.onlineSales.toFixed(0)}</span>
                      <span className="text-amber-600">Disc ₹{d.totalDiscount.toFixed(0)}</span>
                      <span className="text-red-600">Exp ₹{(d.totalExpense || 0).toFixed(0)}</span>
                      <span className={d.totalProfit >= 0 ? "font-bold text-emerald-600" : "font-bold text-red-600"}>
                        {d.totalProfit >= 0 ? "Profit" : "Loss"} ₹{d.totalProfit.toFixed(2)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto p-4 md:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-left text-xs font-semibold uppercase text-zinc-500">
                      <th className="px-2.5 py-2">Date</th>
                      <th className="px-2.5 py-2 text-right">Bills</th>
                      <th className="px-2.5 py-2 text-right">Cash</th>
                      <th className="px-2.5 py-2 text-right">Online</th>
                      <th className="px-2.5 py-2 text-right">Discount</th>
                      <th className="px-2.5 py-2 text-right">Net Sales</th>
                      <th className="px-2.5 py-2 text-right">Cost</th>
                      <th className="px-2.5 py-2 text-right">Expenses</th>
                      <th className="px-2.5 py-2 text-right">Net Profit/Loss</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {report.daily.map((d) => (
                      <tr key={d.day} className="hover:bg-zinc-50">
                        <td className="px-2.5 py-2.5 font-semibold text-zinc-900">{d.day}</td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums">{d.billCount}</td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums">₹{d.cashSales.toFixed(2)}</td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums">₹{d.onlineSales.toFixed(2)}</td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-amber-600">
                          ₹{d.totalDiscount.toFixed(2)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-semibold tabular-nums text-zinc-900">
                          ₹{d.netSales.toFixed(2)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-zinc-600">
                          ₹{d.totalCost.toFixed(2)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-red-600">
                          ₹{(d.totalExpense || 0).toFixed(2)}
                        </td>
                        <td
                          className={`px-2.5 py-2.5 text-right font-bold tabular-nums ${
                            d.totalProfit >= 0 ? "text-emerald-600" : "text-red-600"
                          }`}
                        >
                          ₹{d.totalProfit.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {/* Saved Bills */}
        <section className="rounded-xl border border-zinc-200 bg-white">
          <div className="border-b border-zinc-200 px-4 py-3">
            <h2 className="text-sm font-bold text-zinc-900">Saved Bills</h2>
          </div>

          {!report?.sales?.length ? (
            <p className="py-8 text-center text-xs text-zinc-400">No bills found in this range.</p>
          ) : (
            <>
              {/* Mobile Bill Cards */}
              <div className="divide-y divide-zinc-100 md:hidden">
                {report.sales.map((s) => (
                  <div key={s._id} className="space-y-2 p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-zinc-900">#{s.billNo}</span>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                            s.paymentMode === "cash"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-sky-50 text-sky-700"
                          }`}
                        >
                          {s.paymentMode}
                        </span>
                        {s.pendingSync && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Pending
                          </span>
                        )}
                      </div>
                      <span className="text-sm font-bold tabular-nums text-zinc-900">
                        ₹{s.total.toFixed(2)}
                      </span>
                    </div>

                    <p className="text-zinc-600">
                      {s.items.map((i) => `${i.productName} (${i.unit}) ×${i.qty}`).join(", ")}
                    </p>

                    <div className="flex items-center justify-between text-zinc-500">
                      <span>{new Date(s.createdAt).toLocaleString()}</span>
                      <span className={s.profit >= 0 ? "font-bold text-emerald-600" : "font-bold text-red-600"}>
                        {s.profit >= 0 ? "Profit" : "Loss"} ₹{s.profit.toFixed(2)}
                      </span>
                    </div>

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onViewReceipt(s)}
                        className="cursor-pointer rounded-md border border-zinc-200 bg-white px-3 py-1 font-semibold text-zinc-700"
                      >
                        Receipt
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSale(s._id, s.billNo)}
                        className="cursor-pointer rounded-md bg-red-50 px-3 py-1 font-semibold text-red-600"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto p-4 md:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-left text-xs font-semibold uppercase text-zinc-500">
                      <th className="px-2.5 py-2">Bill #</th>
                      <th className="px-2.5 py-2">Time</th>
                      <th className="px-2.5 py-2">Items</th>
                      <th className="px-2.5 py-2">Mode</th>
                      <th className="px-2.5 py-2 text-right">Subtotal</th>
                      <th className="px-2.5 py-2 text-right">Discount</th>
                      <th className="px-2.5 py-2 text-right">Total</th>
                      <th className="px-2.5 py-2 text-right">Profit</th>
                      <th className="px-2.5 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {report.sales.map((s) => (
                      <tr key={s._id} className="hover:bg-zinc-50">
                        <td className="px-2.5 py-2.5 font-bold text-zinc-900">
                          #{s.billNo}
                          {s.pendingSync && (
                            <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Pending
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5 text-xs text-zinc-600 whitespace-nowrap">
                          {new Date(s.createdAt).toLocaleString()}
                        </td>
                        <td className="px-2.5 py-2.5 text-xs text-zinc-700">
                          {s.items.map((i) => `${i.productName} (${i.unit}) ×${i.qty}`).join(", ")}
                        </td>
                        <td className="px-2.5 py-2.5">
                          <span
                            className={`rounded-md px-2 py-0.5 text-xs font-semibold uppercase ${
                              s.paymentMode === "cash"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-sky-50 text-sky-700"
                            }`}
                          >
                            {s.paymentMode}
                          </span>
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-zinc-600">
                          ₹{s.subtotal.toFixed(2)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-amber-600">
                          ₹{s.discountAmount.toFixed(2)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-semibold tabular-nums text-zinc-900">
                          ₹{s.total.toFixed(2)}
                        </td>
                        <td
                          className={`px-2.5 py-2.5 text-right font-bold tabular-nums ${
                            s.profit >= 0 ? "text-emerald-600" : "text-red-600"
                          }`}
                        >
                          ₹{s.profit.toFixed(2)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onViewReceipt(s)}
                            className="mr-1.5 cursor-pointer rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                          >
                            Receipt
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSale(s._id, s.billNo)}
                            className="cursor-pointer rounded-md bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
