export type TransactionType = "EXPENSE" | "INCOME" | "TRANSFER";

export interface AuthUserDTO {
  id: string;
  email: string;
  name: string | null;
  webhookApiKey: string;
}

export interface AccountDTO {
  id: string;
  name: string;
  type: string;
  balance: number;
  color: string;
  icon: string;
  isArchived: boolean;
  includeInTotal: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryDTO {
  id: string;
  name: string;
  type: string;
  icon: string;
  color: string;
  keywords: string;
}

export interface TransactionAccountSummary {
  id: string;
  name: string;
  color: string;
  icon: string;
  type: string;
}

export interface TransactionCategorySummary {
  id: string;
  name: string;
  color: string;
  icon: string;
  type: string;
}

export interface TransactionDTO {
  id: string;
  amount: number;
  type: TransactionType;
  merchant: string;
  note: string | null;
  date: string;
  source: string;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  account: TransactionAccountSummary;
  toAccount: TransactionAccountSummary | null;
  category: TransactionCategorySummary | null;
}

export interface DashboardData {
  totalBalance: number;
  accounts: AccountDTO[];
  today: {
    spent: number;
    bankedIn: number;
    net: number;
    transactionCount: number;
  };
  recentTransactions: TransactionDTO[];
}

export interface DailyCashflowPoint {
  date: string;
  label: string;
  spent: number;
  bankedIn: number;
}

export interface CategorySpendingPoint {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  total: number;
  percentage: number;
}

export interface BudgetItemDTO {
  id: string;
  categoryId: string;
  category: TransactionCategorySummary;
  amount: number;
  spent: number;
  month: string;
}

export interface AnalyticsData {
  month: string;
  days: number;
  dailyCashflow: DailyCashflowPoint[];
  spendingByCategory: CategorySpendingPoint[];
  monthlyTotals: {
    spent: number;
    bankedIn: number;
    net: number;
  };
  budgets: BudgetItemDTO[];
}
