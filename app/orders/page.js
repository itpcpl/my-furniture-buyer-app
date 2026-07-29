import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getUserOrders } from "@/lib/trainingApi";

export default async function OrdersPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const orders = await getUserOrders(user.user_id, user.apiKey);
  orders.sort((a, b) => (b.timestamp || "").localeCompare(a.timestamp || ""));

  const totalSpent = orders.reduce((sum, order) => sum + order.total_amount, 0);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-zinc-900">My Orders</h1>
        <p className="mt-1 text-sm text-zinc-500">
          {orders.length} order{orders.length === 1 ? "" : "s"} placed
        </p>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-4 rounded-lg border border-zinc-200 bg-white p-4 text-sm">
        <div>
          <p className="text-zinc-500">Current balance</p>
          <p className="mt-1 text-lg font-semibold text-zinc-900">
            ${user.balance.toFixed(2)}
          </p>
        </div>
        <div>
          <p className="text-zinc-500">Total spent</p>
          <p className="mt-1 text-lg font-semibold text-zinc-900">
            ${totalSpent.toFixed(2)}
          </p>
        </div>
      </div>

      {orders.length === 0 ? (
        <p className="text-sm text-zinc-500">
          You haven&apos;t placed any orders yet.{" "}
          <Link href="/" className="font-medium text-zinc-900 underline">
            Browse the catalogue
          </Link>
          .
        </p>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order.order_id}
              className="rounded-lg border border-zinc-200 bg-white p-4"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                <div>
                  <p className="text-sm font-medium text-zinc-900">
                    Order {order.order_id}
                  </p>
                  {order.timestamp && (
                    <p className="text-xs text-zinc-500">
                      {new Date(order.timestamp).toLocaleString()}
                    </p>
                  )}
                </div>
                <p className="font-semibold text-zinc-900">
                  ${order.total_amount.toFixed(2)}
                </p>
              </div>

              <ul className="mt-3 space-y-1 text-sm text-zinc-700">
                {order.items.map((item, index) => (
                  <li key={index} className="flex justify-between">
                    <span>
                      {item.quantity} × {item.product_name || item.product_id}
                    </span>
                    <span>${(item.quantity * item.unit_price).toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
