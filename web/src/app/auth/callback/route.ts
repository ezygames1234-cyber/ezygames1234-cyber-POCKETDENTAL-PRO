import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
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
        if (invitationError || !user) {
          return NextResponse.redirect(new URL("/team?invitation_error=1", requestUrl.origin));
        }

        const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (!url || !serviceKey) {
          console.error("[AuthCallback] First-time setup could not be initialized: server configuration missing.");
          return NextResponse.redirect(new URL("/login?error=account_setup", requestUrl.origin));
        }

        const admin = createSupabaseClient(url, serviceKey, {
          auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
        });
        const { error: setupError } = await admin.auth.admin.updateUserById(user.id, {
          app_metadata: {
            ...(user.app_metadata ?? {}),
            password_setup_required: true
          },
          user_metadata: {
            ...(user.user_metadata ?? {}),
            practice_invitation_id: null
          }
        });
        if (setupError) {
          console.error("[AuthCallback] Could not mark first-time password setup as required:", setupError.message);
          return NextResponse.redirect(new URL("/login?error=account_setup", requestUrl.origin));
        }

        return NextResponse.redirect(new URL("/set-password", requestUrl.origin));
      }

      return NextResponse.redirect(new URL(safeNext, requestUrl.origin));
    }
  }

  return NextResponse.redirect(new URL("/login?error=auth_callback", requestUrl.origin));
}
