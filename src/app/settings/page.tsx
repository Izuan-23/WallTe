"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  LogOut,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  Webhook,
  X,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import {
  CATEGORY_ICON_OPTIONS,
  COLOR_SWATCHES,
  DynamicIcon,
} from "@/lib/icons";
import { formatMYR } from "@/lib/format";
import type { CategoryDTO } from "@/lib/types";

interface ParsedCsvRow {
  date: string;
  merchant: string;
  amount: string;
  type: string;
  accountName: string;
  note: string;
}

const SAMPLE_CSV = `date,merchant,amount,type,account,note
2026-11-26,Zus Coffee KLCC,13.50,EXPENSE,Cash,Iced Latte
2026-11-26,GrabCar to Office,19.00,EXPENSE,Cash,Morning commute
2026-11-25,Jaya Grocer,78.40,EXPENSE,Cash,Weekly groceries
2026-11-25,DuitNow Cashback,25.00,INCOME,Cash,Cashback reward`;

function parseCsvText(raw: string): ParsedCsvRow[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const startIdx =
    lines[0].toLowerCase().includes("merchant") ||
    lines[0].toLowerCase().includes("amount")
      ? 1
      : 0;

  const rows: ParsedCsvRow[] = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cols: string[] = [];
    let current = "";
    let inQuotes = false;
    for (const ch of lines[i]) {
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        cols.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    cols.push(current.trim());

    if (cols.length < 2) continue;

    if (cols.length === 2) {
      rows.push({
        date: new Date().toISOString().slice(0, 10),
        merchant: cols[0],
        amount: cols[1],
        type: "EXPENSE",
        accountName: "",
        note: "",
      });
    } else {
      rows.push({
        date: cols[0] || new Date().toISOString().slice(0, 10),
        merchant: cols[1] || "",
        amount: cols[2] || "",
        type: (cols[3] || "EXPENSE").toUpperCase(),
        accountName: cols[4] || "",
        note: cols[5] || "",
      });
    }
  }
  return rows.filter((r) => r.merchant && r.amount);
}

