# Furniture Buyer App

## What this is
A Day 1 hackathon project: a web app for a furniture shop's buyers. A user logs in,
browses a product catalogue, and places orders against a set budget (the app should
prevent or warn when an order would exceed the remaining budget).

## Who's building it
The user has no coding background. Claude Code is responsible for all implementation
decisions and code. Explanations should be in plain English, and technical choices
should favor simplicity and reliability over flexibility or scale.

## Core features (Day 1 scope)
- User login (username/password)
- Product catalogue (browse a list of furniture items with price, image, stock)
- Place an order (select products, quantities)
- Budget tracking (each user/session has a budget; orders are checked against it)
- Order history (see past orders)

## Grading requirements (hackathon rubric)
- **Domain entity model**: User (buyer, has a budget) — has many — Order (placed by
  a user) — has many — OrderItem (quantity) — references — Product (name, price, stock).
- **Web UI**: `/login`, `/catalogue`, `/orders` pages.
- **User login**: custom email/password auth (see below).
- **Database persistence**: Prisma + SQLite locally, hosted Postgres in production
  (see Deployment below) — orders/users must survive restarts, so SQLite alone is
  not enough once deployed (its file doesn't persist on most free hosts).
- **Workflow/controller logic**: budget check enforced server-side in the
  order-creation API route (not just hidden in the UI) — an order that would
  exceed the user's remaining budget is rejected.
- **Reports**: an "Orders" page showing order history and a running
  total-spent-vs-budget summary.
- **Accessible via the internet**: deployed to Vercel with a public URL (see
  Deployment below).

## Tech stack
- **Next.js** (React, App Router) — single framework for both the pages and the
  server-side logic (API routes), so there's only one project to run.
- **Tailwind CSS** — utility-based styling, fast to build a clean-looking UI.
- **Prisma 6** (pinned — see note below) — ORM used to define the data model
  (User, Product, Order, OrderItem) and query the database safely.
- **Custom auth** — email/password login, passwords hashed with bcryptjs, session
  kept via an HMAC-signed httpOnly cookie (`lib/session.js`). No third-party auth
  service (unnecessary for this scope).

**Why Prisma is pinned to v6, not the latest v7**: v7 requires an explicit
database "driver adapter" even for SQLite, defaults its generated client to
TypeScript-only output, and moved config into a new `prisma.config.ts` file.
That's a lot of extra moving parts for no benefit here. v6 works the classic,
widely-documented way — `new PrismaClient()`, config lives in `schema.prisma`
and `.env` — which is more reliable for a project without a coding-background
owner. Don't upgrade to v7 without a real reason.

## Database & deployment
- **Local development**: SQLite (a single file, zero setup) via Prisma.
- **Deployed/public version**: hosted Postgres (Neon free tier) via Prisma — needed
  because most free hosting resets its filesystem on deploy, which would wipe a
  SQLite file. Switching from SQLite to Postgres is a small Prisma config change,
  not a rewrite.
- **Hosting**: Vercel (free tier), giving a public `https://...vercel.app` URL so
  the app is reachable from another network, per the rubric.

## Folder structure (as built)
```
my-furniture-buyer-app/
├── CLAUDE.md / README.md / REQUIREMENTS.md / architecture.md
├── prisma/
│   ├── schema.prisma        # data model: User, Product, Order, OrderItem
│   ├── seed.js              # demo user only (products come from the import script)
│   ├── dev.db                # the actual SQLite database file (gitignored)
│   └── migrations/
├── scripts/
│   └── import-catalog.js    # loads the real catalogue from MongoDB into Product
├── app/
│   ├── layout.js             # root layout, renders <Nav />
│   ├── page.js                # home page — product catalogue (paginated) + buy forms
│   ├── login/page.js          # login form
│   ├── api/auth/login/route.js
│   ├── api/auth/logout/route.js
│   ├── api/orders/route.js    # place an order — budget + stock enforced server-side
│   └── generated/prisma/      # generated Prisma Client (gitignored, regenerate with `npx prisma generate`)
├── components/
│   ├── Nav.js                 # top nav bar — logged-in state + remaining budget
│   ├── BuyForm.js              # per-product quantity + "Buy" control (client component)
│   └── LogoutButton.js
└── lib/
    ├── db.js                  # Prisma Client singleton
    ├── auth.js                # password hashing + getCurrentUser()
    ├── session.js             # signed-cookie session (create/get/destroy)
    └── budget.js               # getSpentTotal() / getRemainingBudget() from past orders
```

## Product catalogue
Real data — 762 furniture items imported from a MongoDB source (`catalog`
collection) via `npm run import:catalog` (`scripts/import-catalog.js`). Not
placeholder data anymore. Notes:
- The source has no `description` or `stock` field, so the import derives a
  short description from category/colour/dimensions, and a stable placeholder
  stock count (3-30) from a hash of the item id — real stock data, if it ever
  arrives, should replace that hash logic.
- Images are stored as `data:` URIs (base64) directly in `Product.imageUrl`,
  copied straight from the source's `image_url` field (misleadingly named —
  it's raw base64 image bytes, not a URL).
- The import is safe to re-run: it refuses to run if any `Order` rows exist
  (would orphan order history), otherwise it replaces all products, matching
  on `Product.sourceId` = the source's `item_id`.
- `MONGODB_URI` lives in `.env` (gitignored, never hardcode it in code).

## Placing an order
Each product card has an inline quantity + "Buy" control (`components/BuyForm.js`)
that immediately places a one-product order — there's no multi-item cart. This
was a deliberate simplification for Day 1 scope; the data model (Order has many
OrderItems) already supports multi-item orders if a cart is added later.

`POST /api/orders` (`app/api/orders/route.js`) does the real work, inside a
single Prisma `$transaction` so two rapid clicks can't both slip past the
limit:
1. Re-checks the product's live stock — rejects if the quantity requested
   exceeds it ("Only N left in stock." / "That item is out of stock.").
2. Re-computes the user's **remaining** budget from their actual past orders
   (`lib/budget.js`), not a cached value — rejects if this order's cost would
   exceed it, with a message like *"This order costs $X, but you only have $Y
   left in your budget."*
3. Only then creates the `Order` + `OrderItem` and decrements stock.

The nav bar (`components/Nav.js`) shows remaining budget vs. starting budget
("$X left of $Y"), not just the starting number, so the enforcement is visible.

Browser-tested end to end (Playwright): a normal purchase succeeds and updates
the remaining balance; an over-budget purchase is rejected with the message
above and no state changes (nav balance, stock, and order count all unchanged).

## Order history / reports
`/orders` (`app/orders/page.js`) — a logged-in user's own past orders, newest
first, each with its line items and per-order total, plus a summary strip
(starting budget / total spent / remaining) computed from the same orders.
Visiting `/orders` while logged out redirects to `/login`. Linked from the nav
bar as "My Orders". This is the "Generate some reports" rubric item.

Browser-tested: unauthenticated redirect works; empty state shows correctly
before any orders exist; after placing two real orders (via the Buy form),
the page showed the correct per-item and per-order math and the correct
running total.

## Status
All six functional requirements from REQUIREMENTS.md are now built: login,
catalogue (real data), placing an order, budget/stock enforcement, order
history/reports, and — once deployed (see Database & deployment above) —
internet accessibility. Nothing is a placeholder anymore except the derived
stock numbers noted under "Product catalogue" above.

Not yet done: actually deploying it (Vercel + hosted Postgres, per the plan
above) — everything so far has only run locally.

## Running the app
```
npm run dev
```
Then open **http://localhost:3000** in a browser. Log in at `/login` with the
demo account: `buyer@example.com` / `password123`.

To reset/reseed the database: `npx prisma migrate reset` (drops and recreates
it, reruns `prisma/seed.js` for the demo user), then `npm run import:catalog`
to reload the product catalogue.

## Gotchas hit while building this (read before debugging similar issues)
- **Machine-specific**: on this Windows machine, newly-installed Node.js
  doesn't show up in `PATH` for new PowerShell sessions until a reboot/re-login.
  If `npm`/`npx`/`node` aren't found, prefix the command with:
  `$env:Path = "C:\Program Files\nodejs;$env:Path"`
- **The SQLite file lives at `prisma/dev.db`, not the project root.** Classic
  Prisma (no `prisma.config.ts`) resolves a relative `DATABASE_URL` (e.g.
  `file:./dev.db`) relative to `schema.prisma`'s folder, not the current
  working directory. A stray root-level `dev.db` from an earlier experiment
  caused a lot of confusion here — if `prisma migrate dev` ever reports
  "drift" that makes no sense, check for a stray db file in the wrong
  location before assuming the schema itself is broken.
- **Background dev servers can outlive `TaskStop`.** Stopping the wrapper
  shell doesn't always kill the actual `next dev` / Turbopack child
  processes on Windows — they can keep a lock on `prisma/dev.db`. If Prisma
  commands behave inexplicably, check `Get-CimInstance Win32_Process -Filter
  "Name = 'node.exe'"` for leftover processes tied to this project and kill
  them before retrying.
- **`mongodb+srv://` DNS SRV lookups time out from Node in this sandbox**,
  even though the OS resolver can do the lookup fine. Worked around by
  resolving the SRV/TXT records manually (`Resolve-DnsName -Type SRV` /
  `-Type TXT`) and building the equivalent direct `mongodb://` connection
  string with explicit hosts — see the comment above `MONGODB_URI` in `.env`.

## Conventions
- Keep things simple: this is a one-day build, avoid premature abstraction or
  extra infrastructure (no external DB server, no third-party auth, no deployment
  pipeline unless asked).
