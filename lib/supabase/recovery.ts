import type { SupabaseClient } from "@supabase/supabase-js";

/** True when the current login came from a password-reset link. */
export async function isRecoverySession(client: SupabaseClient) {
  const { data } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  return Boolean(
    data?.currentAuthenticationMethods?.some(
      (entry) =>
        (typeof entry === "string" ? entry : (entry.method as string)) ===
        "recovery"
    )
  );
}
