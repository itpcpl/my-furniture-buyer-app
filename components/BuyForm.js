"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function BuyForm({ productId, stock }) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (stock <= 0) {
    return <p className="mt-3 text-xs text-zinc-400">Out of stock</p>;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);

    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId, quantity }),
    });

    const data = await response.json().catch(() => ({}));
    setSubmitting(false);

    if (!response.ok) {
      setError(data.error || "Something went wrong.");
      return;
    }

    setSuccess("Order placed.");
    router.refresh();
  }

  return (
    <div className="mt-3">
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="number"
          min={1}
          max={stock}
          value={quantity}
          onChange={(event) => setQuantity(Number(event.target.value))}
          className="w-16 rounded-md border border-zinc-300 px-2 py-1 text-sm"
          aria-label="Quantity"
        />
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {submitting ? "Placing…" : "Buy"}
        </button>
      </form>
      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
      {success && <p className="mt-1.5 text-xs text-green-700">{success}</p>}
    </div>
  );
}
