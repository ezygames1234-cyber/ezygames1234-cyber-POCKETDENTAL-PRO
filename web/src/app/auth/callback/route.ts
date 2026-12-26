import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const allowedOtpTypes = ["invite", "recovery", "signup", "magiclink", "email_change"] as const;
type AllowedOtpType = (typeof allowedOtpTypes)[number];

function safeInternalPath(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const requestedType = requestUrl.searchParams.get("type");
  const next = safeInternalPath(requestUrl.searchParams.get("next"));
  const supabase = await createClient();

  let verifiedType: AllowedOtpType | null = null;
  let authError: { message: string } | null = null;

  if (code) {
    const result = await supabase.auth.exchangeCodeForSession(code);
    authError = result.error;
  } else if (tokenHash && requestedType && allowedOtpTypes.includes(requestedType as AllowedOtpType)) {
    verifiedType = requestedType as AllowedOtpType;
    const result = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: verifiedType });
    authError = result.error;
  } else {
    authError = { message: "The email link did not contain a supported authentication token." };
  }

  if (authError) {
    console.warn("[AuthCallback] Email authentication failed:", authError.message);
    const errorPath = requestedType === "recovery" || next === "/reset-password"
      ? "/forgot-password?error=link_invalid"
      : "/login?error=auth_callback";
    return NextResponse.redirect(new URL(errorPath, requestUrl.origin));
  }

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return NextResponse.redirect(new URL("/login?error=auth_callback", requestUrl.origin));
  }

  if (verifiedType === "recovery" || requestedType === "recovery" || next === "/reset-password") {
    return NextResponse.redirect(new URL("/reset-password", requestUrl.origin));
  }

  let invitationId: unknown = user.user_metadata?.practice_invitation_id;
  const hasInvitationMetadata = typeof invitationId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(invitationId);

  // Some Supabase invite-link flows establish a verified session but omit custom
  // user metadata. Recover only when exactly one live invitation matches this
  // verified email; never guess between invitations from different clinics.
  if (!hasInvitationMetadata && user.email && user.email_confirmed_at) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) {
      console.error("[AuthCallback] Invitation recovery unavailable: server configuration missing.");
      return NextResponse.redirect(new URL("/login?error=account_setup", requestUrl.origin));
    }
    const admin = createSupabaseClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const { data: matches, error: lookupError } = await admin
      .from("practice_invitations")
      .select("id")
      .eq("email", user.email.trim().toLowerCase())
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString())
      .limit(2);
    if (lookupError) {
      console.error("[AuthCallback] Could not recover pending invitation:", lookupError.message);
      return NextResponse.redirect(new URL("/team?invitation_error=1", requestUrl.origin));
    }
    if ((matches?.length ?? 0) > 1) {
      return NextResponse.redirect(new URL("/login?error=multiple_invitations", requestUrl.origin));
    }
    if (matches?.length === 1) invitationId = matches[0].id;
  }

  const validInvitationId = typeof invitationId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(invitationId) ? invitationId : null;
  if (validInvitationId) {
    const { error: invitationError } = await supabase.rpc("accept_practice_invitation", {
      target_invitation: validInvitationId,
    });
    if (invitationError) {
      console.error("[AuthCallback] Secure invitation acceptance failed:", invitationError.message);
      return NextResponse.redirect(new URL("/team?invitation_error=1", requestUrl.origin));
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) {
      console.error("[AuthCallback] First-time setup unavailable: server configuration missing.");
      return NextResponse.redirect(new URL("/login?error=account_setup", requestUrl.origin));
    }
    const admin = createSupabaseClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const { error: setupError } = await admin.auth.admin.updateUserById(user.id, {
      app_metadata: { ...(user.app_metadata ?? {}), password_setup_required: true },
      user_metadata: { ...(user.user_metadata ?? {}), practice_invitation_id: null },
    });
    if (setupError) {
      console.error("[AuthCallback] Could not mark first-time password setup as required:", setupError.message);
      return NextResponse.redirect(new URL("/login?error=account_setup", requestUrl.origin));
    }
    return NextResponse.redirect(new URL("/set-password", requestUrl.origin));
  }

  return NextResponse.redirect(new URL(next, requestUrl.origin));
}
