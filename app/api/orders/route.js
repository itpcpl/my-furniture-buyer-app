import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// Thrown for problems the buyer should see as a message (not a server error).
class OrderError extends Error {}

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please log in to place an order." },
      { status: 401 }
    );
  }

  const { productId, quantity } = await request.json();
  const qty = Number(quantity);

  if (!productId || !Number.isInteger(qty) || qty < 1) {
    return NextResponse.json(
      { error: "Enter a valid quantity." },
      { status: 400 }
    );
  }

  try {
    const order = await db.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id: Number(productId) },
      });
      if (!product) {
        throw new OrderError("That product no longer exists.");
      }

      if (qty > product.stock) {
        throw new OrderError(
          product.stock === 0
            ? "That item is out of stock."
            : `Only ${product.stock} left in stock.`
        );
      }

      // Re-check the budget against live data, inside the transaction, so two
      // near-simultaneous orders can't both slip through past the limit.
      const pastItems = await tx.orderItem.findMany({
        where: { order: { userId: user.id } },
        select: { quantity: true, unitPrice: true },
      });
      const spent = pastItems.reduce(
        (sum, item) => sum + item.quantity * item.unitPrice,
        0
      );
      const remaining = user.budget - spent;
      const orderTotal = product.price * qty;

      if (orderTotal > remaining) {
        throw new OrderError(
          `This order costs $${orderTotal.toFixed(2)}, but you only have ` +
            `$${remaining.toFixed(2)} left in your budget.`
        );
      }

      const createdOrder = await tx.order.create({
        data: {
          userId: user.id,
          items: {
            create: [
              { productId: product.id, quantity: qty, unitPrice: product.price },
            ],
          },
        },
        include: { items: true },
      });

      await tx.product.update({
        where: { id: product.id },
        data: { stock: { decrement: qty } },
      });

      return createdOrder;
    });

    return NextResponse.json({ ok: true, order });
  } catch (err) {
    if (err instanceof OrderError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json(
      { error: "Something went wrong placing your order." },
      { status: 500 }
    );
  }
}
