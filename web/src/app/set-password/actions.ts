"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export async function setInitialPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm_password") ?? "");

  if (password.length < 10) return { error: "Use at least 10 characters for your password." };
  if (password !== confirm) return { error: "The passwords do not match." };

  const auth = await createClient();
  const { data: { user }, error: authError } = await auth.auth.getUser();
  if (authError || !user) return { error: "Your invitation session has expired. Ask your clinic administrator for a new invitation." };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return { error: "Secure account setup is temporarily unavailable. Contact the platform administrator." };

  const admin = createSupabaseClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
  });

  const { data: result, error: lookupError } = await admin.auth.admin.getUserById(user.id);
  if (lookupError || !result.user) return { error: "Could not verify your account. Please try again." };
  if (result.user.app_metadata?.password_setup_required !== true) {
    return { error: "This one-time password setup link has already been used. Please sign in or use Forgot password." };
  }

  const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
    password,
    app_metadata: {
      ...(result.user.app_metadata ?? {}),
      password_setup_required: false
    }
  });
  if (updateError) return { error: "Your password could not be saved. Please try again." };

  return { success: true };
}
