# Furniture Buyer App

## What this is
A Day 1 hackathon project: a web app for a furniture shop's buyers. A user logs in,
browses a product catalogue, and places orders against a set balance (the app should
prevent or warn when an order would exceed the remaining balance).

## Who's building it
The user has no coding background. Claude Code is responsible for all implementation
decisions and code. Explanations should be in plain English, and technical choices
should favor simplicity and reliability over flexibility or scale.

## Architecture: this app is a frontend over the Cognitivo training API
There is **no local database** in this project. Product catalogue, user
balances, and orders all live in an external hackathon-provided backend —
the "Product Search / Order / Ledger API" at
`https://day1.training.cognitivo.com.au` (docs at `/docs`, spec at
`/openapi.json`). This app is Next.js pages/API routes calling that service
via `lib/trainingApi.js`. An earlier version of this project had its own
SQLite database (via Prisma) and imported the catalogue from a MongoDB
source directly — that was replaced entirely when the organizers' own API
became the intended integration point. The old approach is still in git
history (see `git log`) if it's ever needed again.

### The training API, in brief
- **Auth**: no passwords. `POST /claim` exchanges a hackathon-registered
  email for a `user_id` + `api_key` (idempotent — same email always returns
  the same pair). Every other endpoint takes `X-Api-Key`.
- **Catalogue** (`/catalogue/search-index`, `/catalogue/categories`,
  `/catalogue/{item_id}/image`): public, no API key needed. Same underlying
  IKEA dataset as the old Mongo import — `item_id`, `product_name`, `price`,
  `category`, dimensions, `colours`, and an image endpoint that serves the
  actual JPEG bytes directly (unlike Mongo's field, this one really is
  usable as an `<img src>` URL, no base64 decoding needed).
- **No stock/inventory concept at all** — orders are only checked against
  balance, never quantity-on-hand.
- **Balance** (`GET /users/{user_id}`): a `balance` field, derived by the API
  from summing ledger entries — there's no separate "starting balance" field
  to read back, unlike our old local model.
- **Orders** (`POST /orders`, `GET /orders/{user_id}`): placing an order
  *is* the payment — it debits the balance server-side and returns
  `remaining_balance`. Over-budget attempts return **HTTP 402** with
  `{"detail": "Balance X is less than total price Y"}`.

## Core features (Day 1 scope)
- Login via email (no password — see Auth above)
- Product catalogue (browse a paginated list of furniture items with price, image)
- Place an order (quantity per item, one product per order — see Placing an order)
- Balance enforcement (an order that would exceed the remaining balance is rejected)
- Order history (see past orders + total spent)

## Grading requirements (hackathon rubric)
- **Domain entity model**: now mostly external — User (balance) and Order
  (items, total) are the training API's models, not ours. See `/openapi.json`
  for the authoritative shapes (`User`, `Product`, `OrderRecord`, `OrderResult`).
- **Web UI**: `/login`, `/` (catalogue), `/orders` pages.
- **User login**: email-only via `/claim` (see Auth above).
- **Database persistence**: delegated to the training API — it's the one
  persisting users/orders now, not a database this project runs. Worth
  flagging: if the rubric specifically wants to see *this project's own*
  database work, this architecture change trades that away in exchange for
  matching the organizer-provided integration. The Mongo+Prisma version that
  did have its own DB is preserved in git history.
- **Workflow/controller logic**: balance check enforced by the training API
  itself (402 on overdraft); `app/api/orders/route.js` reformats that into a
  clear message rather than re-implementing the check locally.
- **Reports**: `/orders` — order history + total spent (see below).
- **Accessible via the internet**: still needs deploying (see Status) — the
  training API itself is already internet-hosted, so once this Next.js app
  is deployed, both halves are reachable.

## Tech stack
- **Next.js** (React, App Router) — pages + API routes in one project.
- **Tailwind CSS** — utility-based styling.
- **No ORM, no database driver** — `lib/trainingApi.js` is a thin `fetch()`
  wrapper around the training API. This is a big simplification versus the
  Prisma/SQLite/MongoDB setup from earlier in the project.
- **Custom auth** — email → `/claim` → `user_id`/`api_key`, kept in an
  HMAC-signed httpOnly cookie (`lib/session.js`). No passwords to hash
  anymore, so `bcryptjs` was removed.

