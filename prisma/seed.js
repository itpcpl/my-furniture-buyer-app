const { PrismaClient } = require("../app/generated/prisma");
const bcrypt = require("bcryptjs");

const db = new PrismaClient();

// Product data now comes from the real catalogue — see scripts/import-catalog.js.
// This seed only sets up a demo login so there's something to sign in with.

async function main() {
  const passwordHash = await bcrypt.hash("password123", 10);

  await db.user.upsert({
    where: { email: "buyer@example.com" },
    update: {},
    create: {
      name: "Demo Buyer",
      email: "buyer@example.com",
      passwordHash,
      budget: 2000,
    },
  });

  console.log("Seeded demo user (buyer@example.com / password123).");
  console.log("Run `npm run import:catalog` to load the product catalogue.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
