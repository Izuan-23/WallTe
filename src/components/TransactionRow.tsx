"use client";

import React from "react";
import { ArrowRight, Zap } from "lucide-react";
import { DynamicIcon } from "@/lib/icons";
import { formatMYR, formatTime } from "@/lib/format";
import type { TransactionDTO } from "@/lib/types";

interface TransactionRowProps {
  transaction: TransactionDTO;
  onClick?: (tx: TransactionDTO) => void;
}

export const TransactionRow = React.memo(function TransactionRow({
  transaction,
  onClick,
}: TransactionRowProps) {
  const isExpense = transaction.type === "EXPENSE";
  const isIncome = transaction.type === "INCOME";
  const isTransfer = transaction.type === "TRANSFER";

  const iconBg = isTransfer
    ? "#6366f1"
    : transaction.category?.color ?? "#64748b";
  const iconName = isTransfer
    ? "arrow-left-right"
    : transaction.category?.icon ?? "circle-help";

  const amountColor = isExpense
    ? "text-rose-600 dark:text-rose-400"
    : isIncome
    ? "text-emerald-600 dark:text-emerald-400"
    : "text-indigo-600 dark:text-indigo-400";

  const formattedAmount = isExpense
    ? `-${formatMYR(transaction.amount)}`
    : isIncome
    ? `+${formatMYR(transaction.amount)}`
    : formatMYR(transaction.amount);

  return (
    <button
      type="button"
      onClick={() => onClick?.(transaction)}
      className="tx-row-item w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50/90 dark:hover:bg-slate-800/60 active:bg-slate-100 dark:active:bg-slate-800 transition-colors duration-150 cursor-pointer"
    >
      {/* Category Icon Circle */}
      <div
        className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs"
        style={{
          backgroundColor: `${iconBg}18`,
          color: iconBg,
        }}
      >
        <DynamicIcon name={iconName} className="w-5 h-5" />
      </div>

      {/* Merchant & Badges */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {transaction.merchant}
          </p>
          {transaction.source === "WEBHOOK" && (
            <span
              title="Auto-logged via iPhone Webhook"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0"
            >
              <Zap className="w-2.5 h-2.5 fill-current" />
              Auto
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: transaction.account.color }}
            />
            {transaction.account.name}
            {isTransfer && transaction.toAccount && (
              <>
                <ArrowRight className="w-2.5 h-2.5 text-slate-400" />
                <span>{transaction.toAccount.name}</span>
              </>
            )}
          </span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            {transaction.category?.name ?? "Uncategorized"} ·{" "}
            {formatTime(transaction.date)}
          </span>
        </div>

        {transaction.note && (
          <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
            {transaction.note}
          </p>
        )}
      </div>

      {/* Amount */}
      <div className="text-right shrink-0 pl-2">
        <p className={`text-sm font-bold tabular-nums ${amountColor}`}>
          {formattedAmount}
        </p>
      </div>
    </button>
  );
});
