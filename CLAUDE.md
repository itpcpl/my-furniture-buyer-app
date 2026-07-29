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

## Tech stack
- **Next.js** (React, App Router) — single framework for both the pages and the
  server-side logic (API routes), so there's only one project to run.
- **Tailwind CSS** — utility-based styling, fast to build a clean-looking UI.
- **SQLite** — file-based database, zero setup, lives inside the project folder.
- **Prisma** — ORM used to define the data model (User, Product, Order, OrderItem)
  and query the database safely.
- **Custom auth** — email/password login, passwords hashed with bcrypt, session
  kept via a secure cookie. No third-party auth service (unnecessary for this scope).

## Folder structure
```
my-furniture-buyer-app/
├── CLAUDE.md
├── README.md
├── prisma/
│   └── schema.prisma      # data model: User, Product, Order, OrderItem
├── app/
│   ├── login/              # login page
│   ├── catalogue/          # browse products
│   ├── orders/             # place & view orders
│   └── api/                # server-side logic (auth, orders, products)
├── components/              # reusable UI pieces (product card, nav bar, budget tracker)
└── lib/                     # helpers (e.g. current-session lookup, db client)
```

## Conventions
- Keep things simple: this is a one-day build, avoid premature abstraction or
  extra infrastructure (no external DB server, no third-party auth, no deployment
  pipeline unless asked).
- Run locally with `npm run dev`, view at `localhost:3000`.
