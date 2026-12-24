import { redirect } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

function dateLabel(value: string | null) {
  if (!value) return "No expiry date";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Expiry date unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Kolkata"
  }).format(date);
}

function logQueryError(stage: string, error: { code?: string; message?: string } | null) {
  if (!error) return;
  // Never log user email, clinic names, identifiers, or credentials.
  console.error("[license-status] database query failed", {
    stage,
    code: error.code ?? "unknown",
    message: error.message ?? "No database error message"
  });
}

export default async function LicenceStatusPage() {
  console.info("[license-status] stage=auth_start");
  const auth = await createClient();
  let user = null;
  try {
    const { data, error } = await auth.auth.getUser();
    if (error) console.error("[license-status] auth lookup failed", { message: error.message });
    user = data.user;
  } catch (authError) {
    console.warn("[license-status] auth lookup returned no usable session", {
      message: authError instanceof Error ? authError.message : "Unknown auth error"
    });
  }
  if (!user) redirect("/login");
  console.info("[license-status] stage=auth_ok");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return <main className="auth-shell"><section className="auth-card">
      <h1>Clinic access unavailable</h1>
      <p className="auth-intro">Your clinic access could not be verified. Please contact PocketDental PRO support.</p>
    </section></main>;
  }

  console.info("[license-status] stage=admin_client_start");
  const admin = createSupabaseClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
  });
  console.info("[license-status] stage=admin_client_ready");
  const { data: memberships, error: membershipError } = await admin
    .from("practice_members").select("practice_id, is_active")
    .eq("user_id", user.id);
  logQueryError("memberships", membershipError);
  if (membershipError) throw new Error("Could not verify clinic membership.");
  console.info("[license-status] stage=memberships_loaded", { count: memberships?.length ?? 0 });
  if (!memberships?.length) redirect("/setup/clinic");

  const ids = memberships.map(row => row.practice_id);
  const [practiceResult, licenceResult] = await Promise.all([
    admin.from("practices").select("id, name").in("id", ids),
    admin.from("practice_licenses").select("practice_id, status, plan_months, expires_at").in("practice_id", ids)
  ]);
  logQueryError("practices", practiceResult.error);
  logQueryError("practice_licenses", licenceResult.error);
  if (practiceResult.error || licenceResult.error) {
    throw new Error("Could not load clinic licence details.");
  }
  const practices = practiceResult.data;
  const licences = licenceResult.data;
  console.info("[license-status] stage=clinic_and_licences_loaded", {
    practiceCount: practices?.length ?? 0,
    licenceCount: licences?.length ?? 0
  });
  const practiceById = new Map((practices ?? []).map(row => [row.id, row]));
  const licenceByPractice = new Map((licences ?? []).map(row => [row.practice_id, row]));
  const rows = memberships.map(member => ({
    practice: practiceById.get(member.practice_id),
    memberActive: member.is_active,
    licence: licenceByPractice.get(member.practice_id)
  }));
  const hasActive = rows.some(row => row.memberActive && row.licence?.status === "active" &&
    (!row.licence.expires_at || new Date(row.licence.expires_at).getTime() > Date.now()));
  console.info("[license-status] stage=access_decision", { hasActiveLicence: hasActive, membershipCount: rows.length });
  if (hasActive) redirect("/");

  return <main className="auth-shell"><section className="auth-card">
    <div className="auth-brand"><span className="auth-mark">✚</span><div><b>POCKETDENTAL PRO</b><small>CLINIC LICENCE</small></div></div>
    <p className="auth-eyebrow">SUBSCRIPTION ACCESS</p>
    <h1>Clinic licence expired or suspended</h1>
    <p className="auth-intro">Your sign-in is valid, but the clinics linked to this account do not currently have an active licence. Clinical and business workspace access is paused. Your clinic records have not been deleted.</p>
    <div className="setup-details">{rows.map((row, index) => {
      const expired = Boolean(row.licence?.expires_at && new Date(row.licence.expires_at).getTime() <= Date.now());
      const state = !row.memberActive ? "Membership disabled" : row.licence?.status === "suspended" ? "Suspended" : expired ? "Expired" : "Licence unavailable";
      return <div key={index} style={{display:"contents"}}>
        <b>{row.practice?.name ?? "Clinic"}</b>
        <span>{state} · {row.licence?.plan_months ? row.licence.plan_months + "-month plan" : "No term plan"} · Expires {dateLabel(row.licence?.expires_at ?? null)}</span>
      </div>;
    })}</div>
    <p className="auth-intro">Contact SVANAM SOFTS to renew or restore the relevant clinic licence. Renewing one clinic does not change licences for your other clinics.</p>
    <div className="auth-company">Signed in as <b>{user.email}</b></div>
  </section></main>;
}
