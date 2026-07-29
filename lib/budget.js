import { db } from "@/lib/db";

// Total already spent across all of a user's past orders.
export async function getSpentTotal(userId) {
  const items = await db.orderItem.findMany({
    where: { order: { userId } },
    select: { quantity: true, unitPrice: true },
  });

  return items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
}

// How much of the user's starting budget is left to spend.
export async function getRemainingBudget(user) {
  const spent = await getSpentTotal(user.id);
  return user.budget - spent;
}
