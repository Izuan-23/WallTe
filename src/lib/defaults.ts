import type { Prisma } from "@prisma/client";

export const DEFAULT_CATEGORIES = [
  {
    name: "Food & Drinks",
    type: "EXPENSE",
    icon: "utensils",
    color: "#f97316",
    keywords:
      "zus,mamak,kfc,mcd,mcdonald,foodpanda,grabfood,kopitiam,starbucks,tealive,chagee,nasi,pelita,secret recipe,oldtown,burger,cafe,coffee,restaurant,bakery,mixue,familymart,subway,pizza,domino",
  },
  {
    name: "Transport",
    type: "EXPENSE",
    icon: "car",
    color: "#0ea5e9",
    keywords:
      "grab,shell,petronas,petron,caltex,bhp,tng,touch n go,toll,parking,mrt,lrt,ktm,rapidkl,setel,airasia,mas,indrive,maxim,workshop,car wash",
  },
  {
    name: "Groceries",
    type: "EXPENSE",
    icon: "shopping-cart",
    color: "#22c55e",
    keywords:
      "jaya grocer,village grocer,lotus,mydin,aeon,99 speedmart,speedmart,kk mart,7-eleven,7eleven,giant,econsave,cold storage,bens independent,mercato,nskmart,pasar",
  },
  {
    name: "Bills & Utilities",
    type: "EXPENSE",
    icon: "receipt",
    color: "#8b5cf6",
    keywords:
      "tnb,tenaga,unifi,tm,maxis,celcom,digi,u mobile,indah water,syabas,air selangor,astro,netflix,spotify,icloud,apple.com,google one,insurance,takaful,rent,sewa",
  },
  {
    name: "Shopping",
    type: "EXPENSE",
    icon: "shopping-bag",
    color: "#ec4899",
    keywords:
      "shopee,lazada,uniqlo,padini,mr diy,mr.diy,ikea,decathlon,watsons,guardian,sephora,nike,adidas,apple store,machines,harvey norman,tiktok shop,zalora",
  },
  {
    name: "Health",
    type: "EXPENSE",
    icon: "heart-pulse",
    color: "#ef4444",
    keywords:
      "klinik,clinic,hospital,pharmacy,farmasi,big pharmacy,caring,alpro,dental,dentist,gym,fitness",
  },
  {
    name: "Entertainment",
    type: "EXPENSE",
    icon: "film",
    color: "#a855f7",
    keywords:
      "gsc,tgv,cinema,wayang,steam,playstation,nintendo,karaoke,bowling,concert,ticket",
  },
  {
    name: "Salary / Allowance",
    type: "INCOME",
    icon: "briefcase",
    color: "#10b981",
    keywords: "salary,gaji,payroll,allowance,bonus,commission,stipend",
  },
  {
    name: "Side Income",
    type: "INCOME",
    icon: "trending-up",
    color: "#14b8a6",
    keywords:
      "freelance,dividend,asb,tabung haji,interest,cashback,refund,duitnow,reimbursement,sales",
  },
  {
    name: "Transfer",
    type: "BOTH",
    icon: "arrow-left-right",
    color: "#6366f1",
    keywords: "transfer,topup,top-up,reload,savings,move",
  },
  {
    name: "Uncategorized",
    type: "BOTH",
    icon: "circle-help",
    color: "#64748b",
    keywords: "",
  },
] as const;

/**
 * Starts a newly signed-up user completely fresh:
 * - Default Expense / Income / Transfer categories (with Malaysian auto-categorizer keywords)
 * - One clean empty "Cash" account with RM 0.00 balance
 * - Zero demo transactions and zero demo budgets
 */
export async function initializeNewUserData(
  tx: Prisma.TransactionClient,
  userId: string
): Promise<void> {
  await tx.category.createMany({
    data: DEFAULT_CATEGORIES.map((cat) => ({
      userId,
      name: cat.name,
      type: cat.type,
      icon: cat.icon,
      color: cat.color,
      keywords: cat.keywords,
    })),
    skipDuplicates: true,
  });

  await tx.account.create({
    data: {
      userId,
      name: "Cash",
      type: "CASH",
      balance: 0,
      color: "#10b981",
      icon: "banknote",
    },
  });
}
