// Thin wrapper around the Cognitivo Day 1 training API — the shop's actual
// product catalogue, user balances, and order/ledger system all live there
// now, not in a database we run ourselves.
const BASE_URL =
  process.env.TRAINING_API_BASE_URL || "https://day1.training.cognitivo.com.au";

export class TrainingApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = "GET", apiKey, body, next } = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(apiKey ? { "X-Api-Key": apiKey } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    // Balance/orders must always be fresh; only the catalogue opts into
    // caching (passed in via `next` by the caller below).
    cache: next ? undefined : "no-store",
    next,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const detail = data?.detail;
    const message = Array.isArray(detail)
      ? detail.map((d) => d.msg).join(", ")
      : detail || `Request to ${path} failed (${response.status}).`;
    throw new TrainingApiError(message, response.status);
  }

  return data;
}

// Exchange a hackathon-registered email for a user_id + api_key. Same email
// always returns the same pair (self-service "login" — no password).
export function claimCredentials(email) {
  return request("/claim", { method: "POST", body: { email } });
}

export function getUser(userId, apiKey) {
  return request(`/users/${encodeURIComponent(userId)}`, { apiKey });
}

export function getUserOrders(userId, apiKey) {
  return request(`/orders/${encodeURIComponent(userId)}`, { apiKey });
}

// items: [{ item_id, quantity }]
export function placeOrder(userId, apiKey, items) {
  return request("/orders", {
    method: "POST",
    apiKey,
    body: { user_id: userId, items },
  });
}

// Public, no API key required. Lightweight (no images) — safe to fetch in bulk.
// Cached for a minute: the catalogue barely changes, and re-fetching+sorting
// all ~760 items on every request was making every page load take 3-4s.
export function searchCatalogue({ category, limit, skip } = {}) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (limit != null) params.set("limit", String(limit));
  if (skip != null) params.set("skip", String(skip));
  const qs = params.toString();
  return request(`/catalogue/search-index${qs ? `?${qs}` : ""}`, {
    next: { revalidate: 60 },
  });
}

export function getCategories() {
  return request("/catalogue/categories", { next: { revalidate: 60 } });
}

// Direct, public image URL — no proxying needed, use straight in <img src>.
export function productImageUrl(itemId) {
  return `${BASE_URL}/catalogue/${encodeURIComponent(itemId)}/image`;
}
