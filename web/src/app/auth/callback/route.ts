import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = requestUrl.searchParams.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const { data: { user } } = await supabase.auth.getUser();
      const invitationId = user?.user_metadata?.practice_invitation_id;
      if (typeof invitationId === "string" && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(invitationId)) {
        const { error: invitationError } = await supabase.rpc("accept_practice_invitation", {
          target_invitation: invitationId
        });
        if (invitationError) {
          return NextResponse.redirect(new URL("/team?invitation_error=1", requestUrl.origin));
        }
      }
      return NextResponse.redirect(new URL(safeNext, requestUrl.origin));
    }
  }
  return NextResponse.redirect(new URL("/login?error=auth_callback", requestUrl.origin));
}
