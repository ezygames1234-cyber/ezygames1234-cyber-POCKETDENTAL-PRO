import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { inviteTeamMember, updateTeamMember } from "./actions";
import DesktopTeamPage from "./desktop-page";

const roleLabels: Record<string, string> = {
  owner: "Owner", admin: "Administrator", dentist: "Dentist",
  receptionist: "Receptionist", assistant: "Dental assistant", accountant: "Accountant"
};

const inviteErrorMessages: Record<string, string> = {
  configuration: "Invitation setup is incomplete. Check the production Supabase secret and site URL settings.",
  admin_client: "The server could not initialize the secure Supabase invitation client.",
  database_insert: "The invitation could not be saved. Check the practice_invitations database permissions and migration.",
  site_url: "The clinic website URL is missing or invalid in the production settings.",
  supabase_auth: "Supabase Auth could not send the invitation. Check Auth email settings and the server logs.",
  duplicate: "A pending invitation already exists for this email address."
};

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ saved?: string; invited?: string; invitation_error?: string; invite_error?: string }> }) {
  if (process.env.POCKETDENTAL_DESKTOP_MODE === "1") return <DesktopTeamPage />;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("practice_members").select("practice_id, role")
    .eq("user_id", user.id).eq("is_active", true).limit(1).maybeSingle();
  if (membershipError || !membership) redirect("/setup/clinic");

  const canManage = ["owner", "admin"].includes(membership.role);
  const [memberResult, params, invitationResult] = await Promise.all([
    supabase.from("practice_members").select("id, user_id, role, is_active, created_at")
      .eq("practice_id", membership.practice_id).order("created_at", { ascending: true }),
    searchParams,
    canManage ? supabase.from("practice_invitations")
      .select("id,email,role,status,expires_at,created_at")
      .eq("practice_id", membership.practice_id).order("created_at", { ascending: false }).limit(20)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (memberResult.error) throw new Error("Could not load clinic team. Please verify your team access migration.");
  if (invitationResult.error) throw new Error("Could not load staff invitations. Please apply migration 0019.");
  const members = memberResult.data ?? [];
  const invitations = invitationResult.data ?? [];
  const activeCount = members.filter(member => member.is_active).length;

  return <main className="patients-shell">
    <header className="patients-header"><div>
      <Link href="/" className="patients-back">← Back to workspace</Link>
      <p className="patients-eyebrow">CLINIC MANAGEMENT</p><h1>Team &amp; access</h1>
      <p className="patients-subtitle">Invite staff, review clinic memberships and control workspace access.</p>
    </div><span className="patients-count">{activeCount} active members</span></header>

    {params.saved && <div className="patients-success" role="status">Staff access updated successfully.</div>}
    {params.invited && <div className="patients-success" role="status">Invitation email sent. It expires in 7 days.</div>}
    {params.invite_error && <div className="auth-error" role="alert">{inviteErrorMessages[params.invite_error] ?? "The invitation failed. Check the latest [TeamInvite] error in Cloudflare logs."}</div>}
    {params.invitation_error && <div className="auth-error" role="alert">The invitation could not be accepted. Sign in using the invited email or ask the clinic owner to resend it.</div>}

    {canManage && <section className="patients-card">
      <div className="patients-card-head"><div><h2>Invite a staff member</h2><p>Send a secure, time-limited invitation to the staff member's own email address.</p></div></div>
      <form action={inviteTeamMember} className="team-edit-form">
        <label>Staff email<input name="email" type="email" required maxLength={254} placeholder="staff@example.com" /></label>
        <label>Clinic role<select name="role" defaultValue="receptionist">
          {membership.role === "owner" && <option value="admin">Administrator</option>}
          <option value="dentist">Dentist</option><option value="receptionist">Receptionist</option>
          <option value="assistant">Dental assistant</option><option value="accountant">Accountant</option>
        </select></label>
        <button className="patient-submit" type="submit">Send invitation</button>
      </form>
      <p className="settings-readonly">Invitations expire after 7 days. Staff create their own password through the secure Supabase invitation link.</p>
    </section>}

    {canManage && <section className="patients-card">
      <div className="patients-card-head"><div><h2>Recent invitations</h2><p>Latest 20 invitations for this clinic.</p></div></div>
      {invitations.length ? <div className="clinical-note-list">{invitations.map(invite => <article className="clinical-note" key={invite.id}>
        <div className="team-member-head"><div><strong>{invite.email}</strong><span>{roleLabels[invite.role] ?? invite.role}</span></div>
          <span className={invite.status === "accepted" ? "branch-active" : "branch-inactive"}>{invite.status}</span></div>
        <p>Expires: {new Date(invite.expires_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
      </article>)}</div> : <p className="patient-empty">No invitations sent yet.</p>}
    </section>}

    <section className="patients-card"><div className="patients-card-head"><div><h2>Clinic team</h2><p>Only active owners and administrators can change staff roles or access.</p></div></div>
      {members.length ? <div className="clinical-note-list">{members.map(member => {
        const isOwner = member.role === "owner"; const isSelf = member.user_id === user.id;
        return <article className="clinical-note" key={member.id}>
          <div className="team-member-head"><div><strong>{roleLabels[member.role] ?? member.role}</strong><span>{isOwner ? "Protected clinic owner" : member.is_active ? "Active access" : "Access disabled"}</span></div>
            <span className={member.is_active ? "branch-active" : "branch-inactive"}>{member.is_active ? "Active" : "Disabled"}</span></div>
          <p><b>Member ID:</b> {member.user_id.slice(0, 8).toUpperCase()} · <b>Added:</b> {new Date(member.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
          {canManage && !isOwner && !isSelf && <form action={updateTeamMember} className="team-edit-form">
            <input type="hidden" name="member_id" value={member.id}/>
            <label>Role<select name="role" defaultValue={member.role}>
              <option value="admin" disabled={membership.role !== "owner"}>Administrator</option>
              <option value="dentist">Dentist</option><option value="receptionist">Receptionist</option>
              <option value="assistant">Dental assistant</option><option value="accountant">Accountant</option>
            </select></label>
            <label>Access<select name="active" defaultValue={String(member.is_active)}>
              <option value="true">Active</option><option value="false">Disabled</option>
            </select></label>
            <button className="patient-submit" type="submit">Save changes</button>
          </form>}
          {isSelf && <p className="settings-readonly">Your own access is protected from changes on this page.</p>}
        </article>;
      })}</div> : <p className="patient-empty">No staff memberships found.</p>}
    </section>
    <p className="patients-footnote">Invitation acceptance is matched to the verified email address. Role changes and invitation acceptance are recorded in the clinic audit log.</p>
  </main>;
}
