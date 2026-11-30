"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CheckCircle2,
  AlertCircle,
  Home,
  Plus,
  ReceiptText,
  Settings,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { TransactionModal } from "./TransactionModal";
import { AccountModal } from "./AccountModal";

const AUTH_ROUTES = ["/login", "/signup"];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { openAddTxModal, toast } = useApp();

  const isAuthPage = AUTH_ROUTES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );

  const navItems = [
    { href: "/", label: "Home", icon: Home },
    { href: "/transactions", label: "History", icon: ReceiptText },
    { href: "/analytics", label: "Stats", icon: BarChart3 },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  const leftItems = navItems.slice(0, 2);
  const rightItems = navItems.slice(2, 4);

  return (
    <div className="min-h-screen bg-slate-100/80 dark:bg-slate-950 flex justify-center">
      {/* Mobile-first app frame */}
      <div className="w-full max-w-lg min-h-screen bg-slate-50 dark:bg-slate-950 sm:shadow-2xl sm:border-x sm:border-slate-200/80 dark:sm:border-slate-800/80 relative flex flex-col">
        {/* Global Toast */}
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-sm animate-slide-up">
            <div
              className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-lg text-sm font-medium border backdrop-blur-md ${
                toast.tone === "error"
                  ? "bg-rose-600 text-white border-rose-500"
                  : toast.tone === "info"
                  ? "bg-slate-900 text-white border-slate-700 dark:bg-slate-800"
                  : "bg-emerald-600 text-white border-emerald-500"
              }`}
            >
              {toast.tone === "error" ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">{toast.text}</span>
            </div>
          </div>
        )}

        {/* Main scrollable content */}
        <main className={isAuthPage ? "flex-1" : "flex-1 pb-28"}>
          {children}
        </main>

        {/* Fixed Bottom Navigation Bar + Global Modals (hidden on auth pages) */}
        {!isAuthPage && (
          <>
            <nav
              aria-label="Primary navigation"
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-t border-slate-200/90 dark:border-slate-800 pb-safe"
            >
              <div className="grid grid-cols-5 items-center h-16 px-2">
                {leftItems.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors ${
                        active
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300"
                      }`}
                    >
                      <Icon
                        className={`w-5 h-5 ${
                          active ? "stroke-[2.4]" : "stroke-[1.9]"
                        }`}
                      />
                      <span className="text-[11px] font-semibold tracking-tight">
                        {item.label}
                      </span>
                    </Link>
                  );
                })}

                {/* Center Floating "+" Action Button */}
                <div className="flex justify-center -mt-7">
                  <button
                    type="button"
                    onClick={() => openAddTxModal()}
                    aria-label="Add Transaction"
                    className="w-14 h-14 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/35 hover:from-emerald-400 hover:to-teal-500 active:scale-95 transition-transform duration-150 flex items-center justify-center ring-4 ring-white dark:ring-slate-900 cursor-pointer"
                  >
                    <Plus className="w-7 h-7 stroke-[2.6]" />
                  </button>
                </div>

                {rightItems.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors ${
                        active
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300"
                      }`}
                    >
                      <Icon
                        className={`w-5 h-5 ${
                          active ? "stroke-[2.4]" : "stroke-[1.9]"
                        }`}
                      />
                      <span className="text-[11px] font-semibold tracking-tight">
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </nav>

            <TransactionModal />
            <AccountModal />
          </>
        )}
      </div>
    </div>
  );
}
