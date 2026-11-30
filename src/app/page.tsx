"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  Wallet,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { DynamicIcon } from "@/lib/icons";
import { TransactionRow } from "@/components/TransactionRow";
import {
  getCachedDashboard,
  setCachedDashboard,
} from "@/lib/client-cache";
import {
  formatMYR,
  formatRelativeDayLabel,
  getDayKey,
} from "@/lib/format";
import type { DashboardData, TransactionDTO } from "@/lib/types";

export default function DashboardPage() {
  const {
    user,
    refreshKey,
    cacheVersion,
    syncAccounts,
    openAddTxModal,
    openEditTxModal,
    openAccountModal,
    theme,
    toggleTheme,
  } = useApp();

  const [data, setData] = useState<DashboardData | null>(() =>
    getCachedDashboard()
  );
  const [loading, setLoading] = useState(() => !getCachedDashboard());
  const [spinning, setSpinning] = useState(false);

  // Sync immediately when optimistic mutations update the client cache
  useEffect(() => {
    if (cacheVersion === 0) return;
    const cached = getCachedDashboard();
    if (cached) {
      setData(cached);
      setLoading(false);
    }
  }, [cacheVersion]);

  const loadDashboard = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setSpinning(true);
      try {
        const res = await fetch("/api/dashboard", { cache: "no-store" });
        if (res.ok) {
          const json: DashboardData = await res.json();
          setCachedDashboard(json);
          setData(json);
          syncAccounts(json.accounts);
        }
      } catch (error) {
        console.error("Failed to fetch dashboard:", error);
      } finally {
        setLoading(false);
        setSpinning(false);
      }
    },
    [syncAccounts]
  );

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshKey]);

  const groupedTransactions = useMemo(() => {
    if (!data?.recentTransactions) return [];
    const groups = new Map<
      string,
      { label: string; items: TransactionDTO[]; dayNet: number }
    >();

    for (const tx of data.recentTransactions) {
      const key = getDayKey(tx.date);
      const current: { label: string; items: TransactionDTO[]; dayNet: number } =
        groups.get(key) ?? {
          label: formatRelativeDayLabel(tx.date),
          items: [],
          dayNet: 0,
        };
      current.items.push(tx);
      if (tx.type === "EXPENSE") current.dayNet -= tx.amount;
      else if (tx.type === "INCOME") current.dayNet += tx.amount;
      groups.set(key, current);
    }

    return Array.from(groups.entries()).map(([key, group]) => ({
      key,
      ...group,
    }));
  }, [data]);

  const showSkeleton = loading && !data;

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <header className="px-5 pt-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-md shadow-emerald-600/20">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
              WallTe
            </h1>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {user?.name ? `Hi, ${user.name} · MYR` : "Personal Finance · MYR"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => loadDashboard(true)}
            aria-label="Refresh dashboard"
            className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150 active:scale-95 cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 ${spinning ? "animate-spin" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150 active:scale-95 cursor-pointer"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Total Balance Hero Card */}
      <section className="px-5">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-900 p-5 text-white shadow-xl shadow-emerald-900/15">
          <div className="absolute -right-8 -top-10 w-40 h-40 rounded-full bg-white/10 blur-2xl pointer-events-none" />
          <div className="absolute -left-10 -bottom-12 w-36 h-36 rounded-full bg-teal-300/10 blur-2xl pointer-events-none" />

          <div className="relative">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-100/85">
                Total Balance
              </span>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-xs">
                {data
                  ? (() => {
                      const counted = data.accounts.filter(
                        (a) => a.includeInTotal
                      ).length;
                      return counted === data.accounts.length
                        ? `${data.accounts.length} Accounts`
                        : `${counted} of ${data.accounts.length} Accounts`;
                    })()
                  : "Loading..."}
              </span>
            </div>

            <div className="mt-2">
              {showSkeleton ? (
                <div className="h-10 w-48 rounded-xl bg-white/15 animate-pulse" />
              ) : (
                <p className="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums">
                  {formatMYR(data?.totalBalance ?? 0)}
                </p>
              )}
            </div>

            {/* Quick Action Pills */}
            <div className="grid grid-cols-3 gap-2 mt-5">
              <button
                type="button"
                onClick={() => openAddTxModal({ type: "EXPENSE" })}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-white/15 hover:bg-white/25 active:scale-95 backdrop-blur-xs text-xs font-bold transition-[transform,background-color] duration-150 cursor-pointer"
              >
                <ArrowUpRight className="w-4 h-4 text-rose-200" />
                Expense
              </button>
              <button
                type="button"
                onClick={() => openAddTxModal({ type: "INCOME" })}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-white/15 hover:bg-white/25 active:scale-95 backdrop-blur-xs text-xs font-bold transition-[transform,background-color] duration-150 cursor-pointer"
              >
                <ArrowDownLeft className="w-4 h-4 text-emerald-200" />
                Bank-In
              </button>
              <button
                type="button"
                onClick={() => openAddTxModal({ type: "TRANSFER" })}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-white/15 hover:bg-white/25 active:scale-95 backdrop-blur-xs text-xs font-bold transition-[transform,background-color] duration-150 cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4 text-sky-200" />
                Transfer
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Account Cards (Horizontal Scroll) */}
      <section className="space-y-2.5">
        <div className="px-5 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Accounts
          </h2>
          <button
            type="button"
            onClick={() => openAccountModal(null)}
            className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Account
          </button>
        </div>

        <div className="flex gap-3 overflow-x-auto no-scrollbar px-5 pb-1 snap-x snap-mandatory">
          {showSkeleton
            ? [1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="min-w-[148px] h-28 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 animate-pulse shrink-0"
                />
              ))
            : data?.accounts.map((acc) => (
                <Link
                  key={acc.id}
                  href={`/transactions?accountId=${acc.id}`}
                  className="min-w-[152px] max-w-[168px] shrink-0 snap-start rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 shadow-xs hover:border-emerald-400/70 dark:hover:border-emerald-500/50 active:scale-[0.98] transition-[transform,border-color] duration-150 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center"
                      style={{
                        backgroundColor: `${acc.color}1E`,
                        color: acc.color,
                      }}
                    >
                      <DynamicIcon name={acc.icon} className="w-4 h-4" />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      {acc.type}
                    </span>
                  </div>

                  <div className="mt-3">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                      {acc.name}
                    </p>
                    <p
                      className={`text-base font-extrabold tabular-nums mt-0.5 truncate ${
                        acc.includeInTotal
                          ? "text-slate-900 dark:text-white"
                          : "text-slate-400 dark:text-slate-500"
                      }`}
                    >
                      {formatMYR(acc.balance)}
                    </p>
                    {!acc.includeInTotal && (
                      <span className="inline-block mt-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400">
                        Not in total
                      </span>
                    )}
                  </div>
                </Link>
              ))}

          {/* "+ Add Account" Card */}
          <button
            type="button"
            onClick={() => openAccountModal(null)}
            className="min-w-[126px] shrink-0 snap-start rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors duration-150 active:scale-[0.98] cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-slate-200/80 dark:bg-slate-800 flex items-center justify-center">
              <Plus className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold">+ Add Account</span>
          </button>
        </div>
      </section>

      {/* Today's Summary Widget */}
      <section className="px-5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Today&apos;s Summary
          </h2>
          <span className="text-[11px] font-medium text-slate-400">
            {new Date().toLocaleDateString("en-MY", {
              weekday: "short",
              day: "numeric",
              month: "short",
            })}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {/* Spent Today */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 shadow-xs">
            <div className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span className="text-[11px] font-bold">Spent</span>
            </div>
            <p className="text-sm sm:text-base font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-1.5 truncate">
              {showSkeleton ? "..." : formatMYR(data?.today.spent ?? 0)}
            </p>
          </div>

          {/* Banked In Today */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 shadow-xs">
            <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span className="text-[11px] font-bold">Banked In</span>
            </div>
            <p className="text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1.5 truncate">
              {showSkeleton ? "..." : formatMYR(data?.today.bankedIn ?? 0)}
            </p>
          </div>

          {/* Net Today */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 shadow-xs">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
              Net Today
            </span>
            <p
              className={`text-sm sm:text-base font-extrabold tabular-nums mt-1.5 truncate ${
                (data?.today.net ?? 0) >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {showSkeleton
                ? "..."
                : formatMYR(data?.today.net ?? 0, { showSign: true })}
            </p>
          </div>
        </div>
      </section>

      {/* Recent Transactions Grouped by Date */}
      <section className="px-5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Recent Transactions
          </h2>
          <Link
            href="/transactions"
            className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5 hover:underline"
          >
            See all
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {showSkeleton ? (
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : groupedTransactions.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No transactions yet
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Tap the green + button below to log your first expense or bank-in.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {groupedTransactions.map((group) => (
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
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