export default function SettingsPage() {
  const {
    user,
    setUser,
    logout,
    accounts,
    categories,
    openAccountModal,
    triggerRefresh,
    theme,
    toggleTheme,
    showToast,
  } = useApp();

  const [origin, setOrigin] = useState("http://localhost:3000");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [revealKey, setRevealKey] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Category Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryDTO | null>(null);
  const [catName, setCatName] = useState("");
  const [catType, setCatType] = useState("EXPENSE");
  const [catIcon, setCatIcon] = useState("utensils");
  const [catColor, setCatColor] = useState("#f97316");
  const [catKeywords, setCatKeywords] = useState("");
  const [savingCat, setSavingCat] = useState(false);

  // CSV Import State
  const [csvText, setCsvText] = useState("");
  const [defaultAccountId, setDefaultAccountId] = useState("");
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (!defaultAccountId && accounts.length > 0) {
      const mae = accounts.find((a) => a.name.toLowerCase() === "mae");
      setDefaultAccountId(mae?.id ?? accounts[0].id);
    }
  }, [accounts, defaultAccountId]);

  const webhookUrl = `${origin}/api/webhook/transaction`;
  const samplePayload = JSON.stringify(
    {
      amount: 12.5,
      merchant: "Zus Coffee",
      type: "EXPENSE",
      accountName: accounts[0]?.name || "MAE",
      note: "Auto-logged via Apple Pay",
    },
    null,
    2
  );

  const copyToClipboard = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast(`${label} copied to clipboard`, "success");
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      showToast("Copy failed — select and copy manually", "error");
    }
  };

  const handleRegenerateKey = async () => {
    setRotatingKey(true);
    try {
      const res = await fetch("/api/auth/webhook-key", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to regenerate key");
      setUser(data.user);
      showToast("New personal webhook API key generated", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to regenerate key",
        "error"
      );
    } finally {
      setRotatingKey(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await logout();
  };

  const openCategoryModal = (cat?: CategoryDTO) => {
    if (cat) {
      setEditingCat(cat);
      setCatName(cat.name);
      setCatType(cat.type);
      setCatIcon(cat.icon);
      setCatColor(cat.color);
      setCatKeywords(cat.keywords);
    } else {
      setEditingCat(null);
      setCatName("");
      setCatType("EXPENSE");
      setCatIcon("tag");
      setCatColor("#10b981");
      setCatKeywords("");
    }
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setSavingCat(true);
    try {
      const url = editingCat
        ? `/api/categories/${editingCat.id}`
        : "/api/categories";
      const method = editingCat ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catName.trim(),
          type: catType,
          icon: catIcon,
          color: catColor,
          keywords: catKeywords.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save category");
      showToast(
        editingCat ? `Updated "${catName.trim()}"` : `Added "${catName.trim()}"`,
        "success"
      );
      setCatModalOpen(false);
      triggerRefresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to save category",
        "error"
      );
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (cat: CategoryDTO) => {
    try {
      const res = await fetch(`/api/categories/${cat.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete category");
      showToast(`Deleted "${cat.name}"`, "info");
      triggerRefresh();
    } catch {
      showToast("Failed to delete category", "error");
    }
  };

  const parsedRows = useMemo(() => parseCsvText(csvText), [csvText]);

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async () => {
    if (parsedRows.length === 0) {
      showToast("Paste or upload valid CSV rows first", "error");
      return;
    }
    setImporting(true);
    try {
      const res = await fetch("/api/transactions/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultAccountId,
          rows: parsedRows,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Import failed");
      showToast(
        `Imported ${json.importedCount} transaction(s) & updated balances`,
        "success"
      );
      setCsvText("");
      triggerRefresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "CSV import failed",
        "error"
      );
    } finally {
      setImporting(false);
    }
  };

  const initials = (user?.name || user?.email || "W")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="px-5 pt-5 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Settings & Import
          </h1>
          <p className="text-xs text-slate-500">
            Profile, accounts, Shortcuts webhook & CSV
          </p>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          {theme === "dark" ? (
            <>
              <Sun className="w-4 h-4 text-amber-400" />
              Light
            </>
          ) : (
            <>
              <Moon className="w-4 h-4" />
              Dark
            </>
          )}
        </button>
      </div>

      {/* User Profile & Sign Out Card */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0 shadow-sm">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {user?.name || "WallTe Member"}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {user?.email || "Loading account..."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/80 text-xs font-bold shrink-0 transition-colors cursor-pointer disabled:opacity-60"
        >
          {signingOut ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <LogOut className="w-3.5 h-3.5" />
          )}
          Sign Out
        </button>
      </section>

      {/* iPhone & MAE Webhook Setup Card */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Webhook className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                iPhone Shortcuts Webhook
              </h2>
              <p className="text-[11px] text-slate-500">
                Auto-log Apple Pay & MAE payments to your account
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
            <Smartphone className="w-3 h-3" />
            iOS Ready
          </span>
        </div>

        {/* Endpoint URL */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            POST Endpoint URL
          </label>
          <div className="flex items-center gap-2">
            <code className="flex-1 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-x-auto no-scrollbar">
              {webhookUrl}
            </code>
            <button
              type="button"
              onClick={() => copyToClipboard(webhookUrl, "url", "Webhook URL")}
              className="px-3 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
            >
              {copiedKey === "url" ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              Copy
            </button>
          </div>
        </div>

        {/* Personal x-api-key */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <KeyRound className="w-3 h-3" />
              Your Personal x-api-key Header
            </label>
            <button
              type="button"
              onClick={handleRegenerateKey}
              disabled={rotatingKey}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-emerald-600 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3 h-3 ${rotatingKey ? "animate-spin" : ""}`}
              />
              Regenerate
            </button>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-x-auto no-scrollbar">
              {user?.webhookApiKey
                ? revealKey
                  ? user.webhookApiKey
                  : `${user.webhookApiKey.slice(0, 7)}••••••••••••••••••••`
                : "Loading..."}
            </code>
            <button
              type="button"
              onClick={() => setRevealKey((v) => !v)}
              aria-label={revealKey ? "Hide API key" : "Reveal API key"}
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {revealKey ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              disabled={!user?.webhookApiKey}
              onClick={() =>
                user?.webhookApiKey &&
                copyToClipboard(user.webhookApiKey, "key", "Personal API key")
              }
              className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
            >
              {copiedKey === "key" ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              Copy
            </button>
          </div>
        </div>

        {/* Sample JSON Payload */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Sample JSON Payload
            </label>
            <button
              type="button"
              onClick={() =>
                copyToClipboard(samplePayload, "json", "Sample JSON")
              }
              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {copiedKey === "json" ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              Copy JSON
            </button>
          </div>
          <pre className="p-3.5 rounded-2xl bg-slate-900 text-emerald-300 text-xs font-mono overflow-x-auto leading-relaxed">
            {samplePayload}
          </pre>
        </div>
      </section>

      {/* CSV / Manual Batch Import */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                CSV / Batch Statement Import
              </h2>
              <p className="text-[11px] text-slate-500">
                Upload bank CSV or paste lines — auto-categorized
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCsvText(SAMPLE_CSV)}
            className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
          >
            Load Sample
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Default Account (if CSV omits account)
            </label>
            <select
              value={defaultAccountId}
              onChange={(e) => setDefaultAccountId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({formatMYR(acc.balance)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Upload .csv File
            </label>
            <label className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center justify-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Choose CSV File
              <input
                type="file"
                accept=".csv,text/csv,text/plain"
                onChange={handleCsvFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-semibold text-slate-500">
            CSV Columns:{" "}
            <code className="font-mono">
              date,merchant,amount,type,account,note
            </code>
          </label>
          <textarea
            rows={4}
            placeholder="2026-11-26,Zus Coffee,12.50,EXPENSE,Cash,Coffee"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          />
        </div>

        {parsedRows.length > 0 && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Preview ({parsedRows.length} row{parsedRows.length === 1 ? "" : "s"}{" "}
              ready)
            </p>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {parsedRows.slice(0, 6).map((row, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between text-xs py-1 border-b border-slate-200/60 dark:border-slate-800 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {row.merchant}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {row.date} · {row.type}{" "}
                      {row.accountName ? `· ${row.accountName}` : ""}
                    </p>
                  </div>
                  <span
                    className={`font-bold tabular-nums shrink-0 ${
                      row.type === "INCOME"
                        ? "text-emerald-600"
                        : "text-rose-600"
                    }`}
                  >
                    RM {row.amount}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleImportCsv}
          disabled={importing || parsedRows.length === 0}
          className="w-full py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {importing && <Loader2 className="w-4 h-4 animate-spin" />}
          Import {parsedRows.length > 0 ? `${parsedRows.length} ` : ""}
          Transactions
        </button>
      </section>

      {/* Manage Accounts */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Manage Accounts
            </h2>
            <p className="text-[11px] text-slate-500">
              Tap an account to adjust balance, color, or icon
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAccountModal(null)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {accounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              onClick={() => openAccountModal(acc)}
              className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:opacity-80 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: `${acc.color}20`,
                    color: acc.color,
                  }}
                >
                  <DynamicIcon name={acc.icon} className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {acc.name}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {acc.type}
                    {!acc.includeInTotal && (
                      <span className="ml-1.5 font-semibold px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400">
                        Not in total
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {formatMYR(acc.balance)}
                </span>
                <Pencil className="w-3.5 h-3.5 text-slate-400" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Manage Categories & Auto-Categorizer Keywords */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Categories & Auto-Tagging
            </h2>
            <p className="text-[11px] text-slate-500">
              Custom categories & webhook keyword matching rules
            </p>
          </div>
          <button
            type="button"
            onClick={() => openCategoryModal()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="py-2.5 flex items-center justify-between gap-3"
            >
              <button
                type="button"
                onClick={() => openCategoryModal(cat)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: `${cat.color}20`,
                    color: cat.color,
                  }}
                >
                  <DynamicIcon name={cat.icon} className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {cat.name}
                    </p>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                      {cat.type}
                    </span>
                  </div>
                  {cat.keywords && (
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      Keywords: {cat.keywords}
                    </p>
                  )}
                </div>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openCategoryModal(cat)}
                  aria-label={`Edit ${cat.name}`}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                {cat.name !== "Uncategorized" && cat.name !== "Transfer" && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat)}
                    aria-label={`Delete ${cat.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Category Modal */}
      {catModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs animate-backdrop-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCatModalOpen(false);
          }}
        >
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border-t sm:border border-slate-200 dark:border-slate-800 animate-slide-up pb-safe space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingCat ? "Edit Category" : "New Category"}
              </h3>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Category Name
                </label>
                <input
                  type="text"
                  placeholder="e.g., Subscriptions, Family, Travel"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Applies To
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {["EXPENSE", "INCOME", "BOTH"].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setCatType(t)}
                      className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        catType === t
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "border-slate-200 dark:border-slate-800 text-slate-500"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Auto-Categorize Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  placeholder="e.g., zus,mamak,kfc,foodpanda"
                  value={catKeywords}
                  onChange={(e) => setCatKeywords(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Icon
                </label>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_ICON_OPTIONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setCatIcon(ic)}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center border cursor-pointer ${
                        catIcon === ic
                          ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600"
                          : "border-slate-200 dark:border-slate-800 text-slate-500"
                      }`}
                    >
                      <DynamicIcon name={ic} className="w-4 h-4" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Color
                </label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setCatColor(swatch)}
                      className={`w-7 h-7 rounded-full cursor-pointer ${
                        catColor === swatch
                          ? "scale-125 ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900"
                          : ""
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={savingCat}
                className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-[transform,background-color] duration-150 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
              >
                {savingCat && <Loader2 className="w-4 h-4 animate-spin" />}
                {editingCat ? "Save Category" : "Create Category"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
