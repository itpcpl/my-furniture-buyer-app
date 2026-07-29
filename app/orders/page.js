import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function OrdersPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const orders = await db.order.findMany({
    where: { userId: user.id },
    include: { items: { include: { product: true } } },
    orderBy: { createdAt: "desc" },
  });

  const orderTotal = (order) =>
    order.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

  const totalSpent = orders.reduce((sum, order) => sum + orderTotal(order), 0);
  const remaining = user.budget - totalSpent;

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-zinc-900">My Orders</h1>
        <p className="mt-1 text-sm text-zinc-500">
          {orders.length} order{orders.length === 1 ? "" : "s"} placed
        </p>
      </div>

      <div className="mb-8 grid grid-cols-3 gap-4 rounded-lg border border-zinc-200 bg-white p-4 text-sm">
        <div>
          <p className="text-zinc-500">Starting budget</p>
          <p className="mt-1 text-lg font-semibold text-zinc-900">
            ${user.budget.toFixed(2)}
          </p>
        </div>
        <div>
          <p className="text-zinc-500">Total spent</p>
          <p className="mt-1 text-lg font-semibold text-zinc-900">
            ${totalSpent.toFixed(2)}
          </p>
        </div>
        <div>
          <p className="text-zinc-500">Remaining</p>
          <p className="mt-1 text-lg font-semibold text-zinc-900">
            ${remaining.toFixed(2)}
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
              key={order.id}
              className="rounded-lg border border-zinc-200 bg-white p-4"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                <div>
                  <p className="text-sm font-medium text-zinc-900">
                    Order #{order.id}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {order.createdAt.toLocaleString()} · {order.status}
                  </p>
                </div>
                <p className="font-semibold text-zinc-900">
                  ${orderTotal(order).toFixed(2)}
                </p>
              </div>

              <ul className="mt-3 space-y-1 text-sm text-zinc-700">
                {order.items.map((item) => (
                  <li key={item.id} className="flex justify-between">
                    <span>
                      {item.quantity} × {item.product.name}
                    </span>
                    <span>${(item.quantity * item.unitPrice).toFixed(2)}</span>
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
