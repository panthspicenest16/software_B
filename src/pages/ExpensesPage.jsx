import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronIcon, SearchIcon } from "../components/Icons";

const CUSTOM_TYPES_STORAGE_KEY = "pos_custom_expense_types_v1";

const DEFAULT_EXPENSE_TYPES = [
  { label: "Stall Booking & Rental Charges" },
  { label: "Branding & Banner Printing Expenses" },
  { label: "Visiting Card Printing Expenses" },
  { label: "Promotional Material Printing Expenses", hint: "Flyers, pamphlets, brochures" },
  { label: "Product Sampling Expenses" },
  { label: "Product Tasting & Demonstration Expenses" },
  { label: "Stationery & Office Supplies" },
  { label: "Cutlery & Serving Accessories" },
  { label: "Food & Refreshment Expenses" },
  { label: "Local Conveyance Expenses" },
  { label: "Travel & Ticketing Expenses" },
  { label: "Transportation & Logistics Expenses" },
  { label: "Accommodation & Hotel Expenses" },
  { label: "Marketing & Promotional Expenses" },
  { label: "Stall Fabrication & Decoration Expenses" },
  { label: "Electricity & Utility Charges" },
  { label: "Labour & Manpower Expenses" },
  { label: "Miscellaneous Exhibition Expenses" },
];

function loadCustomExpenseTypes() {
  try {
    const raw = localStorage.getItem(CUSTOM_TYPES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string" && x.trim()) : [];
  } catch {
    return [];
  }
}

function saveCustomExpenseTypes(list) {
  try {
    localStorage.setItem(CUSTOM_TYPES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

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
  const [customTypes, setCustomTypes] = useState(() => loadCustomExpenseTypes());
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [typeSearch, setTypeSearch] = useState("");
  const [typeError, setTypeError] = useState("");
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);

  const allExpenseTypes = useMemo(() => {
    const seen = new Set(DEFAULT_EXPENSE_TYPES.map((t) => t.label.toLowerCase()));
    const extras = [];
    for (const label of customTypes) {
      const trimmed = label.trim();
      if (trimmed && !seen.has(trimmed.toLowerCase())) {
        seen.add(trimmed.toLowerCase());
        extras.push({ label: trimmed, custom: true });
      }
    }
    return [...DEFAULT_EXPENSE_TYPES, ...extras];
  }, [customTypes]);

  const filteredTypes = useMemo(() => {
    const q = typeSearch.trim().toLowerCase();
    if (!q) return allExpenseTypes;
    return allExpenseTypes.filter(
      (t) => t.label.toLowerCase().includes(q) || (t.hint && t.hint.toLowerCase().includes(q))
    );
  }, [allExpenseTypes, typeSearch]);

  const trimmedQuery = typeSearch.trim();
  const hasExactMatch = useMemo(
    () =>
      trimmedQuery.length > 0 &&
      allExpenseTypes.some((t) => t.label.toLowerCase() === trimmedQuery.toLowerCase()),
    [allExpenseTypes, trimmedQuery]
  );

  useEffect(() => {
    if (!dropdownOpen) return;
    searchInputRef.current?.focus();
    function handleOutsideClick(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [dropdownOpen]);

  function selectExpenseType(label) {
    setTitle(label);
    setCategory(label);
    setTypeError("");
    setTypeSearch("");
    setDropdownOpen(false);
  }

  function handleAddCustomType() {
    if (!trimmedQuery) return;
    if (!hasExactMatch) {
      const next = [...customTypes, trimmedQuery];
      setCustomTypes(next);
      saveCustomExpenseTypes(next);
    }
    selectExpenseType(trimmedQuery);
  }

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
    if (!title.trim()) {
      setTypeError("Please select or add an expense type");
      setDropdownOpen(true);
      return;
    }
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
    setSaving(true);
    try {
      await onCreateExpense({
        title: title.trim(),
        category: category || title.trim(),
        amount: parsedAmount,
        paymentMode,
        expenseDate,
        note,
      });
      setTitle("");
      setAmount("");
      setNote("");
      setCategory("General");
      setTypeError("");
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
              <div ref={dropdownRef} className="relative">
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Expense Type *
                </label>
                <button
                  type="button"
                  onClick={() => setDropdownOpen((v) => !v)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition focus:outline-none ${
                    dropdownOpen
                      ? "border-zinc-900 bg-white ring-1 ring-zinc-900"
                      : typeError
                      ? "border-red-500 bg-white"
                      : "border-zinc-300 bg-white hover:border-zinc-400"
                  }`}
                >
                  <span className={title ? "truncate font-medium text-zinc-900" : "text-zinc-400"}>
                    {title || "Select expense type..."}
                  </span>
                  <ChevronIcon up={dropdownOpen} className="h-4 w-4 shrink-0 text-zinc-500" />
                </button>
                {typeError && <p className="mt-1 text-xs text-red-600">{typeError}</p>}

                {dropdownOpen && (
                  <div className="absolute right-0 left-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-lg">
                    <div className="border-b border-zinc-100 bg-zinc-50 p-2">
                      <div className="relative">
                        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                        <input
                          ref={searchInputRef}
                          type="text"
                          value={typeSearch}
                          onChange={(e) => setTypeSearch(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              if (trimmedQuery && !hasExactMatch && filteredTypes.length === 0) {
                                handleAddCustomType();
                              } else if (filteredTypes.length === 1) {
                                selectExpenseType(filteredTypes[0].label);
                              }
                            } else if (e.key === "Escape") {
                              setDropdownOpen(false);
                            }
                          }}
                          placeholder="Search or type new expense..."
                          className="w-full rounded-lg border border-zinc-200 bg-white py-1.5 pr-2.5 pl-8 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="max-h-60 overflow-y-auto py-1">
                      {trimmedQuery && !hasExactMatch && (
                        <button
                          type="button"
                          onClick={handleAddCustomType}
                          className="flex w-full cursor-pointer items-center gap-2 border-b border-zinc-100 bg-emerald-50/70 px-3 py-2 text-left text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-600 text-xs font-bold text-white">
                            +
                          </span>
                          <span className="truncate">Add &quot;{trimmedQuery}&quot;</span>
                        </button>
                      )}

                      {filteredTypes.length === 0 && !trimmedQuery ? (
                        <p className="px-3 py-4 text-center text-xs text-zinc-400">
                          No expense types found.
                        </p>
                      ) : filteredTypes.length === 0 ? (
                        <p className="px-3 py-3 text-center text-xs text-zinc-400">
                          No matching type — click + above to add it.
                        </p>
                      ) : (
                        filteredTypes.map((item) => {
                          const selected = title.toLowerCase() === item.label.toLowerCase();
                          return (
                            <button
                              key={item.label}
                              type="button"
                              onClick={() => selectExpenseType(item.label)}
                              className={`flex w-full cursor-pointer flex-col px-3 py-2 text-left text-xs transition ${
                                selected
                                  ? "bg-zinc-900 text-white"
                                  : "text-zinc-800 hover:bg-zinc-100"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium">{item.label}</span>
                                {item.custom && (
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                      selected
                                        ? "bg-zinc-700 text-zinc-200"
                                        : "bg-zinc-100 text-zinc-500"
                                    }`}
                                  >
                                    Custom
                                  </span>
                                )}
                              </div>
                              {item.hint && (
                                <span
                                  className={`mt-0.5 text-[11px] ${
                                    selected ? "text-zinc-300" : "text-zinc-500"
                                  }`}
                                >
                                  {item.hint}
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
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
