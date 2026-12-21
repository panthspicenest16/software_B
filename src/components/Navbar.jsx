import { useEffect, useRef, useState } from "react";
import { CloseIcon, MenuIcon, SearchIcon } from "./Icons";

const NAV_ITEMS = [
  { id: "billing", label: "Billing", desc: "Counter POS & checkout" },
  { id: "products", label: "Products & Stock", desc: "Add items, prices & stock" },
  { id: "expenses", label: "Expenses", desc: "Add shop & daily expenses" },
  { id: "reports", label: "Sales & Reports", desc: "Daily sales, expenses & profit/loss" },
];

export default function Navbar({
  activeTab,
  onTabChange,
  todaySales,
  searchOpen,
  onToggleSearch,
  searchQuery,
  onSearchChange,
  syncStatus = { isOnline: true, pendingCount: 0, failedCount: 0, syncing: false },
  onSyncNow,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  const currentLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || "Billing";
  const showSearchButton = activeTab === "billing" || activeTab === "products";

  return (
    <>
      <header className="no-print shrink-0 border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 transition hover:bg-zinc-100 active:scale-95"
              aria-label="Open menu"
            >
              <MenuIcon className="h-5 w-5" />
            </button>

            <h1 className="text-base font-bold tracking-tight text-zinc-900">{currentLabel}</h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {showSearchButton && (
              <button
                type="button"
                onClick={onToggleSearch}
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border transition active:scale-95 ${
                  searchOpen
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                }`}
                aria-label="Toggle search"
              >
                {searchOpen ? <CloseIcon className="h-4 w-4" /> : <SearchIcon className="h-4 w-4" />}
              </button>
            )}

            {/* Online / Offline + Pending Sync Pill */}
            <div
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1.5 text-xs font-semibold tabular-nums ${
                !syncStatus.isOnline
                  ? "border-red-200 bg-red-50 text-red-700"
                  : syncStatus.pendingCount > 0
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-zinc-200 bg-zinc-50 text-zinc-700"
              }`}
              title={
                syncStatus.isOnline
                  ? syncStatus.pendingCount > 0
                    ? `${syncStatus.pendingCount} offline change(s) waiting to sync`
                    : "Connected to server"
                  : "Offline mode — changes are saved locally"
              }
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  !syncStatus.isOnline
                    ? "bg-red-500"
                    : syncStatus.pendingCount > 0
                    ? "bg-amber-500"
                    : "bg-emerald-500"
                }`}
              />
              <span className="hidden sm:inline">
                {syncStatus.isOnline ? "Online" : "Offline"}
              </span>
              {syncStatus.pendingCount > 0 && (
                <span>
                  {syncStatus.isOnline ? "· " : ""}
                  {syncStatus.pendingCount} pending
                </span>
              )}
              {syncStatus.failedCount > 0 && (
                <span className="text-red-600">
                  · {syncStatus.failedCount} failed
                </span>
              )}
            </div>

            {(syncStatus.pendingCount > 0 || syncStatus.failedCount > 0 || syncStatus.syncing) && onSyncNow && (
              <button
                type="button"
                onClick={onSyncNow}
                disabled={!syncStatus.isOnline || syncStatus.syncing}
                className="shrink-0 cursor-pointer whitespace-nowrap rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {syncStatus.syncing
                  ? "Syncing..."
                  : syncStatus.pendingCount === 0 && syncStatus.failedCount > 0
                  ? "Retry"
                  : "Sync"}
              </button>
            )}

            <div className="shrink-0 whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-emerald-800">
              ₹{todaySales.toFixed(0)}
            </div>
          </div>
        </div>

        {/* Expandable Search Bar */}
        {showSearchButton && searchOpen && (
          <div className="animate-slide-down border-t border-zinc-100 bg-zinc-50 px-3 py-2 sm:px-5">
            <div className="relative mx-auto max-w-7xl">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search product name or unit (e.g. 500 gm, 1 kg)..."
                className="w-full rounded-lg border border-zinc-300 bg-white py-2 pr-9 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-zinc-400 hover:text-zinc-700"
                  aria-label="Clear search"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Hamburger Slide-over Drawer */}
      {menuOpen && (
        <div className="no-print fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px]"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="animate-slide-in-left relative z-10 flex h-full w-72 max-w-[82vw] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3.5">
              <span className="text-sm font-bold tracking-tight text-zinc-900">Counter POS</span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                aria-label="Close menu"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onTabChange(item.id);
                      setMenuOpen(false);
                    }}
                    className={`w-full cursor-pointer rounded-xl px-3.5 py-3 text-left transition ${
                      active
                        ? "bg-zinc-900 text-white"
                        : "text-zinc-700 hover:bg-zinc-100"
                    }`}
                  >
                    <div className="text-sm font-semibold">{item.label}</div>
                    <div className={`text-xs ${active ? "text-zinc-300" : "text-zinc-500"}`}>
                      {item.desc}
                    </div>
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-zinc-200 p-4">
              <div className="rounded-xl bg-zinc-50 p-3">
                <p className="text-xs font-medium text-zinc-500">Today&apos;s Total Sales</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-zinc-900">
                  ₹{todaySales.toFixed(2)}
                </p>
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
