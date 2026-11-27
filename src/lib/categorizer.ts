import { PrismaClient } from "@prisma/client";

type MinimalCategory = {
  id: string;
  name: string;
  type: string;
  keywords: string;
};

const FALLBACK_RULES: Array<{ categoryName: string; keywords: string[] }> = [
  {
    categoryName: "Food & Drinks",
    keywords: [
      "zus",
      "mamak",
      "kfc",
      "mcd",
      "mcdonald",
      "foodpanda",
      "grabfood",
      "kopitiam",
      "starbucks",
      "tealive",
      "chagee",
      "nasi",
      "coffee",
      "cafe",
      "restaurant",
      "bakery",
      "mixue",
      "familymart",
      "burger",
      "pizza",
    ],
  },
  {
    categoryName: "Transport",
    keywords: [
      "grab",
      "shell",
      "petronas",
      "petron",
      "caltex",
      "bhp",
      "toll",
      "parking",
      "mrt",
      "lrt",
      "rapidkl",
      "setel",
      "indrive",
      "airasia",
    ],
  },
  {
    categoryName: "Groceries",
    keywords: [
      "jaya grocer",
      "village grocer",
      "lotus",
      "mydin",
      "aeon",
      "speedmart",
      "kk mart",
      "7-eleven",
      "giant",
      "econsave",
      "cold storage",
    ],
  },
  {
    categoryName: "Bills & Utilities",
    keywords: [
      "tnb",
      "unifi",
      "maxis",
      "celcom",
      "digi",
      "u mobile",
      "air selangor",
      "netflix",
      "spotify",
      "icloud",
      "insurance",
      "takaful",
    ],
  },
  {
    categoryName: "Shopping",
    keywords: [
      "shopee",
      "lazada",
      "uniqlo",
      "mr diy",
      "ikea",
      "watsons",
      "guardian",
      "tiktok shop",
      "apple store",
      "machines",
    ],
  },
  {
    categoryName: "Salary / Allowance",
    keywords: ["salary", "gaji", "payroll", "allowance", "bonus"],
  },
  {
    categoryName: "Side Income",
    keywords: ["freelance", "dividend", "cashback", "refund", "duitnow"],
  },
];

export async function autoCategorize(
  prisma: PrismaClient,
  userId: string,
  merchant: string,
  note?: string | null,
  txType: "EXPENSE" | "INCOME" | "TRANSFER" = "EXPENSE"
): Promise<MinimalCategory | null> {
  const categories = await prisma.category.findMany({
    where: { userId },
    select: { id: true, name: true, type: true, keywords: true },
  });

  if (txType === "TRANSFER") {
    const transferCat = categories.find(
      (c) => c.name.toLowerCase() === "transfer"
    );
    if (transferCat) return transferCat;
  }

  const haystack = `${merchant || ""} ${note || ""}`.toLowerCase().trim();

  const eligible = categories.filter(
    (c) => c.type === txType || c.type === "BOTH"
  );

  let bestMatch: { category: MinimalCategory; keywordLen: number } | null = null;

  for (const cat of eligible) {
    if (!cat.keywords) continue;
    const kwList = cat.keywords
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);

    for (const kw of kwList) {
      if (haystack.includes(kw)) {
        if (!bestMatch || kw.length > bestMatch.keywordLen) {
          bestMatch = { category: cat, keywordLen: kw.length };
        }
      }
    }
  }

  if (bestMatch) return bestMatch.category;

  let fallbackBest: { category: MinimalCategory; keywordLen: number } | null =
    null;
  for (const rule of FALLBACK_RULES) {
    const targetCat = eligible.find(
      (c) => c.name.toLowerCase() === rule.categoryName.toLowerCase()
    );
    if (!targetCat) continue;
    for (const kw of rule.keywords) {
      if (haystack.includes(kw)) {
        if (!fallbackBest || kw.length > fallbackBest.keywordLen) {
          fallbackBest = { category: targetCat, keywordLen: kw.length };
        }
      }
    }
  }

  if (fallbackBest) return fallbackBest.category;

  const uncategorized = categories.find(
    (c) => c.name.toLowerCase() === "uncategorized"
  );
  if (uncategorized) return uncategorized;

  return prisma.category.create({
    data: {
      userId,
      name: "Uncategorized",
      type: "BOTH",
      icon: "circle-help",
      color: "#64748b",
      keywords: "",
    },
    select: { id: true, name: true, type: true, keywords: true },
  });
}
