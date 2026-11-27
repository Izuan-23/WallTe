"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type {
  AccountDTO,
  AuthUserDTO,
  CategoryDTO,
  TransactionDTO,
  TransactionType,
} from "@/lib/types";

interface ToastMessage {
  id: number;
  text: string;
  tone: "success" | "error" | "info";
}

interface TransactionModalPreset {
  type?: TransactionType;
  accountId?: string;
}

interface AppContextValue {
  user: AuthUserDTO | null;
  authLoading: boolean;
  setUser: (user: AuthUserDTO | null) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  metaLoading: boolean;
  refreshKey: number;
  triggerRefresh: () => void;
  reloadMeta: () => Promise<void>;
  // Transaction Modal
  txModalOpen: boolean;
  editingTx: TransactionDTO | null;
  txPreset: TransactionModalPreset | null;
  openAddTxModal: (preset?: TransactionModalPreset) => void;
  openEditTxModal: (tx: TransactionDTO) => void;
  closeTxModal: () => void;
  // Account Modal
  accountModalOpen: boolean;
  editingAccount: AccountDTO | null;
  openAccountModal: (account?: AccountDTO | null) => void;
  closeAccountModal: () => void;
  // Theme
  theme: "light" | "dark";
  toggleTheme: () => void;
  // Toast
  toast: ToastMessage | null;
  showToast: (text: string, tone?: "success" | "error" | "info") => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const AUTH_ROUTES = ["/login", "/signup"];

export function AppProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isAuthPage = AUTH_ROUTES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );

  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [accounts, setAccounts] = useState<AccountDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [metaLoading, setMetaLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionDTO | null>(null);
  const [txPreset, setTxPreset] = useState<TransactionModalPreset | null>(null);

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountDTO | null>(null);

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    setTheme(isDark ? "dark" : "light");
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      try {
        localStorage.setItem("wallte-theme", next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const showToast = useCallback(
    (text: string, tone: "success" | "error" | "info" = "success") => {
      const id = Date.now();
      setToast({ id, text, tone });
      setTimeout(() => {
        setToast((current) => (current?.id === id ? null : current));
      }, 3200);
    },
    []
  );

  const refreshUser = useCallback(async () => {
    if (isAuthPage) {
      setAuthLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user ?? null);
      } else if (res.status === 401) {
        setUser(null);
        setAccounts([]);
        setCategories([]);
        router.replace("/login");
      }
    } catch (error) {
      console.error("Failed to fetch current user:", error);
    } finally {
      setAuthLoading(false);
    }
  }, [isAuthPage, router]);

  const reloadMeta = useCallback(async () => {
    if (isAuthPage) {
      setMetaLoading(false);
      return;
    }
    try {
      const [accRes, catRes] = await Promise.all([
        fetch("/api/accounts", { cache: "no-store" }),
        fetch("/api/categories", { cache: "no-store" }),
      ]);
      if (accRes.status === 401 || catRes.status === 401) {
        setUser(null);
        router.replace("/login");
        return;
      }
      if (accRes.ok) {
        const data = await accRes.json();
        setAccounts(data.accounts ?? []);
      }
      if (catRes.ok) {
        const data = await catRes.json();
        setCategories(data.categories ?? []);
      }
    } catch (error) {
      console.error("Failed to reload metadata:", error);
    } finally {
      setMetaLoading(false);
    }
  }, [isAuthPage, router]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    reloadMeta();
  }, [reloadMeta, refreshKey]);

  const triggerRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // still clear client state
    }
    setUser(null);
    setAccounts([]);
    setCategories([]);
    setTxModalOpen(false);
    setAccountModalOpen(false);
    showToast("Signed out", "info");
    router.replace("/login");
    router.refresh();
  }, [router, showToast]);

  const openAddTxModal = useCallback((preset?: TransactionModalPreset) => {
    setEditingTx(null);
    setTxPreset(preset ?? null);
    setTxModalOpen(true);
  }, []);

  const openEditTxModal = useCallback((tx: TransactionDTO) => {
    setTxPreset(null);
    setEditingTx(tx);
    setTxModalOpen(true);
  }, []);

  const closeTxModal = useCallback(() => {
    setTxModalOpen(false);
    setEditingTx(null);
    setTxPreset(null);
  }, []);

  const openAccountModal = useCallback((account?: AccountDTO | null) => {
    setEditingAccount(account ?? null);
    setAccountModalOpen(true);
  }, []);

  const closeAccountModal = useCallback(() => {
    setAccountModalOpen(false);
    setEditingAccount(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        setUser,
        refreshUser,
        logout,
        accounts,
        categories,
        metaLoading,
        refreshKey,
        triggerRefresh,
        reloadMeta,
        txModalOpen,
        editingTx,
        txPreset,
        openAddTxModal,
        openEditTxModal,
        closeTxModal,
        accountModalOpen,
        editingAccount,
        openAccountModal,
        closeAccountModal,
        theme,
        toggleTheme,
        toast,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
