# Data Model — Furniture Buyer App

This is the short list of "things" the app needs to remember, and how they
connect. See REQUIREMENTS.md for the functional requirements this supports.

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

## Plain-English explanation

There are four things the app remembers:

- **User** — a buyer. Holds their login details (email + a scrambled/hashed
  password, never the real password) and their **budget**: the total amount
  they're allowed to spend.

- **Product** — an item in the furniture catalogue: its name, description,
  price, how many are in stock, and an image to show on the catalogue page.
  `sourceId` records the id this product had in the *original* catalogue feed
  it was imported from — it's how re-running an import updates existing
  products instead of creating duplicates. It's marked unique instead of
  `name`, because the real catalogue has many products that share a display
  name (e.g. the same chair in several colours).

- **Order** — a single "checkout" a user makes. It doesn't hold the products
  directly — it just records *who* placed it, *when*, and its status (e.g.
  placed). The actual contents live in OrderItem, below.

- **OrderItem** — one line within an order: "3 of this product." It links
  one Order to one Product and records the quantity, plus the **unitPrice at
  the time of purchase** — so if a product's price changes later, old orders
  still show what the buyer actually paid.

How they connect:

- **One User can place many Orders** (but each Order belongs to exactly one
  User) — this is how the app knows whose budget to check and whose order
  history to show.
- **One Order can contain many OrderItems** — this is how a single order can
  include several different products (e.g. a chair *and* a lamp).
- **One Product can appear in many OrderItems** — the same product can be
  bought by many different orders over time; the catalogue and stock count
  aren't duplicated per order.

Why split Order and OrderItem instead of one big table? An order is usually
more than one product. Keeping "the order" and "the individual items in it"
separate is the standard, simplest way to represent a shopping-cart-style
purchase — it's also what makes the unit-price-snapshot and per-product
reporting possible.

Why this covers the budget rule: to check "would this order exceed the
budget," the app sums `quantity × unitPrice` across a user's OrderItems (plus
the new one being placed) and compares that to `User.budget`. That check is
what `REQUIREMENTS.md` calls out as workflow/controller logic, and it's
enforced when an Order is created, not just displayed in the UI.
