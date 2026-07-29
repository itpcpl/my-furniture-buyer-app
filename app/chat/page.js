import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import ChatClient from "@/components/ChatClient";

export default async function ChatPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-zinc-900">
          Shopping Assistant
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Chat to search the catalogue and place orders — it can see prices
          and place real orders on your account.
        </p>
      </div>
      <ChatClient />
    </main>
  );
}