## Folder structure (as built)
```
my-furniture-buyer-app/
├── CLAUDE.md / README.md / REQUIREMENTS.md / architecture.md
├── app/
│   ├── layout.js             # root layout, renders <Nav />
│   ├── page.js                # home page — catalogue (paginated) + buy forms
│   ├── login/page.js          # email-only login form
│   ├── orders/page.js         # order history + total spent
│   ├── chat/page.js            # shopping assistant chat UI (login-gated)
│   ├── api/auth/login/route.js  # calls /claim, creates the session
│   ├── api/auth/logout/route.js
│   ├── api/orders/route.js    # calls training API POST /orders, formats errors
│   └── api/chat/route.js      # Claude tool-use loop — search_catalogue + place_order
├── components/
│   ├── Nav.js                 # top nav bar — logged-in state + balance
│   ├── BuyForm.js              # per-product quantity + "Buy" control (client component)
│   ├── ChatClient.js           # chat message list + input (client component)
│   └── LogoutButton.js
└── lib/
    ├── trainingApi.js         # the ONLY place that talks to the external API
    ├── anthropic.js            # Anthropic SDK client + CHAT_MODEL constant
    ├── auth.js                # getCurrentUser() — session + GET /users/{id}
    └── session.js             # signed-cookie session (create/get/destroy)
```

## Placing an order
Each product card has a quantity + "Buy" control (`components/BuyForm.js`)
that immediately places a one-product order via `POST /api/orders` →
`lib/trainingApi.js`'s `placeOrder()` → the training API's `POST /orders`.
There's no multi-item cart and no local stock check (the training API has no
stock concept at all).

`app/api/orders/route.js` catches the training API's 402 response and
rewords its blunt `"Balance X is less than total price Y"` message into
*"This order costs $X, but you only have $Y left in your budget."* — same
user-facing wording as before the architecture change.

