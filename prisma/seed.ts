import { PrismaClient } from "@prisma/client";
import { initializeNewUserData } from "../src/lib/defaults";
import { generateWebhookApiKey, hashPassword } from "../src/lib/auth";

const prisma = new PrismaClient();

async function main() {
  const demoEmail = process.env.SEED_USER_EMAIL?.trim().toLowerCase();
  const demoPassword = process.env.SEED_USER_PASSWORD;

  if (!demoEmail || !demoPassword) {
    console.log(
      "Skipping seed: new users are automatically initialized on sign up with default categories and an empty Cash account. Set SEED_USER_EMAIL and SEED_USER_PASSWORD to seed a user manually."
    );
    return;
  }

  const existing = await prisma.user.findUnique({
    where: { email: demoEmail },
  });
  if (existing) {
    console.log(`User ${demoEmail} already exists.`);
    return;
  }

  const passwordHash = await hashPassword(demoPassword);
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: demoEmail,
        name: "WallTe User",
        passwordHash,
        webhookApiKey: generateWebhookApiKey(),
      },
    });
    await initializeNewUserData(tx, user.id);
  });

  console.log(`Seeded fresh WallTe user: ${demoEmail}`);
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
