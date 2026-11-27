"use client";

import React from "react";
import {
  ArrowLeftRight,
  Banknote,
  Briefcase,
  Car,
  CircleHelp,
  Coffee,
  CreditCard,
  Film,
  Fuel,
  Gift,
  HeartPulse,
  Home,
  Landmark,
  PiggyBank,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Zap,
  type LucideProps,
} from "lucide-react";

const ICON_MAP: Record<string, React.ComponentType<LucideProps>> = {
  utensils: Utensils,
  car: Car,
  "shopping-cart": ShoppingCart,
  receipt: Receipt,
  "shopping-bag": ShoppingBag,
  "heart-pulse": HeartPulse,
  film: Film,
  briefcase: Briefcase,
  "trending-up": TrendingUp,
  "arrow-left-right": ArrowLeftRight,
  "circle-help": CircleHelp,
  landmark: Landmark,
  banknote: Banknote,
  "piggy-bank": PiggyBank,
  smartphone: Smartphone,
  wallet: Wallet,
  "credit-card": CreditCard,
  coffee: Coffee,
  home: Home,
  gift: Gift,
  zap: Zap,
  fuel: Fuel,
  sparkles: Sparkles,
  tag: Tag,
};

export const ACCOUNT_ICON_OPTIONS = [
  "landmark",
  "banknote",
  "piggy-bank",
  "smartphone",
  "wallet",
  "credit-card",
  "briefcase",
  "sparkles",
];

export const CATEGORY_ICON_OPTIONS = [
  "utensils",
  "coffee",
  "car",
  "fuel",
  "shopping-cart",
  "receipt",
  "shopping-bag",
  "heart-pulse",
  "film",
  "home",
  "gift",
  "zap",
  "briefcase",
  "trending-up",
  "arrow-left-right",
  "tag",
];

export const COLOR_SWATCHES = [
  "#10b981",
  "#eab308",
  "#3b82f6",
  "#2563eb",
  "#f97316",
  "#0ea5e9",
  "#22c55e",
  "#8b5cf6",
  "#ec4899",
  "#ef4444",
  "#14b8a6",
  "#6366f1",
  "#64748b",
];

export function DynamicIcon({
  name,
  className = "w-5 h-5",
  style,
}: {
  name?: string | null;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Component = (name && ICON_MAP[name]) || Tag;
  return <Component className={className} style={style} />;
}

export const AppIcon = DynamicIcon;
