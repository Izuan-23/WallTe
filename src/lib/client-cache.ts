"use client";

import { getAccountDeltas, mergeDeltas } from "./balance";
import { getDayKey, roundMoney } from "./format";
import type {
  AccountDTO,
  AnalyticsData,
  DashboardData,
  TransactionDTO,
} from "./types";

export interface TransactionsListCacheEntry {
  transactions: TransactionDTO[];
  summary: {
    count: number;
    totalExpense: number;
    totalIncome: number;
    net: number;
  };
}

let dashboardCache: DashboardData | null = null;
const transactionsCache = new Map<string, TransactionsListCacheEntry>();
const analyticsCache = new Map<string, AnalyticsData>();

export function getCachedDashboard(): DashboardData | null {
  return dashboardCache;
}

export function setCachedDashboard(data: DashboardData): void {
  dashboardCache = data;
}

export function getCachedTransactions(
  key: string
): TransactionsListCacheEntry | null {
  return transactionsCache.get(key) ?? null;
}

export function setCachedTransactions(
  key: string,
  value: TransactionsListCacheEntry
): void {
  transactionsCache.set(key, value);
}

export function getCachedAnalytics(key: string): AnalyticsData | null {
  return analyticsCache.get(key) ?? null;
}

export function setCachedAnalytics(key: string, value: AnalyticsData): void {
  analyticsCache.set(key, value);
}

export function invalidateDerivedCaches(): void {
  transactionsCache.clear();
  analyticsCache.clear();
}

export function clearClientCache(): void {
  dashboardCache = null;
  transactionsCache.clear();
  analyticsCache.clear();
}

export function computeTotalBalance(accounts: AccountDTO[]): number {
  return roundMoney(
    accounts.reduce(
      (sum, acc) =>
        !acc.isArchived && acc.includeInTotal ? sum + acc.balance : sum,
      0
    )
  );
}

export function applyDeltasToAccounts(
  accounts: AccountDTO[],
  deltas: Map<string, number>
): AccountDTO[] {
  if (deltas.size === 0) return accounts;
  return accounts.map((acc) => {
    const delta = deltas.get(acc.id);
    if (!delta) return acc;
    return { ...acc, balance: roundMoney(acc.balance + delta) };
  });
}

export function applyOptimisticAccountSave(account: AccountDTO): void {
  if (!dashboardCache) return;
  const exists = dashboardCache.accounts.some((a) => a.id === account.id);
  const nextAccounts = exists
    ? dashboardCache.accounts.map((a) => (a.id === account.id ? account : a))
    : [...dashboardCache.accounts, account];

  dashboardCache = {
    ...dashboardCache,
    accounts: nextAccounts,
    totalBalance: computeTotalBalance(nextAccounts),
  };
}

export function applyOptimisticAccountDelete(accountId: string): void {
  if (!dashboardCache) return;
  const nextAccounts = dashboardCache.accounts.filter(
    (a) => a.id !== accountId
  );
  const nextRecent = dashboardCache.recentTransactions.filter(
    (tx) => tx.accountId !== accountId && tx.toAccountId !== accountId
  );

  dashboardCache = {
    ...dashboardCache,
    accounts: nextAccounts,
    totalBalance: computeTotalBalance(nextAccounts),
    recentTransactions: nextRecent,
  };
  invalidateDerivedCaches();
}

export function applyOptimisticTxSave(
  tx: TransactionDTO,
  prevTx?: TransactionDTO | null
): void {
  invalidateDerivedCaches();
  if (!dashboardCache) return;

  const reverseOld = prevTx ? getAccountDeltas(prevTx, -1) : new Map();
  const applyNew = getAccountDeltas(tx, 1);
  const netDeltas = mergeDeltas(reverseOld, applyNew);

  const nextAccounts = applyDeltasToAccounts(dashboardCache.accounts, netDeltas);

  const todayKey = getDayKey(new Date());
  let { spent, bankedIn, transactionCount } = dashboardCache.today;

  if (prevTx && getDayKey(prevTx.date) === todayKey) {
    transactionCount = Math.max(0, transactionCount - 1);
    if (prevTx.type === "EXPENSE") spent -= prevTx.amount;
    else if (prevTx.type === "INCOME") bankedIn -= prevTx.amount;
  }
  if (getDayKey(tx.date) === todayKey) {
    transactionCount += 1;
    if (tx.type === "EXPENSE") spent += tx.amount;
    else if (tx.type === "INCOME") bankedIn += tx.amount;
  }

  spent = roundMoney(spent);
  bankedIn = roundMoney(bankedIn);
  const net = roundMoney(bankedIn - spent);

  const withoutExisting = dashboardCache.recentTransactions.filter(
    (item) => item.id !== tx.id && (!prevTx || item.id !== prevTx.id)
  );
  const nextRecent = [tx, ...withoutExisting]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 25);

  dashboardCache = {
    ...dashboardCache,
    accounts: nextAccounts,
    totalBalance: computeTotalBalance(nextAccounts),
    today: { spent, bankedIn, net, transactionCount },
    recentTransactions: nextRecent,
  };
}

export function applyOptimisticTxDelete(tx: TransactionDTO): void {
  invalidateDerivedCaches();
  if (!dashboardCache) return;

  const reverseDeltas = getAccountDeltas(tx, -1);
  const nextAccounts = applyDeltasToAccounts(
    dashboardCache.accounts,
    reverseDeltas
  );

  const todayKey = getDayKey(new Date());
  let { spent, bankedIn, transactionCount } = dashboardCache.today;

  if (getDayKey(tx.date) === todayKey) {
    transactionCount = Math.max(0, transactionCount - 1);
    if (tx.type === "EXPENSE") spent = Math.max(0, spent - tx.amount);
    else if (tx.type === "INCOME") bankedIn = Math.max(0, bankedIn - tx.amount);
  }

  spent = roundMoney(spent);
  bankedIn = roundMoney(bankedIn);
  const net = roundMoney(bankedIn - spent);

  dashboardCache = {
    ...dashboardCache,
    accounts: nextAccounts,
    totalBalance: computeTotalBalance(nextAccounts),
    today: { spent, bankedIn, net, transactionCount },
    recentTransactions: dashboardCache.recentTransactions.filter(
      (item) => item.id !== tx.id
    ),
  };
}