## Shopping assistant chat (`/chat`)
A real LLM agent — **Azure OpenAI, `gpt-5-mini` deployment** (`openai` npm
package's `AzureOpenAI` client) — not a scripted bot. Login-gated.
`app/api/chat/route.js` runs a manual tool-use loop (OpenAI-style function
calling: `tool_calls` / `role: "tool"` messages, not Anthropic's `tool_use`
blocks), one tool per training-API action:

- **`search_catalogue`** — wraps `searchCatalogue()`, filters by keyword
  client-side (the training API only supports exact category filtering, not
  free-text search), returns a small trimmed list (`item_id`, name, price,
  category, colours — no images).
- **`get_product`** — wraps the new `getProduct()` (`GET /catalogue/{item_id}`),
  for full detail on one already-known item. Strips the base64 image before
  returning to the model — no reason to burn tokens on that.
- **`check_balance`** — calls `getUser()` (same call `lib/auth.js` already
  makes) to report the user's live balance.
- **`place_order`** — calls the same `placeOrder()` used by the Buy button.
  The system prompt instructs the model to state price/quantity and get
  clear agreement before calling it, since it's real money.

**Confirm-before-buy is prompt-enforced, not code-enforced — deliberately
stress-tested against the case that would break a weaker prompt.** The risk:
a single message that already *sounds* like a purchase order (e.g. "buy me
the cheapest white chair") could let the model search and call `place_order`
in one uninterrupted tool loop, never truly pausing for a separate
confirming message from the user. Tested exactly that phrasing — the model
still stopped after searching, stated the item/price, and asked "Proceed to
buy?"; balance confirmed unchanged before and after. If this behavior ever
regresses (e.g. after a model/prompt change), that one-shot-buy phrasing is
the first thing to retest, not the ordinary "yes, buy it" follow-up flow
(already covered separately, with a real purchase, above).

**Order-failure errors are code-formatted, not left to the model to
interpret.** `describeOrderError(err, quantity)` in `lib/trainingApi.js` turns
a raw `TrainingApiError` from `placeOrder()` into `{ reason, message, ... }`
with a plain-language message and a concrete next step baked in — used by
both the Buy button (`app/api/orders/route.js`) and the chat agent's
`place_order`/`get_product` tools (`app/api/chat/route.js`), so the two
surfaces stay consistent and neither has to parse API error text itself:
- **404 (item doesn't exist)** → "This item is no longer available. Try
  searching the catalogue again for a similar product." — always includes
  the suggestion, not dependent on the model choosing to add one.
- **402 (insufficient balance)** → parses the balance/total out of the raw
  message and *computes* `maxQuantity = floor(balance / unitPrice)` in code,
  e.g. "...but you only have $5,792.00 left in your budget. You could afford
  up to 14 instead." Doing this arithmetic in code (not leaving it to the
  model) matters: in one test run the model *did* correctly compute 14 from
  the raw numbers on its own, but that's not something to rely on turn after
  turn — code guarantees it.
The system prompt tells the model to relay `place_order`'s `message` field
rather than composing its own explanation of the raw error.

Browser-tested (Playwright) against real API failures, both paths:
- Insufficient balance (999,999 units of a $398 item against a ~$5,792
  balance): agent replied with the exact computed "afford up to 14 instead"
  message, then on confirmation placed a real order for 14 units ($5,572
  charged, $220 remaining) — verified via the actual order ID and balance
  change, not just the chat reply.
- Item-not-found (fabricated `item_id`, both via `get_product` and
  `place_order`): agent replied "That item is no longer available. Would
  you like me to search the catalogue for similar products?" — no raw API
  string leaked through either tool path.

**Tool description honesty notes** (each is written into the tool's
`description` so the *model* knows the limitation, not just a human reading
the code):
- `search_catalogue`'s category filter is **exact-match only** — no
  substring/partial match (`"Chair"` ≠ `"Chairs"`), and a wrong/misspelled
  category returns `200 []`, not an error, so a naive agent could conclude
  "we don't sell that" when it just phrased the category wrong. Mitigated by
  embedding the full, verified 17-category list (`VALID_CATEGORIES` in the
  route file) directly in the tool description, so the model has the exact
  strings up front instead of guessing — confirmed in testing: asking for
  the "Sofa" category (not a real category name) still returned real sofa
  results, because the model matched it against the embedded list itself.
- `get_product` only works with an exact, already-known `item_id` — no
  fuzzy/nearest-match fallback, so the tool description tells the model to
  never guess one.
- `check_balance` returns a single live number only — no transaction
  history, no separate "starting budget" (there isn't one — see the
  ledger-derived balance note earlier in this file).
- `place_order` is honest that there's no stock/inventory concept at all and
  **no cancel/refund action** once an order succeeds — it's a one-way door.

**The agent does query-side reasoning the API can't do — "cheap", a colour,
etc.** The system prompt states this as an explicit general rule (not just
a per-tool note): the catalogue can only filter by exact category, so for
anything else (price range, colour, "cheap", style) the model must fetch a
broad-enough real result set and apply that judgement itself over the raw
`price`/`colours` fields, rather than expecting a filter parameter to exist
for it. This only works because `search_catalogue`'s results actually
*contain* `colours` — an earlier version stripped that field, which would
have made colour reasoning impossible no matter how the prompt was worded
(no data to reason over). Browser-tested and verified against ground truth
(not just plausible-looking output): asked "do you have any white chairs?"
and independently checked every one of the ~11 returned item_ids directly
against the training API — all genuinely include "white" in their `colours`
array. Also asked "what's the cheapest sofa?" — correctly excluded a
cheaper ($220) "cover for corner sofa-bed" as not actually being a sofa.

**Provider history**: this was originally built on Claude (`@anthropic-ai/sdk`,
`claude-opus-5`) — see git history if that's ever wanted back — then switched
to Azure OpenAI when the user provided Azure credentials specifically for
this feature. `lib/azureOpenAI.js` is the only place that constructs the
client; `CHAT_DEPLOYMENT` there is read from `AZURE_OPENAI_DEPLOYMENT`.
GPT-5 is a reasoning-family model: the route uses `max_completion_tokens`,
not the deprecated (and o-series/gpt-5-incompatible) `max_tokens`, and
doesn't set `temperature`. It also sets `reasoning_effort: "low"` — this
task (call a tool, format a short list) doesn't need deep deliberation, and
low effort measurably cuts reasoning-token spend on simple turns (a plain
"say hello" request: 64 reasoning tokens at default effort vs 0 at low).

**Gotcha hit while tuning this down**: reasoning tokens count against
`max_completion_tokens` — they're not separate. A first pass at capping
`max_completion_tokens: 500` caused the reply to come back *empty* after a
tool call, because the turn that parses the tool result (a ~25-item JSON
array) still spends real reasoning tokens even at `"low"` effort — in
testing, all 500 went to reasoning, none were left for the visible reply
(`finish_reason: "length"`, `reasoning_tokens: 500`). Raised to `1500`,
which leaves headroom for that plus a short reply (typically ~350 tokens
total in practice). If tightening the cap further, verify against a real
multi-item search first — a low cap fails silently as an empty message, not
an error.

**Requires four `AZURE_OPENAI_*` vars in `.env`** (endpoint, api version,
deployment, api key). Every other page works without them — only `/chat`
is affected, and it fails with a clear "not configured" message rather than
crashing if `AZURE_OPENAI_API_KEY` is missing.

**Conversation state is stateless server-side**: the client
(`components/ChatClient.js`) holds the full raw message history (assistant
messages with `tool_calls`, and `role: "tool"` results) and resends it on
every turn — same pattern as the rest of this app (no server-side session
beyond the login cookie). The system prompt is prepended server-side on
every request and stripped back out before the history is returned to the
client, so it's never duplicated.

Browser-tested end to end with the real Azure key: catalogue search returns
real results via a real tool call; a purchase flow correctly asks for
confirmation before calling `place_order`, then places a real order (order
ID + balance confirmed against the training API directly: $5802.00 →
$5792.00 for a $10 item). One bug found and fixed in testing: the nav
balance didn't update after a chat-driven purchase because `ChatClient`
never called `router.refresh()` — added, matching `BuyForm`'s pattern.

## Order history / reports
`/orders` (`app/orders/page.js`) shows a logged-in user's past orders
(from `GET /orders/{user_id}`), newest first, with line items and a summary
of current balance + total spent. There's no separate "starting balance" to
show anymore since the training API only exposes the current (ledger-derived)
balance — showing "starting vs. remaining" the way the old local version did
would require assuming the balance only ever decreases via orders here, which
isn't guaranteed (e.g. the API's chess-bonus feature can add to it).

## Status
Rearchitected to run entirely against the Cognitivo training API — no local
database. Login, catalogue browsing (real data, paginated, real images),
placing orders, balance enforcement, and order history are all built and
browser-tested against the real API.

Not yet done: deploying the app so it's reachable over the internet.

## Running the app
```
npm run dev
```
Then open **http://localhost:3000** in a browser and log in with any email —
if it's a fresh email, `/claim` mints a new training account; alex@itpc.com.au
is already claimed (`user_id: cognitivo052`).

**Testing carefully matters here**: unlike the old local SQLite setup, there's
no "reset the database" escape hatch anymore — every test purchase spends
real balance from a real, shared hackathon ledger, permanently (no local undo
script exists for this). Don't place test orders more than needed to confirm
something works, and prefer small/cheap items when a test purchase is
genuinely needed.

## Gotchas hit while building this (read before debugging similar issues)
- **Machine-specific**: on this Windows machine, newly-installed Node.js (and
  Git) don't show up in `PATH` for new PowerShell sessions until a
  reboot/re-login. If `npm`/`npx`/`node`/`git` aren't found, prefix the
  command, e.g.: `$env:Path = "C:\Program Files\nodejs;$env:Path"`
- **Background dev servers routinely outlive `TaskStop`.** Stopping the
  wrapper shell doesn't reliably kill the actual `next dev` / Turbopack
  child processes on Windows — they keep running and can squat on port 3000
  (Next.js will then silently start on 3001 instead, or refuse to start).
  Before starting a fresh dev server, check
  `Get-CimInstance Win32_Process -Filter "Name = 'node.exe'"` for leftover
  processes tied to this project and kill them first. This has bitten every
  single session of work on this project so far.
- **The training API's catalogue fetch is slow (~3-4s) without caching** —
  it returns ~760 items every call, and there's no server-side pagination
  metadata, so the home page fetches the whole lightweight list and slices
  it in memory. `lib/trainingApi.js`'s `searchCatalogue()`/`getCategories()`
  use `next: { revalidate: 60 }` to cache that for a minute; `getUser()`/
  `getUserOrders()`/`placeOrder()` explicitly use `cache: "no-store"` since
  balance must always be fresh. Don't cache anything balance/order-related.
- **`mongodb+srv://` DNS SRV lookups time out from Node in this sandbox**
  (a leftover note from the earlier Mongo-based version, kept in case a
  future integration needs raw MongoDB again) — the OS resolver can do the
  lookup fine, Node's can't. Resolve manually via `Resolve-DnsName -Type SRV`
  / `-Type TXT` and build a direct `mongodb://` connection string instead.

## Conventions
- Keep things simple: this is a one-day build, avoid premature abstraction or
  extra infrastructure (no external DB server, no third-party auth, no deployment
  pipeline unless asked).
