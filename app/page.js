import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { searchCatalogue, productImageUrl } from "@/lib/trainingApi";
import BuyForm from "@/components/BuyForm";

const PAGE_SIZE = 24;

export default async function HomePage({ searchParams }) {
  const params = await searchParams;
  const requestedPage = Math.max(1, Number(params?.page) || 1);

  const user = await getCurrentUser();

  // The catalogue endpoint has no pagination metadata, so we fetch the
  // (lightweight, image-free) full list once and paginate in-memory.
  const allProducts = await searchCatalogue({ limit: 1000 });
  allProducts.sort((a, b) => a.product_name.localeCompare(b.product_name));

  const totalProducts = allProducts.length;
  const totalPages = Math.max(1, Math.ceil(totalProducts / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);

  const products = allProducts.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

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
            key={product.item_id}
            className="flex flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={productImageUrl(product.item_id)}
              alt={product.product_name}
              className="h-40 w-full object-cover"
              loading="lazy"
            />
            <div className="flex flex-1 flex-col gap-2 p-4">
              <h2 className="font-medium text-zinc-900">
                {product.product_name}
              </h2>
              <p className="text-sm text-zinc-500">
                {product.category}
                {product.colours?.length ? ` · ${product.colours.join(", ")}` : ""}
              </p>
              <div className="mt-auto pt-2">
                <span className="font-semibold text-zinc-900">
                  ${product.price.toFixed(2)}
                </span>
              </div>

              {user ? (
                <BuyForm itemId={product.item_id} />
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
