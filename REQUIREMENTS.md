# Requirements — Furniture Buyer App

## What the app is
A web app for a furniture shop's buyers. A user logs in, browses a product
catalogue, and places orders against a set budget — the app must not let an
order go through if it would exceed the user's remaining budget.

## Who uses it
A single kind of user for Day 1: a **buyer** — someone with a login, a budget,
and the ability to browse products and place orders. (No separate admin/staff
role in this scope.)

## Functional requirements

1. **User login**
   A buyer can log in with just their email (no password — see the
   architecture note below). The app knows which buyer is currently using
   it, so their balance and orders are theirs alone.

2. **Product catalogue**
   A buyer can browse a list of furniture products — each with a name,
   price, category, and image — and see enough detail to decide what to
   order. (No stock/inventory level — the source catalogue doesn't track
   that.)

3. **Place an order**
   A buyer can select one or more products, choose quantities, and submit an
   order.

4. **Budget enforcement**
   Every buyer has a budget. If a new order would push their total spend over
   that budget, the order is rejected (not just discouraged in the UI — the
   rule is enforced on the server, so it can't be bypassed).

5. **Order history / reports**
   A buyer can see a list of their past orders and a running total of how much
   of their budget they've spent versus how much remains.

6. **Data persistence**
   Users, products, and orders survive closing and reopening the app —
   nothing is lost between sessions or after a restart/redeploy. As of the
   Cognitivo training-API integration, this persistence is provided by that
   external service rather than a database this project runs — see the note
   at the top of `architecture.md`.

7. **Accessible via the internet**
   The running app is reachable by someone else, on another network, via a
   public URL — not just on the builder's own machine.

## Non-functional / scope notes
- Single-day build: prioritize simplicity and reliability over flexibility,
  scale, or extra features.
- Login is email-only against the training API's own account system (its
  `/claim` endpoint) — no separate password to manage, and no third-party
  auth provider (e.g. Google sign-in) either.
- No admin/staff interface, no payments, no shipping — out of scope for Day 1.

## Mapping to the hackathon rubric

| Official requirement | Covered by |
|---|---|
| Business domain-specific entity model | Customer/User, Product, Order (see architecture.md for the diagram) |
| Web user interface | Login, catalogue, and orders pages |
| User login | Requirement 1 |
| Ability to save data in a database | Requirement 6 — **note:** now the training API's database, not one this project runs (see architecture.md) |
| Workflow and controller logic | Requirement 4 (budget enforcement) |
| Generate some reports | Requirement 5 (order history / spend summary) |
| Accessible via the internet | Requirement 7 |

## Next step
The data model (what entities exist, their fields, and how they relate) is
documented separately in `architecture.md` as a Mermaid class diagram.
