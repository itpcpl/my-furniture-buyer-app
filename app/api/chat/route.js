import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { azureOpenAI, CHAT_DEPLOYMENT } from "@/lib/azureOpenAI";
import {
  searchCatalogue,
  getProduct,
  getUser,
  placeOrder,
  describeOrderError,
  TrainingApiError,
} from "@/lib/trainingApi";

const MAX_TOOL_STEPS = 8;

// Fixed, exact list from GET /catalogue/categories — embedded here so the
// model never has to guess a category name (see search_catalogue's honesty
// note below for why guessing wrong fails silently).
const VALID_CATEGORIES = [
  "Bar furniture",
  "Beds",
  "Bookcases & shelving units",
  "Cabinets & cupboards",
  "Café furniture",
  "Chairs",
  "Chests of drawers & drawer units",
  "Children's furniture",
  "Nursery furniture",
  "Outdoor furniture",
  "Room dividers",
  "Sideboards, buffets & console tables",
  "Sofas & armchairs",
  "TV & media furniture",
  "Tables & desks",
  "Trolleys",
  "Wardrobes",
];

const TOOLS = [
  {
    type: "function",
    function: {
      name: "search_catalogue",
      description:
        `Search the catalogue by exact category and/or a keyword match on product name; returns item_id, name, price, category, and colours for each match. ` +
        `Category must be one of the fixed list below, case-insensitive but NOT a partial/substring match (e.g. "Chair" will not match "Chairs") — ` +
        `an unrecognized or misspelled category silently returns an empty list rather than an error, so never guess a category name. ` +
        `There is no price-range or colour filter parameter — if the user asks for "cheap", a price range, or a colour, fetch a broad-enough result set ` +
        `and apply that judgement yourself over the price/colours fields actually returned, rather than expecting this tool to understand it. ` +
        `Valid categories: ${VALID_CATEGORIES.join(", ")}.`,
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description:
              "Keyword to match against the product name, e.g. 'chair' or 'oak table'.",
          },
          category: {
            type: "string",
            description: "Exact category name from the fixed list above.",
          },
          limit: {
            type: "integer",
            description: "Max results to return (default 10, max 25).",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_product",
      description:
        "Look up full details for one specific item by its exact item_id (e.g. one returned by search_catalogue). Use this only when you already have an item_id — it cannot search by name, and an unknown item_id returns a clear error rather than a fuzzy or nearest match, so never guess an item_id.",
      parameters: {
        type: "object",
        properties: {
          item_id: {
            type: "string",
            description: "The exact item_id to look up.",
          },
        },
        required: ["item_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "check_balance",
      description:
        "Get the current user's live balance — call this before proposing or confirming an order if you're unsure they can afford it. Returns only a single current number: no transaction history, and no separate 'starting budget' distinct from what's left.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "place_order",
      description:
        "Place a real order for the current, logged-in user. This immediately debits their balance — it IS the payment, not a cart addition — so only call it after they've clearly agreed to buy the item at the stated price and quantity. There is no stock/inventory check at all, and no cancel or refund action once an order succeeds, so double-check before calling this.",
      parameters: {
        type: "object",
        properties: {
          item_id: {
            type: "string",
            description:
              "The item_id of the product to buy, taken from a previous search_catalogue or get_product result.",
          },
          quantity: {
            type: "integer",
            description: "How many units to order (default 1).",
          },
        },
        required: ["item_id"],
      },
    },
  },
];

const SYSTEM_PROMPT = `You are a friendly shopping assistant for a furniture store.
You can search the catalogue, look up a single product, check the current user's balance, and place orders on their behalf — they are already logged in, so you never need to ask who they are.
The catalogue tool can only filter by an exact category name — it has no concept of "cheap", a price range, a colour, or style/vibe. When the user asks for any of those, call search_catalogue for a broad-enough set of real results (by category and/or keyword), then apply that judgement yourself over the actual price and colours fields it returns — never assume the tool understood a filter it doesn't support.
Before calling place_order, state the item name, price, and quantity, and only proceed once the user has clearly agreed to buy it.
If place_order fails, its result includes a ready-made "message" field with a plain-language explanation and a concrete next step (e.g. a smaller affordable quantity, or a suggestion to search again) — relay that message rather than composing your own explanation of the raw error.
Keep every response as short as possible. For search results, list only name, price, and item_id — one line each, no extra description or commentary. Never restate details already shown earlier in the conversation. No filler phrases, no flowery language.`;

async function runTool(name, input, session) {
  if (name === "search_catalogue") {
    const max = Math.min(input.limit || 10, 25);
    const products = await searchCatalogue({
      category: input.category,
      limit: 1000,
    });

    let results = products;
    if (input.query) {
      const q = input.query.toLowerCase();
      results = results.filter((p) => p.product_name.toLowerCase().includes(q));
    }

    return results.slice(0, max).map((p) => ({
      item_id: p.item_id,
      name: p.product_name,
      price: p.price,
      category: p.category,
      colours: p.colours,
    }));
  }

  if (name === "get_product") {
    try {
      const product = await getProduct(input.item_id);
      // Strip image_url/image_mime_type — that's base64 image data, not
      // something the model needs or should burn tokens reading.
      return {
        item_id: product.item_id,
        name: product.product_name,
        price: product.price,
        category: product.category,
        width: product.width,
        depth: product.depth,
        height: product.height,
        colours: product.colours,
      };
    } catch (err) {
      if (err instanceof TrainingApiError) {
        return { error: describeOrderError(err).message };
      }
      throw err;
    }
  }

  if (name === "check_balance") {
    const user = await getUser(session.userId, session.apiKey);
    return { balance: user.balance, name: user.name };
  }

  if (name === "place_order") {
    const quantity = input.quantity || 1;
    try {
      const order = await placeOrder(session.userId, session.apiKey, [
        { item_id: input.item_id, quantity },
      ]);
      return { ok: true, ...order };
    } catch (err) {
      if (err instanceof TrainingApiError) {
        // describeOrderError() already produces a plain-language message
        // with a concrete next step (a max-affordable quantity, or a
        // suggestion to search again) — relay it as-is rather than making
        // the model re-derive that from a raw API error string.
        return { ok: false, ...describeOrderError(err, quantity) };
      }
      throw err;
    }
  }

  return { error: `Unknown tool: ${name}` };
}

export async function POST(request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Please log in to use the shopping assistant." },
      { status: 401 }
    );
  }

  if (!process.env.AZURE_OPENAI_API_KEY) {
    return NextResponse.json(
      {
        error:
          "Chat isn't configured yet — AZURE_OPENAI_API_KEY is missing from .env.",
      },
      { status: 503 }
    );
  }

  const { messages } = await request.json();
  if (!Array.isArray(messages) || messages.length === 0) {
    return NextResponse.json({ error: "No messages provided." }, { status: 400 });
  }

  const conversation = [{ role: "system", content: SYSTEM_PROMPT }, ...messages];

  try {
    for (let step = 0; step < MAX_TOOL_STEPS; step++) {
      const response = await azureOpenAI.chat.completions.create({
        model: CHAT_DEPLOYMENT,
        messages: conversation,
        tools: TOOLS,
        // Low effort measurably cuts reasoning-token spend on simple turns,
        // but turns that parse/filter a tool result (a ~25-item JSON array)
        // still use real reasoning tokens even at "low" — 500 total was not
        // enough headroom and caused truncated, empty replies (finish_reason
        // "length" with reasoning_tokens hitting the cap exactly). 1500
        // leaves room for that plus the actual short reply.
        reasoning_effort: "low",
        max_completion_tokens: 1500,
      });

      const message = response.choices[0].message;
      conversation.push(message);

      if (!message.tool_calls || message.tool_calls.length === 0) {
        return NextResponse.json({
          reply: message.content || "",
          // Drop the system prompt — the client only needs to resend the
          // "real" conversation; the server re-adds the system prompt above.
          messages: conversation.slice(1),
        });
      }

      for (const toolCall of message.tool_calls) {
        let input = {};
        try {
          input = JSON.parse(toolCall.function.arguments || "{}");
        } catch {
          input = {};
        }
        const result = await runTool(toolCall.function.name, input, session);
        conversation.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify(result),
        });
      }
    }

    return NextResponse.json(
      { error: "The assistant took too many steps — try rephrasing your request." },
      { status: 500 }
    );
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: `Assistant error: ${err.message || "unknown error"}` },
      { status: err.status || 500 }
    );
  }
}
