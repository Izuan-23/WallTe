"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  Loader2,
  StickyNote,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { DynamicIcon } from "@/lib/icons";
import { formatMYR, roundMoney, toLocalDateTimeInputValue } from "@/lib/format";
import type { TransactionDTO, TransactionType } from "@/lib/types";

const QUICK_AMOUNTS = [5, 10, 20, 50];

export function TransactionModal() {
  const {
    accounts,
    categories,
    txModalOpen,
    editingTx,
    txPreset,
    closeTxModal,
    optimisticSaveTransaction,
    optimisticDeleteTransaction,
    triggerRefresh,
    showToast,
  } = useApp();

  const [type, setType] = useState<TransactionType>("EXPENSE");
  const [amount, setAmount] = useState("");
  const [merchant, setMerchant] = useState("");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredCategories = useMemo(() => {
    if (type === "TRANSFER") {
      return categories.filter((c) => c.name.toLowerCase() === "transfer");
    }
    return categories.filter((c) => c.type === type || c.type === "BOTH");
  }, [categories, type]);

  useEffect(() => {
    if (!txModalOpen) return;
    setError(null);
    setConfirmDelete(false);

    if (editingTx) {
      setType(editingTx.type);
      setAmount(editingTx.amount.toFixed(2));
      setMerchant(editingTx.merchant);
      setAccountId(editingTx.accountId);
      setToAccountId(editingTx.toAccountId ?? "");
      setCategoryId(editingTx.categoryId ?? "");
      setDate(toLocalDateTimeInputValue(editingTx.date));
      setNote(editingTx.note ?? "");
    } else {
      const initialType = txPreset?.type ?? "EXPENSE";
      setType(initialType);
      setAmount("");
      setMerchant("");
      const defaultAcc =
        (txPreset?.accountId &&
          accounts.find((a) => a.id === txPreset.accountId)) ||
        accounts.find((a) => a.name.toLowerCase() === "mae") ||
        accounts[0];
      const secondAcc =
        accounts.find((a) => a.id !== defaultAcc?.id) || defaultAcc;
      setAccountId(defaultAcc?.id ?? "");
      setToAccountId(secondAcc?.id ?? "");
      setCategoryId("");
      setDate(toLocalDateTimeInputValue(new Date()));
      setNote("");
    }
  }, [txModalOpen, editingTx, txPreset, accounts]);

  useEffect(() => {
    if (
      type === "TRANSFER" &&
      accountId &&
      (!toAccountId || toAccountId === accountId)
    ) {
      const other = accounts.find((a) => a.id !== accountId);
      if (other) setToAccountId(other.id);
    }
  }, [type, accountId, toAccountId, accounts]);

  if (!txModalOpen) return null;

  const handleQuickAddAmount = (delta: number) => {
    const current = parseFloat(amount) || 0;
    const next = Math.round((current + delta) * 100) / 100;
    setAmount(next.toFixed(2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = roundMoney(parseFloat(amount));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Please enter an amount greater than RM 0.00");
      return;
    }

    const srcAcc = accounts.find((a) => a.id === accountId);
    if (!accountId || !srcAcc) {
      setError("Please select an account");
      return;
    }

    const destAcc =
      type === "TRANSFER"
        ? accounts.find((a) => a.id === toAccountId) ?? null
        : null;
    if (type === "TRANSFER") {
      if (!toAccountId || !destAcc || toAccountId === accountId) {
        setError("Choose a different destination account for transfer");
        return;
      }
    }

    const resolvedMerchant =
      merchant.trim() ||
      (type === "TRANSFER"
        ? "Account Transfer"
        : type === "INCOME"
        ? "Bank-In Deposit"
        : "Expense");
    const resolvedIsoDate = date
      ? new Date(date).toISOString()
      : new Date().toISOString();
    const resolvedNote = note.trim() || null;
    const selectedCategory = categoryId
      ? categories.find((c) => c.id === categoryId) ?? null
      : null;

    const prevTx = editingTx;
    const optimisticTx: TransactionDTO = {
      id: prevTx?.id ?? `temp-${Date.now()}`,
      amount: parsedAmount,
      type,
      merchant: resolvedMerchant,
      note: resolvedNote,
      date: resolvedIsoDate,
      source: prevTx?.source ?? "MANUAL",
      accountId,
      toAccountId: type === "TRANSFER" ? toAccountId : null,
      categoryId: categoryId || null,
      account: {
        id: srcAcc.id,
        name: srcAcc.name,
        color: srcAcc.color,
        icon: srcAcc.icon,
        type: srcAcc.type,
      },
      toAccount: destAcc
        ? {
            id: destAcc.id,
            name: destAcc.name,
            color: destAcc.color,
            icon: destAcc.icon,
            type: destAcc.type,
          }
        : null,
      category: selectedCategory
        ? {
            id: selectedCategory.id,
            name: selectedCategory.name,
            color: selectedCategory.color,
            icon: selectedCategory.icon,
            type: selectedCategory.type,
          }
        : null,
    };

    // Optimistically update balances & lists immediately and close modal
    optimisticSaveTransaction(optimisticTx, prevTx);
    closeTxModal();
    showToast(
      prevTx
        ? "Transaction updated & balances synced"
        : `${
            type === "EXPENSE"
              ? "Expense"
              : type === "INCOME"
              ? "Bank-In"
              : "Transfer"
          } of ${formatMYR(parsedAmount)} logged`,
      "success"
    );

    try {
      const payload = {
        type,
        amount: parsedAmount,
        merchant: resolvedMerchant,
        accountId,
        toAccountId: type === "TRANSFER" ? toAccountId : null,
        categoryId: categoryId || null,
        date: resolvedIsoDate,
        note: resolvedNote,
      };

      const url = prevTx
        ? `/api/transactions/${prevTx.id}`
        : "/api/transactions";
      const method = prevTx ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save transaction");
      }

      triggerRefresh();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Failed to save transaction — reverted",
        "error"
      );
      triggerRefresh();
    }
  };

  const handleDelete = async () => {
    if (!editingTx) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    const target = editingTx;
    setSaving(true);
    optimisticDeleteTransaction(target);
    closeTxModal();
    showToast("Transaction deleted & balance restored", "info");

    try {
      const res = await fetch(`/api/transactions/${target.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to delete");
      }
      triggerRefresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to delete — reverted",
        "error"
      );
      triggerRefresh();
    } finally {
      setSaving(false);
    }
  };

  const accentBg =
    type === "EXPENSE"
      ? "bg-rose-600 hover:bg-rose-500"
      : type === "INCOME"
      ? "bg-emerald-600 hover:bg-emerald-500"
      : "bg-indigo-600 hover:bg-indigo-500";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs animate-backdrop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeTxModal();
      }}
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200 dark:border-slate-800 animate-slide-up pb-safe">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 pt-4 pb-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {editingTx ? "Edit Transaction" : "New Transaction"}
          </h2>
          <button
            type="button"
            onClick={closeTxModal}
            aria-label="Close modal"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {/* Type Switcher */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80">
            {(
              [
                {
                  value: "EXPENSE",
                  label: "Expense",
                  icon: ArrowUpRight,
                  activeClass:
                    "bg-rose-600 text-white shadow-sm shadow-rose-600/25",
                },
                {
                  value: "INCOME",
                  label: "Bank-In",
                  icon: ArrowDownLeft,
                  activeClass:
                    "bg-emerald-600 text-white shadow-sm shadow-emerald-600/25",
                },
                {
                  value: "TRANSFER",
                  label: "Transfer",
                  icon: ArrowLeftRight,
                  activeClass:
                    "bg-indigo-600 text-white shadow-sm shadow-indigo-600/25",
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = type === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => {
                    setType(tab.value);
                    setCategoryId("");
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-colors duration-150 cursor-pointer ${
                    active
                      ? tab.activeClass
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Large Keypad-Friendly Amount Input */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 px-4 py-4">
            <label
              htmlFor="tx-amount"
              className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1"
            >
              Amount (MYR)
            </label>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-400 dark:text-slate-500">
                RM
              </span>
              <input
                id="tx-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                autoFocus={!editingTx}
                required
                className="w-full bg-transparent text-4xl font-extrabold tabular-nums tracking-tight text-slate-900 dark:text-white focus:outline-none placeholder:text-slate-300 dark:placeholder:text-slate-700"
              />
            </div>

            <div className="flex items-center gap-2 mt-3">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAddAmount(val)}
                  className="flex-1 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 active:scale-95 transition-[transform,border-color] duration-150 cursor-pointer"
                >
                  +{val}
                </button>
              ))}
            </div>
          </div>

          {/* Account Picker */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              {type === "TRANSFER" ? "From Account" : "Account"}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {accounts.map((acc) => {
                const selected = accountId === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setAccountId(acc.id)}
                    className={`flex items-center gap-2.5 p-2.5 rounded-2xl border text-left transition-colors duration-150 cursor-pointer ${
                      selected
                        ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 ring-1 ring-emerald-500"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `${acc.color}20`,
                        color: acc.color,
                      }}
                    >
                      <DynamicIcon name={acc.icon} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {acc.name}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums truncate">
                        {formatMYR(acc.balance)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Transfer Destination Account */}
          {type === "TRANSFER" && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                To Account
              </label>
              <div className="grid grid-cols-2 gap-2">
                {accounts
                  .filter((a) => a.id !== accountId)
                  .map((acc) => {
                    const selected = toAccountId === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setToAccountId(acc.id)}
                        className={`flex items-center gap-2.5 p-2.5 rounded-2xl border text-left transition-colors duration-150 cursor-pointer ${
                          selected
                            ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30 ring-1 ring-indigo-500"
                            : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                        }`}
                      >
                        <div
                          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: `${acc.color}20`,
                            color: acc.color,
                          }}
                        >
                          <DynamicIcon name={acc.icon} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {acc.name}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums truncate">
                            {formatMYR(acc.balance)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Category Picker */}
          {type !== "TRANSFER" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Category
                </label>
                {!categoryId && (
                  <span className="text-[11px] text-slate-400">
                    Leave unselected to auto-categorize
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {filteredCategories.map((cat) => {
                  const selected = categoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(selected ? "" : cat.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
                        selected
                          ? "border-transparent text-white shadow-sm"
                          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300"
                      }`}
                      style={
                        selected ? { backgroundColor: cat.color } : undefined
                      }
                    >
                      <DynamicIcon
                        name={cat.icon}
                        className="w-3.5 h-3.5"
                        style={!selected ? { color: cat.color } : undefined}
                      />
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Merchant / Title */}
          <div className="space-y-1.5">
            <label
              htmlFor="tx-merchant"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400"
            >
              <Store className="w-3.5 h-3.5" />
              Merchant / Title
            </label>
            <input
              id="tx-merchant"
              type="text"
              placeholder={
                type === "EXPENSE"
                  ? "e.g., Zus Coffee, Grab, Jaya Grocer"
                  : type === "INCOME"
                  ? "e.g., Monthly Salary, DuitNow Refund"
                  : "e.g., Top-up TNG eWallet"
              }
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
          </div>

          {/* Date & Time + Note */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="tx-date"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                <Calendar className="w-3.5 h-3.5" />
                Date & Time
              </label>
              <input
                id="tx-date"
                type="datetime-local"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="tx-note"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                <StickyNote className="w-3.5 h-3.5" />
                Note (Optional)
              </label>
              <input
                id="tx-note"
                type="text"
                placeholder="Add a short note..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900">
              {error}
            </p>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 pt-1">
            {editingTx && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className={`px-4 py-3.5 rounded-2xl text-sm font-bold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                  confirmDelete
                    ? "bg-rose-600 text-white"
                    : "bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100"
                }`}
              >
                <Trash2 className="w-4 h-4" />
                {confirmDelete ? "Confirm?" : "Delete"}
              </button>
            )}

            <button
              type="submit"
              disabled={saving}
              className={`flex-1 py-3.5 px-5 rounded-2xl text-sm font-bold text-white shadow-lg transition-[transform,background-color] duration-150 active:scale-[0.98] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer ${accentBg}`}
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingTx ? "Save Changes" : "Save Transaction"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
