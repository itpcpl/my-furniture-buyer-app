import { NextResponse } from "next/server";
import { claimCredentials, TrainingApiError } from "@/lib/trainingApi";
import { createSession } from "@/lib/session";

export async function POST(request) {
  const { email } = await request.json();

  if (!email) {
    return NextResponse.json(
      { error: "Enter the email you registered for the hackathon with." },
      { status: 400 }
    );
  }

  try {
    const { user_id, api_key } = await claimCredentials(email);
    await createSession(user_id, api_key);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof TrainingApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
