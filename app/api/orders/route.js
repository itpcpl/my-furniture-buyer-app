import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  placeOrder,
  describeOrderError,
  TrainingApiError,
} from "@/lib/trainingApi";

export async function POST(request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Please log in to place an order." },
      { status: 401 }
    );
  }

  const { itemId, quantity } = await request.json();
  const qty = Number(quantity);

  if (!itemId || !Number.isInteger(qty) || qty < 1) {
    return NextResponse.json(
      { error: "Enter a valid quantity." },
      { status: 400 }
    );
  }

  try {
    const order = await placeOrder(session.userId, session.apiKey, [
      { item_id: itemId, quantity: qty },
    ]);
    return NextResponse.json({ ok: true, order });
  } catch (err) {
    if (err instanceof TrainingApiError) {
      return NextResponse.json(
        { error: describeOrderError(err, qty).message },
        { status: err.status }
      );
    }
    throw err;
  }
}
