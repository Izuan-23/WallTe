"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Trash2, X } from "lucide-react";
import { useApp } from "./AppProvider";
import {
  ACCOUNT_ICON_OPTIONS,
  COLOR_SWATCHES,
  DynamicIcon,
} from "@/lib/icons";
import type { AccountDTO } from "@/lib/types";

const ACCOUNT_TYPES = [
  { value: "BANK", label: "Bank" },
  { value: "EWALLET", label: "eWallet" },
  { value: "CASH", label: "Cash" },
  { value: "SAVINGS", label: "Savings" },
  { value: "CREDIT", label: "Card" },
];

export function AccountModal() {
  const {
    accounts,
    accountModalOpen,
    editingAccount,
    closeAccountModal,
    optimisticSaveAccount,
    optimisticDeleteAccount,
    triggerRefresh,
    showToast,
  } = useApp();

  const [name, setName] = useState("");
  const [type, setType] = useState("BANK");
  const [balance, setBalance] = useState("0.00");
  const [color, setColor] = useState("#10b981");
  const [icon, setIcon] = useState("landmark");
  const [includeInTotal, setIncludeInTotal] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accountModalOpen) return;
    setError(null);
    setConfirmDelete(false);
    if (editingAccount) {
      setName(editingAccount.name);
      setType(editingAccount.type);
      setBalance(editingAccount.balance.toFixed(2));
      setColor(editingAccount.color);
      setIcon(editingAccount.icon);
      setIncludeInTotal(editingAccount.includeInTotal ?? true);
    } else {
      setName("");
      setType("BANK");
      setBalance("0.00");
      setColor("#10b981");
      setIcon("landmark");
      setIncludeInTotal(true);
    }
  }, [accountModalOpen, editingAccount]);

  if (!accountModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Account name is required");
      return;
    }

    const parsedBal = parseFloat(balance || "0");
    if (!Number.isFinite(parsedBal)) {
      setError("Please enter a valid balance");
      return;
    }

    const prevEditing = editingAccount;
    const optimisticAccount: AccountDTO = {
      id: prevEditing?.id ?? `temp-${Date.now()}`,
      name: trimmedName,
      type,
      balance: Math.round((parsedBal + Number.EPSILON) * 100) / 100,
      color,
      icon,
      isArchived: prevEditing?.isArchived ?? false,
      includeInTotal,
    };

    // Optimistically update UI & close modal immediately
    optimisticSaveAccount(optimisticAccount);
    closeAccountModal();
    showToast(
      prevEditing
        ? `Updated "${trimmedName}"`
        : `Added account "${trimmedName}"`,
      "success"
    );

    try {
      const url = prevEditing
        ? `/api/accounts/${prevEditing.id}`
        : "/api/accounts";
      const method = prevEditing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          type,
          balance: parsedBal,
          color,
          icon,
          includeInTotal,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save account");

      if (data.account) {
        optimisticSaveAccount(data.account);
      }
      triggerRefresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to save account — reverted",
        "error"
      );
      triggerRefresh();
    }
  };

  const handleDelete = async () => {
    if (!editingAccount) return;
    if (accounts.length <= 1) {
      setError("You must keep at least one active account");
      return;
    }
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    const target = editingAccount;
    setSaving(true);
    optimisticDeleteAccount(target.id);
    closeAccountModal();
    showToast(`Deleted "${target.name}"`, "info");

    try {
      const res = await fetch(`/api/accounts/${target.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete account");
      triggerRefresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to delete account — reverted",
        "error"
      );
      triggerRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs animate-backdrop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAccountModal();
      }}
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200 dark:border-slate-800 animate-slide-up pb-safe">
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {editingAccount ? "Edit Account" : "Add Account"}
          </h2>
          <button
            type="button"
            onClick={closeAccountModal}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Account Name
            </label>
            <input
              type="text"
              placeholder="e.g., MAE, GXBank, CIMB, Boost"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Account Type
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {ACCOUNT_TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setType(t.value)}
                  className={`py-2 rounded-xl text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
                    type === t.value
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {editingAccount ? "Current Balance (RM)" : "Starting Balance (RM)"}
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-lg font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Icon
            </label>
            <div className="flex gap-2 flex-wrap">
              {ACCOUNT_ICON_OPTIONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setIcon(ic)}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-colors duration-150 cursor-pointer ${
                    icon === ic
                      ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600"
                      : "border-slate-200 dark:border-slate-800 text-slate-500"
                  }`}
                >
                  <DynamicIcon name={ic} className="w-5 h-5" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Color
            </label>
            <div className="flex gap-2 flex-wrap">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  className={`w-7 h-7 rounded-full transition-transform duration-150 cursor-pointer ${
                    color === swatch
                      ? "scale-125 ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900"
                      : ""
                  }`}
                  style={{ backgroundColor: swatch }}
                  aria-label={`Select color ${swatch}`}
                />
              ))}
            </div>
          </div>

          {/* Include in Total Balance toggle */}
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Include in total balance
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {includeInTotal
                  ? "This balance counts toward your Total Balance."
                  : "Still shown in your accounts, but left out of Total Balance."}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={includeInTotal}
              aria-label="Include in total balance"
              onClick={() => setIncludeInTotal((v) => !v)}
              className={`relative shrink-0 w-12 h-7 rounded-full transition-colors duration-150 cursor-pointer ${
                includeInTotal
                  ? "bg-emerald-600"
                  : "bg-slate-300 dark:bg-slate-700"
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                  includeInTotal ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-600 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 rounded-xl">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2.5 pt-2">
            {editingAccount && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className={`px-4 py-3 rounded-2xl text-sm font-bold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                  confirmDelete
                    ? "bg-rose-600 text-white"
                    : "bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                }`}
              >
                <Trash2 className="w-4 h-4" />
                {confirmDelete ? "Confirm?" : "Delete"}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold shadow-md flex items-center justify-center gap-2 transition-[transform,background-color] duration-150 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingAccount ? "Save Account" : "Create Account"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
