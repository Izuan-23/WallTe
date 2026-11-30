"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import {
  Filter,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { TransactionRow } from "@/components/TransactionRow";
import {
  getCachedTransactions,
  setCachedTransactions,
} from "@/lib/client-cache";
import {
  formatMYR,
  formatRelativeDayLabel,
  getDayKey,
} from "@/lib/format";
import type { TransactionDTO } from "@/lib/types";

const EMPTY_SUMMARY = {
  count: 0,
  totalExpense: 0,
  totalIncome: 0,
  net: 0,
};

function TransactionsContent() {
  const searchParams = useSearchParams();
  const initialAccount = searchParams.get("accountId") ?? "";

  const { accounts, categories, refreshKey, openEditTxModal } = useApp();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [type, setType] = useState("");
  const [accountId, setAccountId] = useState(initialAccount);
  const [categoryId, setCategoryId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [showFilters, setShowFilters] = useState(Boolean(initialAccount));

  const initialCacheKey = useMemo(() => {
    const p = new URLSearchParams();
    if (initialAccount) p.set("accountId", initialAccount);
    return p.toString();
  }, [initialAccount]);

  const [transactions, setTransactions] = useState<TransactionDTO[]>(
    () => getCachedTransactions(initialCacheKey)?.transactions ?? []
  );
  const [summary, setSummary] = useState(
    () => getCachedTransactions(initialCacheKey)?.summary ?? EMPTY_SUMMARY
  );
  const [hasLoaded, setHasLoaded] = useState(() =>
    Boolean(getCachedTransactions(initialCacheKey))
  );
  const [fetching, setFetching] = useState(
    () => !getCachedTransactions(initialCacheKey)
  );
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 200);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (initialAccount) setAccountId(initialAccount);
  }, [initialAccount]);

  const queryKey = useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (type) params.set("type", type);
    if (accountId) params.set("accountId", accountId);
    if (categoryId) params.set("categoryId", categoryId);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    return params.toString();
  }, [debouncedSearch, type, accountId, categoryId, from, to]);

  const fetchTransactions = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    // Immediately serve cached results if available while revalidating in background
    const cached = getCachedTransactions(queryKey);
    if (cached) {
      setTransactions(cached.transactions);
      setSummary(cached.summary);
      setHasLoaded(true);
    }

    setFetching(true);
    try {
      const res = await fetch(
        `/api/transactions${queryKey ? `?${queryKey}` : ""}`,
        { cache: "no-store", signal: controller.signal }
      );
      if (res.ok) {
        const json = await res.json();
        const entry = {
          transactions: json.transactions ?? [],
          summary: json.summary ?? EMPTY_SUMMARY,
        };
        setCachedTransactions(queryKey, entry);
        setTransactions(entry.transactions);
        setSummary(entry.summary);
        setHasLoaded(true);
      }
    } catch (error) {
      if ((error as { name?: string })?.name !== "AbortError") {
        console.error("Failed to fetch transactions:", error);
      }
    } finally {
      if (abortRef.current === controller) {
        setFetching(false);
      }
    }
  }, [queryKey]);

  useEffect(() => {
    fetchTransactions();
    return () => abortRef.current?.abort();
  }, [fetchTransactions, refreshKey]);

  const activeFilterCount = [accountId, categoryId, from, to].filter(
    Boolean
  ).length;

  const resetFilters = () => {
    setSearch("");
    setType("");
    setAccountId("");
    setCategoryId("");
    setFrom("");
    setTo("");
  };

  const applyDatePreset = (preset: "today" | "7d" | "month" | "all") => {
    const now = new Date();
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;

    if (preset === "all") {
      setFrom("");
      setTo("");
    } else if (preset === "today") {
      const todayStr = fmt(now);
      setFrom(todayStr);
      setTo(todayStr);
    } else if (preset === "7d") {
      const start = new Date();
      start.setDate(now.getDate() - 6);
      setFrom(fmt(start));
      setTo(fmt(now));
    } else if (preset === "month") {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      setFrom(fmt(start));
      setTo(fmt(now));
    }
  };

  const grouped = useMemo(() => {
    const map = new Map<
      string,
      { label: string; items: TransactionDTO[]; dayNet: number }
    >();
    for (const tx of transactions) {
      const key = getDayKey(tx.date);
      const entry: { label: string; items: TransactionDTO[]; dayNet: number } =
        map.get(key) ?? {
          label: formatRelativeDayLabel(tx.date),
          items: [],
          dayNet: 0,
        };
      entry.items.push(tx);
      if (tx.type === "EXPENSE") entry.dayNet -= tx.amount;
      else if (tx.type === "INCOME") entry.dayNet += tx.amount;
      map.set(key, entry);
    }
    return Array.from(map.entries()).map(([key, g]) => ({ key, ...g }));
  }, [transactions]);

  const showSkeleton = !hasLoaded && fetching;

  return (
    <div className="space-y-4">
      {/* Sticky Header & Search */}
      <div className="sticky top-0 z-20 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-md px-5 pt-5 pb-3 border-b border-slate-200/70 dark:border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Transactions
            </h1>
            <p className="text-xs text-slate-500">
              {summary.count} matching record{summary.count === 1 ? "" : "s"}
              {fetching && hasLoaded ? " · syncing..." : ""}
            </p>
          </div>
          {(activeFilterCount > 0 || search || type) && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 transition-colors duration-150 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>

        {/* Search + Filter Toggle */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search merchant or note..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-8 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            className={`px-3.5 py-2.5 rounded-2xl border text-xs font-bold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
              showFilters || activeFilterCount > 0
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            Filter
            {activeFilterCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-white text-emerald-700 text-[10px] font-extrabold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Type Pills */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { value: "", label: "All" },
            { value: "EXPENSE", label: "Expenses" },
            { value: "INCOME", label: "Bank-In" },
            { value: "TRANSFER", label: "Transfers" },
          ].map((pill) => (
            <button
              key={pill.value || "all"}
              type="button"
              onClick={() => setType(pill.value)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition-colors duration-150 cursor-pointer ${
                type === pill.value
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {/* Expanded Filter Panel */}
        {showFilters && (
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 animate-fade-in">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Account
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium"
                >
                  <option value="">All Accounts</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Category
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                />
              </div>
            </div>

            <div className="flex gap-1.5">
              {(
                [
                  { id: "today", label: "Today" },
                  { id: "7d", label: "Last 7D" },
                  { id: "month", label: "This Month" },
                  { id: "all", label: "All Time" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyDatePreset(p.id)}
                  className="flex-1 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 transition-colors duration-150 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Filtered Summary Bar */}
      <div className="px-5">
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3 shadow-xs">
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Spent
            </p>
            <p className="text-xs sm:text-sm font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
              {formatMYR(summary.totalExpense)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Banked In
            </p>
            <p className="text-xs sm:text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {formatMYR(summary.totalIncome)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Net
            </p>
            <p
              className={`text-xs sm:text-sm font-extrabold tabular-nums mt-0.5 ${
                summary.net >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {formatMYR(summary.net, { showSign: true })}
            </p>
          </div>
        </div>
      </div>

      {/* Transaction List */}
      <div
        className={`px-5 space-y-3 transition-opacity duration-150 ${
          fetching && hasLoaded ? "opacity-75" : "opacity-100"
        }`}
      >
        {showSkeleton ? (
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : grouped.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center space-y-2">
            <Filter className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
              No matching transactions
            </p>
            <p className="text-xs text-slate-500">
              Try clearing your search or adjusting your filters.
            </p>
          </div>
        ) : (
          grouped.map((group) => (
            <div
              key={group.key}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {group.label}
                </span>
                <span
                  className={`text-xs font-bold tabular-nums ${
                    group.dayNet >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {formatMYR(group.dayNet, { showSign: true })}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {group.items.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    onClick={openEditTxModal}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default function TransactionsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-5 space-y-3">
          <div className="h-10 w-40 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-48 rounded-3xl bg-white dark:bg-slate-900 animate-pulse" />
        </div>
      }
    >
      <TransactionsContent />
    </Suspense>
  );
}
