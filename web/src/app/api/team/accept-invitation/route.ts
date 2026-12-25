import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Please sign in again to finish clinic access setup." }, { status: 401 });
  }
  if (!user.email || !user.email_confirmed_at) {
    return NextResponse.json({ error: "Verify the invited email address before joining the clinic." }, { status: 403 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("[InvitationAcceptance] Missing server-side Supabase configuration.");
    return NextResponse.json({ error: "Clinic access setup is temporarily unavailable. Contact the clinic administrator." }, { status: 500 });
  }

  const admin = createSupabaseClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const email = user.email.trim().toLowerCase();
  const { data: invitations, error: lookupError } = await admin
    .from("practice_invitations")
    .select("id")
    .eq("email", email)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(2);

  if (lookupError) {
    console.error("[InvitationAcceptance] Could not find pending invitation:", lookupError.message);
    return NextResponse.json({ error: "Could not verify your clinic invitation. Please contact the clinic owner." }, { status: 500 });
  }

  if (!invitations?.length) {
    // Ordinary clinic members have no pending invitation; their existing access is unchanged.
    return NextResponse.json({ accepted: false });
  }
  if (invitations.length !== 1) {
    return NextResponse.json({ error: "More than one pending clinic invitation uses this email. Ask the clinic owner to resolve the invitations before signing in again." }, { status: 409 });
  }

  const { error: acceptError } = await supabase.rpc("accept_practice_invitation", {
    target_invitation: invitations[0].id,
  });
  if (acceptError) {
    console.error("[InvitationAcceptance] Secure invitation acceptance failed:", acceptError.message);
    return NextResponse.json({ error: "Your clinic invitation could not be accepted. Ask the clinic owner to check that the invitation is still valid." }, { status: 409 });
  }

  return NextResponse.json({ accepted: true });
}
