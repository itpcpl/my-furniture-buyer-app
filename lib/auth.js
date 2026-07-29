import { getSession } from "@/lib/session";
import { getUser, TrainingApiError } from "@/lib/trainingApi";

// Looks up the currently logged-in user (from the training API, via the
// session's stored user_id + api_key) or null. The api_key is included on
// the returned object so callers can make further authenticated requests
// without a separate getSession() call.
export async function getCurrentUser() {
  const session = await getSession();
  if (!session) return null;

  try {
    const user = await getUser(session.userId, session.apiKey);
    return { ...user, apiKey: session.apiKey };
  } catch (err) {
    if (err instanceof TrainingApiError) return null;
    throw err;
  }
}
