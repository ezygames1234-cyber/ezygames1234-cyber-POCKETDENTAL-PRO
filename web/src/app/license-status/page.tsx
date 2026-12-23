import { redirect } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

function dateLabel(value: string | null) {
  if (!value) return "No expiry date";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Kolkata"
  }).format(new Date(value));
}

export default async function LicenceStatusPage() {
  const auth = await createClient();
  const { data: { user }, error } = await auth.auth.getUser();
  if (error || !user) redirect("/login");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return <main className="auth-shell"><section className="auth-card">
      <h1>Clinic access unavailable</h1>
      <p className="auth-intro">Your clinic access could not be verified. Please contact PocketDental PRO support.</p>
    </section></main>;
  }

  const admin = createSupabaseClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
  });
  const { data: memberships, error: membershipError } = await admin
    .from("practice_members").select("practice_id, is_active")
    .eq("user_id", user.id);
  if (membershipError) throw new Error("Could not verify clinic membership.");
  if (!memberships?.length) redirect("/setup/clinic");

  const ids = memberships.map(row => row.practice_id);
  const [{ data: practices }, { data: licences }] = await Promise.all([
    admin.from("practices").select("id, name").in("id", ids),
    admin.from("practice_licenses").select("practice_id, status, plan_months, expires_at").in("practice_id", ids)
  ]);
  const practiceById = new Map((practices ?? []).map(row => [row.id, row]));
  const licenceByPractice = new Map((licences ?? []).map(row => [row.practice_id, row]));
  const rows = memberships.map(member => ({
    practice: practiceById.get(member.practice_id),
    memberActive: member.is_active,
    licence: licenceByPractice.get(member.practice_id)
  }));
  const hasActive = rows.some(row => row.memberActive && row.licence?.status === "active" &&
    (!row.licence.expires_at || new Date(row.licence.expires_at).getTime() > Date.now()));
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
