import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { azureOpenAI, CHAT_DEPLOYMENT } from "@/lib/azureOpenAI";
import { searchCatalogue, placeOrder, TrainingApiError } from "@/lib/trainingApi";

const MAX_TOOL_STEPS = 8;

const TOOLS = [
  {
    type: "function",
    function: {
      name: "search_catalogue",
      description:
        "Search the furniture catalogue by keyword and/or category. Returns item_id, name, price, and category for matching products (no images — this is a lightweight lookup).",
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
            description:
              "Exact category name to filter by, e.g. 'Chairs' or 'Sofas & armchairs'.",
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
      name: "place_order",
      description:
        "Place an order for the current, logged-in user. This immediately debits their balance — only call it after the user has clearly agreed to buy the item at the stated price and quantity.",
      parameters: {
        type: "object",
        properties: {
          item_id: {
            type: "string",
            description:
              "The item_id of the product to buy, taken from a previous search_catalogue result.",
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
You can search the product catalogue and place orders on behalf of the current user — they are already logged in, so you never need to ask who they are.
Before calling place_order, state the item name, price, and quantity, and only proceed once the user has clearly agreed to buy it.
If an order is rejected (for example, insufficient balance), say so plainly and, if an obviously cheaper alternative turned up in your last search, suggest it.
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
    }));
  }

  if (name === "place_order") {
    try {
      const order = await placeOrder(session.userId, session.apiKey, [
        { item_id: input.item_id, quantity: input.quantity || 1 },
      ]);
      return { ok: true, ...order };
    } catch (err) {
      if (err instanceof TrainingApiError) {
        return { ok: false, error: err.message };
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
