"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export default function ChatClient() {
  const router = useRouter();
  const [displayMessages, setDisplayMessages] = useState([]);
  const [conversation, setConversation] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [displayMessages, sending]);

  async function handleSubmit(event) {
    event.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    setError("");
    setInput("");
    setSending(true);
    setDisplayMessages((prev) => [...prev, { role: "user", text }]);

    const nextConversation = [...conversation, { role: "user", content: text }];

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: nextConversation }),
    });

    const data = await response.json().catch(() => ({}));
    setSending(false);

    if (!response.ok) {
      setError(data.error || "Something went wrong.");
      return;
    }

    setConversation(data.messages);
    setDisplayMessages((prev) => [
      ...prev,
      { role: "assistant", text: data.reply || "(no response)" },
    ]);

    // The assistant may have placed an order (changing the balance shown in
    // the nav bar) — refresh so that stays in sync, same as the Buy button.
    router.refresh();
  }

  return (
    <div className="flex h-[70vh] flex-col rounded-lg border border-zinc-200 bg-white">
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {displayMessages.length === 0 && (
          <p className="text-sm text-zinc-500">
            Ask me to find furniture or place an order — e.g. &quot;show me
            some cheap chairs&quot; or &quot;buy 2 of item 10122647&quot;.
          </p>
        )}
        {displayMessages.map((m, i) => (
          <div
            key={i}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[80%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${
                m.role === "user"
                  ? "bg-zinc-900 text-white"
                  : "bg-zinc-100 text-zinc-900"
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
        {sending && <p className="text-sm text-zinc-400">Thinking…</p>}
        <div ref={bottomRef} />
      </div>

      {error && (
        <p className="border-t border-zinc-100 px-4 py-2 text-sm text-red-600">
          {error}
        </p>
      )}

      <form
        onSubmit={handleSubmit}
        className="flex gap-2 border-t border-zinc-200 p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Ask about furniture or place an order…"
          className="flex-1 rounded-md border border-zinc-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={sending}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}
