import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import BuyForm from "@/components/BuyForm";

const PAGE_SIZE = 24;

export default async function HomePage({ searchParams }) {
  const params = await searchParams;
  const requestedPage = Math.max(1, Number(params?.page) || 1);

  const user = await getCurrentUser();
  const totalProducts = await db.product.count();
  const totalPages = Math.max(1, Math.ceil(totalProducts / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);

  const products = await db.product.findMany({
    orderBy: { name: "asc" },
    skip: (currentPage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-zinc-900">Catalogue</h1>
        <p className="mt-1 text-sm text-zinc-500">
          {totalProducts} products — page {currentPage} of {totalPages}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <div
            key={product.id}
            className="flex flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={product.imageUrl}
              alt={product.name}
              className="h-40 w-full object-cover"
            />
            <div className="flex flex-1 flex-col gap-2 p-4">
              <h2 className="font-medium text-zinc-900">{product.name}</h2>
              <p className="text-sm text-zinc-500">{product.description}</p>
              <div className="mt-auto flex items-center justify-between pt-2">
                <span className="font-semibold text-zinc-900">
                  ${product.price.toFixed(2)}
                </span>
                <span className="text-xs text-zinc-500">
                  {product.stock} in stock
                </span>
              </div>

              {user ? (
                <BuyForm productId={product.id} stock={product.stock} />
              ) : (
                <Link
                  href="/login"
                  className="mt-3 text-xs font-medium text-zinc-900 underline"
                >
                  Log in to order
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-10 flex items-center justify-center gap-4 text-sm">
        {currentPage > 1 ? (
          <Link
            href={`/?page=${currentPage - 1}`}
            className="rounded-md border border-zinc-300 px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
          >
            ← Previous
          </Link>
        ) : (
          <span className="rounded-md border border-transparent px-3 py-1.5 text-zinc-300">
            ← Previous
          </span>
        )}

        <span className="text-zinc-500">
          Page {currentPage} of {totalPages}
        </span>

        {currentPage < totalPages ? (
          <Link
            href={`/?page=${currentPage + 1}`}
            className="rounded-md border border-zinc-300 px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Next →
          </Link>
        ) : (
          <span className="rounded-md border border-transparent px-3 py-1.5 text-zinc-300">
            Next →
          </span>
        )}
      </div>
    </main>
  );
}
