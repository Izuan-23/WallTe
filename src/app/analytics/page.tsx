"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "@/components/AppProvider";
import { DynamicIcon } from "@/lib/icons";
import {
  getCachedAnalytics,
  setCachedAnalytics,
} from "@/lib/client-cache";
import { formatMonthLabel, formatMYR, getMonthKey } from "@/lib/format";
import type { AnalyticsData } from "@/lib/types";

function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return getMonthKey(d);
}

export default function AnalyticsPage() {
  const { categories, refreshKey, triggerRefresh, showToast } = useApp();

  const [month, setMonth] = useState(() => getMonthKey(new Date()));
  const [days, setDays] = useState<7 | 30>(7);

  const cacheKey = `${month}:${days}`;
  const [data, setData] = useState<AnalyticsData | null>(() =>
    getCachedAnalytics(`${getMonthKey(new Date())}:7`)
  );
  const [fetching, setFetching] = useState(
    () => !getCachedAnalytics(`${getMonthKey(new Date())}:7`)
  );
  const hasAnimatedRef = useRef(Boolean(data));
  const abortRef = useRef<AbortController | null>(null);

  // Add/Edit Budget state
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetCategoryId, setBudgetCategoryId] = useState("");
  const [budgetAmount, setBudgetAmount] = useState("");
  const [savingBudget, setSavingBudget] = useState(false);

  const expenseCategories = useMemo(
    () =>
      categories.filter((c) => c.type === "EXPENSE" || c.type === "BOTH"),
    [categories]
  );

  const fetchAnalytics = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const cached = getCachedAnalytics(cacheKey);
    if (cached) {
      setData(cached);
    }

    setFetching(true);
    try {
      const res = await fetch(
        `/api/analytics?month=${encodeURIComponent(month)}&days=${days}`,
        { cache: "no-store", signal: controller.signal }
      );
      if (res.ok) {
        const json: AnalyticsData = await res.json();
        setCachedAnalytics(cacheKey, json);
        setData(json);
        hasAnimatedRef.current = true;
      }
    } catch (error) {
      if ((error as { name?: string })?.name !== "AbortError") {
        console.error("Failed to fetch analytics:", error);
      }
    } finally {
      if (abortRef.current === controller) {
        setFetching(false);
      }
    }
  }, [cacheKey, month, days]);

  useEffect(() => {
    fetchAnalytics();
    return () => abortRef.current?.abort();
  }, [fetchAnalytics, refreshKey]);

  const openBudgetForm = (categoryId?: string, currentAmount?: number) => {
    setBudgetCategoryId(categoryId || expenseCategories[0]?.id || "");
    setBudgetAmount(currentAmount ? String(currentAmount) : "");
    setBudgetModalOpen(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(budgetAmount);
    if (!budgetCategoryId || !Number.isFinite(num) || num <= 0) {
      showToast("Enter a valid category and monthly limit", "error");
      return;
    }

    setSavingBudget(true);
    try {
      const res = await fetch("/api/budgets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryId: budgetCategoryId,
          amount: num,
          month,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save budget");

      showToast("Monthly budget saved", "success");
      setBudgetModalOpen(false);
      triggerRefresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to save budget",
        "error"
      );
    } finally {
      setSavingBudget(false);
    }
  };

  const handleDeleteBudget = async (id: string) => {
    // Optimistically remove budget item right away
    setData((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        budgets: prev.budgets.filter((b) => b.id !== id),
      };
      setCachedAnalytics(cacheKey, next);
      return next;
    });

    try {
      const res = await fetch(`/api/budgets/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to remove budget");
      showToast("Budget removed", "info");
      triggerRefresh();
    } catch {
      showToast("Could not delete budget — restored", "error");
      fetchAnalytics();
    }
  };

  const showSkeleton = !data && fetching;
  const chartAnim = !hasAnimatedRef.current;

  return (
    <div className="px-5 pt-5 space-y-5">
      {/* Header & Month Selector */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Analytics & Budgets
          </h1>
          <p className="text-xs text-slate-500">
            Cashflow & spending insights
            {fetching && data ? " · syncing..." : ""}
          </p>
        </div>

        <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-1">
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
            aria-label="Previous month"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold px-2 text-slate-800 dark:text-slate-200 min-w-[104px] text-center">
            {formatMonthLabel(month)}
          </span>
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
            aria-label="Next month"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Monthly KPI Summary */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 shadow-xs">
          <div className="flex items-center gap-1 text-rose-500">
            <TrendingDown className="w-3.5 h-3.5" />
            <span className="text-[11px] font-bold">Spent</span>
          </div>
          <p className="text-sm sm:text-base font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-1 truncate">
            {showSkeleton ? "..." : formatMYR(data?.monthlyTotals.spent ?? 0)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 shadow-xs">
          <div className="flex items-center gap-1 text-emerald-500">
            <TrendingUp className="w-3.5 h-3.5" />
            <span className="text-[11px] font-bold">Banked In</span>
          </div>
          <p className="text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1 truncate">
            {showSkeleton
              ? "..."
              : formatMYR(data?.monthlyTotals.bankedIn ?? 0)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
            Net Month
          </span>
          <p
            className={`text-sm sm:text-base font-extrabold tabular-nums mt-1 truncate ${
              (data?.monthlyTotals.net ?? 0) >= 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {showSkeleton
              ? "..."
              : formatMYR(data?.monthlyTotals.net ?? 0, { showSign: true })}
          </p>
        </div>
      </div>

      {/* Daily Cashflow Bar Chart */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Daily Cashflow
            </h2>
            <p className="text-[11px] text-slate-500">
              Spending vs. Bank-In (last {days} days)
            </p>
          </div>
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {([7, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors duration-150 cursor-pointer ${
                  days === d
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {d}D
              </button>
            ))}
          </div>
        </div>

        <div
          className={`h-56 w-full transition-opacity duration-150 ${
            fetching && data ? "opacity-75" : "opacity-100"
          }`}
        >
          {showSkeleton ? (
            <div className="h-full rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data?.dailyCashflow ?? []}
                margin={{ top: 8, right: 6, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#94a3b8"
                  strokeOpacity={0.2}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  interval={days === 30 ? 4 : 0}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(148, 163, 184, 0.12)" }}
                  contentStyle={{
                    borderRadius: 14,
                    border: "1px solid rgba(148,163,184,0.2)",
                    backgroundColor: "rgba(15, 23, 42, 0.94)",
                    color: "#f8fafc",
                    fontSize: 12,
                  }}
                  formatter={(value: number, name: string) => [
                    formatMYR(Number(value)),
                    name === "spent" ? "Spent" : "Banked In",
                  ]}
                />
                <Bar
                  dataKey="bankedIn"
                  name="bankedIn"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={22}
                  isAnimationActive={chartAnim}
                  animationDuration={240}
                />
                <Bar
                  dataKey="spent"
                  name="spent"
                  fill="#f43f5e"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={22}
                  isAnimationActive={chartAnim}
                  animationDuration={240}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="flex items-center justify-center gap-5 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            Banked In
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            Spent
          </span>
        </div>
      </section>

      {/* Spending by Category (Donut Chart) */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs space-y-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Spending by Category
          </h2>
          <p className="text-[11px] text-slate-500">
            Expenses breakdown for {formatMonthLabel(month)}
          </p>
        </div>

        {showSkeleton ? (
          <div className="h-48 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
        ) : !data || data.spendingByCategory.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-8">
            No expenses recorded for {formatMonthLabel(month)}.
          </p>
        ) : (
          <div
            className={`space-y-4 transition-opacity duration-150 ${
              fetching ? "opacity-75" : "opacity-100"
            }`}
          >
            <div className="relative h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.spendingByCategory}
                    dataKey="total"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={86}
                    paddingAngle={3}
                    isAnimationActive={chartAnim}
                    animationDuration={240}
                  >
                    {data.spendingByCategory.map((entry) => (
                      <Cell key={entry.categoryId} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: 14,
                      border: "none",
                      backgroundColor: "rgba(15, 23, 42, 0.94)",
                      color: "#f8fafc",
                      fontSize: 12,
                    }}
                    formatter={(value: number) => [formatMYR(Number(value)), "Spent"]}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[10px] font-bold uppercase text-slate-400">
                  Total
                </span>
                <span className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {formatMYR(data.monthlyTotals.spent)}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              {data.spendingByCategory.map((cat) => (
                <div
                  key={cat.categoryId}
                  className="flex items-center justify-between gap-3 py-1"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `${cat.color}20`,
                        color: cat.color,
                      }}
                    >
                      <DynamicIcon name={cat.icon} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        {cat.name}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {cat.percentage}% of spending
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                    {formatMYR(cat.total)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Monthly Budgets */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Monthly Budgets
            </h2>
            <p className="text-[11px] text-slate-500">
              Category spending limits for {formatMonthLabel(month)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => openBudgetForm()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition-colors duration-150 active:scale-95 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Set Budget
          </button>
        </div>

        {showSkeleton ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : !data || data.budgets.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <Target className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              No budgets set for {formatMonthLabel(month)}
            </p>
            <button
              type="button"
              onClick={() => openBudgetForm()}
              className="text-xs font-bold text-emerald-600 hover:underline cursor-pointer"
            >
              + Add your first category limit
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {data.budgets.map((b) => {
              const pct = b.amount > 0 ? (b.spent / b.amount) * 100 : 0;
              const cappedPct = Math.min(pct, 100);
              const remaining = b.amount - b.spent;
              const isOver = pct >= 100;
              const isWarn = pct >= 75 && pct < 100;

              const barColor = isOver
                ? "bg-rose-500"
                : isWarn
                ? "bg-amber-400"
                : "bg-emerald-500";

              return (
                <div
                  key={b.id}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openBudgetForm(b.categoryId, b.amount)}
                      className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                    >
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${b.category.color}20`,
                          color: b.category.color,
                        }}
                      >
                        <DynamicIcon
                          name={b.category.icon}
                          className="w-4 h-4"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {b.category.name}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {formatMYR(b.spent)} of {formatMYR(b.amount)}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-extrabold tabular-nums ${
                          isOver
                            ? "text-rose-600 dark:text-rose-400"
                            : isWarn
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {Math.round(pct)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteBudget(b.id)}
                        aria-label={`Remove ${b.category.name} budget`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors duration-150 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${barColor}`}
                      style={{ width: `${cappedPct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      className={`font-semibold ${
                        isOver
                          ? "text-rose-600 dark:text-rose-400"
                          : isWarn
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-slate-500"
                      }`}
                    >
                      {isOver
                        ? `Over budget by ${formatMYR(Math.abs(remaining))}`
                        : isWarn
                        ? `Approaching limit · ${formatMYR(remaining)} left`
                        : `${formatMYR(remaining)} remaining`}
                    </span>
                    <button
                      type="button"
                      onClick={() => openBudgetForm(b.categoryId, b.amount)}
                      className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline cursor-pointer"
                    >
                      Edit limit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Set Budget Modal */}
      {budgetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs animate-backdrop-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBudgetModalOpen(false);
          }}
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border-t sm:border border-slate-200 dark:border-slate-800 animate-slide-up pb-safe space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Set Monthly Budget ({formatMonthLabel(month)})
              </h3>
              <button
                type="button"
                onClick={() => setBudgetModalOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBudget} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Category
                </label>
                <select
                  value={budgetCategoryId}
                  onChange={(e) => setBudgetCategoryId(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-medium"
                >
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Monthly Limit (RM)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="1"
                  placeholder="e.g., 500.00"
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-lg font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>

              <button
                type="submit"
                disabled={savingBudget}
                className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-[transform,background-color] duration-150 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {savingBudget && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Budget Limit
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
