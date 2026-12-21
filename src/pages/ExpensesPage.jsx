import { useMemo, useState } from "react";

const CATEGORY_PRESETS = ["Rent", "Electricity", "Staff", "Transport", "Tea/Snacks", "Misc"];

const round2 = (n) => {
  if (!Number.isFinite(n) || n === 0) return 0;
  const sign = n < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(n) * 100 + 1e-9)) / 100;
};

function formatDate(d = new Date()) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export default function ExpensesPage({ expenses, onCreateExpense, onDeleteExpense }) {
  const today = formatDate();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("General");
  const [amount, setAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState("cash");
  const [expenseDate, setExpenseDate] = useState(today);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const stats = useMemo(() => {
    let todayTotal = 0;
    let allTotal = 0;
    for (const e of expenses) {
      allTotal += e.amount || 0;
      if (e.expenseDate === today) {
        todayTotal += e.amount || 0;
      }
    }
    return {
      todayTotal: round2(todayTotal),
      allTotal: round2(allTotal),
    };
  }, [expenses, today]);

  async function handleSubmit(e) {
    e.preventDefault();
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
    setSaving(true);
    try {
      await onCreateExpense({
        title,
        category,
        amount: parsedAmount,
        paymentMode,
        expenseDate,
        note,
      });
      setTitle("");
      setAmount("");
      setNote("");
      setCategory("General");
      setExpenseDate(formatDate());
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto p-3 sm:p-5">
      <div className="mx-auto max-w-7xl space-y-4">
        {/* Summary Strip */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">Today&apos;s Expenses</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-red-600">
              ₹{stats.todayTotal.toFixed(2)}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">Total Recorded</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-zinc-900">
              ₹{stats.allTotal.toFixed(2)}
            </p>
          </div>
          <div className="col-span-2 rounded-xl border border-zinc-200 bg-white p-3.5 sm:col-span-1">
            <p className="text-[11px] font-semibold uppercase text-zinc-500">Entries</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-zinc-900">
              {expenses.length}
            </p>
          </div>
        </section>

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[360px_1fr]">
          {/* Add Expense Form */}
          <section className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
            <h2 className="text-sm font-bold text-zinc-900">Add Expense</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Expenses are automatically deducted in Profit / Loss reports.
            </p>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Expense Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Shop Rent, Light Bill, Tea"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CATEGORY_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setCategory(preset);
                        if (!title.trim()) setTitle(preset);
                      }}
                      className={`cursor-pointer rounded-md border px-2 py-0.5 text-xs font-medium transition active:scale-95 ${
                        category === preset
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold tabular-nums focus:border-zinc-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">Date *</label>
                  <input
                    type="date"
                    required
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 px-2.5 py-2 text-sm focus:border-zinc-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">Paid Via</label>
                <div className="inline-flex w-full rounded-lg border border-zinc-200 bg-zinc-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMode("cash")}
                    className={`flex-1 cursor-pointer rounded-md py-2 text-xs font-bold transition ${
                      paymentMode === "cash"
                        ? "bg-white text-emerald-700 shadow-2xs"
                        : "text-zinc-600 hover:text-zinc-900"
                    }`}
                  >
                    Cash
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMode("online")}
                    className={`flex-1 cursor-pointer rounded-md py-2 text-xs font-bold transition ${
                      paymentMode === "online"
                        ? "bg-white text-sky-700 shadow-2xs"
                        : "text-zinc-600 hover:text-zinc-900"
                    }`}
                  >
                    Online
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Any extra details..."
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full cursor-pointer rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-800 active:scale-[0.98] disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Expense"}
              </button>
            </form>
          </section>

          {/* Expenses List */}
          <section className="rounded-xl border border-zinc-200 bg-white">
            <div className="border-b border-zinc-200 px-4 py-3.5 sm:px-5">
              <h2 className="text-sm font-bold text-zinc-900">
                Expense Entries ({expenses.length})
              </h2>
            </div>

            {expenses.length === 0 ? (
              <p className="py-10 text-center text-xs text-zinc-400">No expenses added yet.</p>
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="divide-y divide-zinc-100 md:hidden">
                  {expenses.map((exp) => (
                    <div key={exp._id} className="space-y-1.5 p-3.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-zinc-900">
                            {exp.title}
                            {exp.pendingSync && (
                              <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                Pending
                              </span>
                            )}
                          </p>
                          <p className="text-zinc-500">
                            {exp.expenseDate} · {exp.category} ·{" "}
                            <span className="uppercase">{exp.paymentMode}</span>
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-bold tabular-nums text-red-600">
                          -₹{exp.amount.toFixed(2)}
                        </span>
                      </div>
                      {exp.note && <p className="text-zinc-500">{exp.note}</p>}
                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(exp._id, exp.title)}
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
                        <th className="px-2.5 py-2">Date</th>
                        <th className="px-2.5 py-2">Title</th>
                        <th className="px-2.5 py-2">Category</th>
                        <th className="px-2.5 py-2">Mode</th>
                        <th className="px-2.5 py-2">Note</th>
                        <th className="px-2.5 py-2 text-right">Amount</th>
                        <th className="px-2.5 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {expenses.map((exp) => (
                        <tr key={exp._id} className="hover:bg-zinc-50">
                          <td className="px-2.5 py-2.5 text-xs text-zinc-600 whitespace-nowrap">
                            {exp.expenseDate}
                          </td>
                          <td className="px-2.5 py-2.5 font-semibold text-zinc-900">
                            {exp.title}
                            {exp.pendingSync && (
                              <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                Pending
                              </span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-xs text-zinc-600">{exp.category}</td>
                          <td className="px-2.5 py-2.5">
                            <span
                              className={`rounded-md px-2 py-0.5 text-xs font-semibold uppercase ${
                                exp.paymentMode === "cash"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-sky-50 text-sky-700"
                              }`}
                            >
                              {exp.paymentMode}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 text-xs text-zinc-500">{exp.note || "—"}</td>
                          <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-red-600">
                            -₹{exp.amount.toFixed(2)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => onDeleteExpense(exp._id, exp.title)}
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
    </div>
  );
}
