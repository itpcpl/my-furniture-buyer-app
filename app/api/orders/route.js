import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { placeOrder, TrainingApiError } from "@/lib/trainingApi";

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
        { error: friendlyErrorMessage(err) },
        { status: err.status }
      );
    }
    throw err;
  }
}

// The training API's raw error messages are accurate but not fit for
// display (blunt floats, or an internal "No product with item_id" string) —
// reword the two known cases into the same friendly style as the rest of
// the app. Anything else falls through to the API's own message.
function friendlyErrorMessage(err) {
  if (err.status === 404) {
    return "This item is no longer available.";
  }

  const match = err.message.match(
    /Balance ([\d.]+) is less than total price ([\d.]+)/
  );
  if (match) {
    const [, balance, total] = match;
    return (
      `Insufficient balance: this order costs $${Number(total).toFixed(2)}, ` +
      `but you only have $${Number(balance).toFixed(2)} left in your budget.`
    );
  }
  return err.message;
}
