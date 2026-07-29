import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getRemainingBudget } from "@/lib/budget";
import LogoutButton from "@/components/LogoutButton";

export default async function Nav() {
  const user = await getCurrentUser();
  const remaining = user ? await getRemainingBudget(user) : null;

  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
        <Link href="/" className="text-lg font-semibold text-zinc-900">
          Furniture Buyer
        </Link>

        {user ? (
          <div className="flex items-center gap-4 text-sm text-zinc-600">
            <span>
              {user.name} · ${remaining.toFixed(2)} left of ${user.budget.toFixed(2)}
            </span>
            <Link href="/orders" className="font-medium text-zinc-900 hover:underline">
              My Orders
            </Link>
            <LogoutButton />
          </div>
        ) : (
          <Link
            href="/login"
            className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800"
          >
            Log in
          </Link>
        )}
      </div>
    </header>
  );
}
