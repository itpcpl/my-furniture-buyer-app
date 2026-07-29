# Data Model — Furniture Buyer App

This is the short list of "things" the app needs to remember, and how they
connect. See REQUIREMENTS.md for the functional requirements this supports.

> **Update:** these entities now live in an external system — the Cognitivo
> Day 1 training API (`https://day1.training.cognitivo.com.au`, docs at
> `/docs`) — not in a database this project runs itself. The diagram below
> reflects the shapes that API actually returns (see its `/openapi.json` for
> the authoritative version: `User`, `Product`, `OrderRecord`). An earlier,
> fully local version of this model (with a `passwordHash`, `stock`, and a
> proper `OrderItem` join table) is preserved further down for context and in
> git history.

```mermaid
classDiagram
    class User {
        +string user_id
        +string name
        +decimal balance
    }

    class Product {
        +string item_id
        +string product_name
        +decimal price
        +string category
        +decimal width
        +decimal height
        +decimal depth
        +string[] colours
    }

    class Order {
        +string order_id
        +string user_id
        +decimal total_amount
        +datetime timestamp
    }

    class OrderLine {
        +string product_id
        +int quantity
        +decimal unit_price
    }

    User "1" --> "many" Order : places
    Order "1" --> "many" OrderLine : contains
    Product "1" --> "many" OrderLine : referenced by
```

## Plain-English explanation

- **User** — a buyer, identified by `user_id` (obtained via `/claim` with
  their email — no password). `balance` is derived server-side by the
  training API from its own ledger; it isn't a value we set or store.

- **Product** — an item in the furniture catalogue: name, price, category,
  dimensions, colours. There's no stock/inventory field at all in this
  system — availability isn't checked, only balance is.

- **Order** — one checkout, with a total and a timestamp.

- **OrderLine** — one line within an order (a product + quantity + the unit
  price at the time of purchase). Unlike the earlier local model, this isn't
  a separate database table we manage — it's just the `items` array embedded
  directly in the `Order` record the training API returns.

How they connect: unchanged in spirit from the original design — one user
places many orders, one order contains many lines, one product can appear in
many order lines across many orders/users. The difference is *where* this
lives: previously a local SQLite database via Prisma; now the training API's
own store, reached over HTTP through `lib/trainingApi.js`.

Why this still covers the budget rule: placing an order **is** the balance
check now — `POST /orders` on the training API debits the balance atomically
and rejects (HTTP 402) if the order costs more than what's left. Our app
doesn't reimplement that arithmetic locally anymore; `app/api/orders/route.js`
just calls it and reformats the resulting message for the UI.

---

## Superseded: the original fully-local model

Kept for context — this was the actual, working data model earlier in the
project (SQLite via Prisma, with the real MongoDB-sourced catalogue imported
into it). It's no longer what runs, but the reasoning behind it (why split
Order/OrderItem, why unit-price is snapshotted, etc.) still applies to the
`OrderLine` shape above, just hosted elsewhere now.

```mermaid
classDiagram
    class User {
        +int id
        +string name
        +string email
        +string passwordHash
        +decimal budget
        +datetime createdAt
    }

    class Product {
        +int id
        +string sourceId
        +string name
        +string description
        +decimal price
        +int stock
        +string imageUrl
    }

    class Order {
        +int id
        +datetime createdAt
        +string status
    }

    class OrderItem {
        +int id
        +int quantity
        +decimal unitPrice
    }

    User "1" --> "many" Order : places
    Order "1" --> "many" OrderItem : contains
    Product "1" --> "many" OrderItem : referenced by
```
