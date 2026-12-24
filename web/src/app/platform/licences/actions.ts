"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const allowedDurations = [3, 6, 9, 12];

function parseLicenceTerm(formData: FormData) {
  const type = String(formData.get("plan_type") ?? "months");
  if (type === "months") {
    const months = Number(formData.get("plan_months"));
    if (!allowedDurations.includes(months)) throw new Error("Choose 3, 6, 9 or 12 months.");
    return { plan_months: months, plan_days: null as number | null, amount: months, type };
  }
  if (type === "days") {
    const days = Number(formData.get("custom_days"));
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      throw new Error("Enter a custom licence duration from 1 to 3650 days.");
    }
    return { plan_months: null, plan_days: days, amount: days, type };
  }
  throw new Error("Choose a month-based or custom-day licence.");
}

function parseStartDate(value: FormDataEntryValue | null) {
  const raw = String(value ?? "");
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(raw)) throw new Error("Choose a valid licence start date.");
  const date = new Date(raw + "T00:00:00.000Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== raw) {
    throw new Error("Choose a valid licence start date.");
  }
  return date;
}

function addLicenceTerm(start: Date, term: ReturnType<typeof parseLicenceTerm>) {
  if (term.type === "days") {
    const expiry = new Date(start);
    expiry.setUTCDate(expiry.getUTCDate() + term.amount);
    return expiry;
  }
  return addCalendarMonths(start, term.amount);
}


function logClinicProvisioningFailure(stage: string, error: unknown) {
  const value = error && typeof error === "object" ? error as Record<string, unknown> : {};
  console.error("[ClinicLicence] provisioning step failed", {
    stage,
    code: typeof value.code === "string" ? value.code : undefined,
    message: typeof value.message === "string" ? value.message : error instanceof Error ? error.message : "Unknown error",
    details: typeof value.details === "string" ? value.details : undefined,
    hint: typeof value.hint === "string" ? value.hint : undefined
  });
}


function addCalendarMonths(from: Date, months: number) {
  const result = new Date(from);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

async function requirePlatformAdmin() {
  const auth = await createClient();
  const { data: { user }, error } = await auth.auth.getUser();
  if (error || !user?.email) redirect("/login");

  const allowlist = (process.env.POCKETDENTAL_PLATFORM_ADMIN_EMAILS ?? "")
    .split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  if (!allowlist.includes(user.email.toLowerCase())) {
    throw new Error("This account is not authorized to access PocketDental PRO licence administration.");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Platform administration is not configured. Add the Supabase service-role key as a server-only secret.");
  const admin = createSupabaseClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
  });
  return { user, admin };
}

export async function createLicensedClinic(formData: FormData) {
  const name = String(formData.get("clinic_name") ?? "").trim();
  const email = String(formData.get("owner_email") ?? "").trim().toLowerCase();
  if (name.length < 2 || name.length > 120) throw new Error("Enter a clinic name between 2 and 120 characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid clinic owner's email.");
  const term = parseLicenceTerm(formData);
  const startsAt = parseStartDate(formData.get("starts_at"));
  const expiresAt = addLicenceTerm(startsAt, term);

  const { user, admin } = await requirePlatformAdmin();
  try {
  
    const { data: practice, error: practiceError } = await admin
      .from("practices").insert({ name }).select("id").single();
    if (practiceError || !practice) {
      logClinicProvisioningFailure("insert_practice", practiceError ?? new Error("No clinic row returned"));
      throw new Error(practiceError?.message ?? "Clinic creation failed.");
    }
  
    const cleanup = async () => {
      const { error } = await admin.from("practices").delete().eq("id", practice.id);
      if (error) {
        console.error("[ClinicLicence] rollback failed", { practiceId: practice.id, error: error.message });
        throw new Error(
          "Automatic clinic rollback failed. Do not retry this clinic creation until the platform administrator verifies clinic " +
          practice.id + ". Database error: " + error.message
        );
      }
    };
    const { error: licenseError } = await admin.from("practice_licenses").insert({
      practice_id: practice.id,
      plan_months: term.plan_months,
      plan_days: term.plan_days,
      status: "active",
      starts_at: startsAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      created_by: user.id
    });
    if (licenseError) {
      logClinicProvisioningFailure("insert_practice_license", licenseError);
      await cleanup();
      throw new Error("Clinic was not licensed: " + licenseError.message);
    }
  
    let existingUser: { id: string; email?: string } | undefined;
    let userPage = 1;
    while (true) {
      const { data: authUsers, error: usersError } = await admin.auth.admin.listUsers({
        page: userPage,
        perPage: 1000
      });
      if (usersError) {
        logClinicProvisioningFailure("list_auth_users", usersError);
        await cleanup();
        throw new Error("Could not check whether the clinic owner already has a PocketDental account: " + usersError.message);
      }
  
      existingUser = authUsers.users.find(item => item.email?.toLowerCase() === email);
      if (existingUser || !authUsers.nextPage) break;
      userPage = authUsers.nextPage;
    }
  
    if (existingUser) {
      const { error: memberError } = await admin.from("practice_members").insert({
        practice_id: practice.id, user_id: existingUser.id, role: "owner", is_active: true
      });
      if (memberError) {
        logClinicProvisioningFailure("insert_owner_membership", memberError);
        await cleanup();
        throw new Error("Could not attach the existing account as clinic owner: " + memberError.message);
      }
      const { error: auditError } = await admin.from("audit_logs").insert({
          practice_id: practice.id,
          actor_user_id: user.id,
          action: "platform_clinic_licensed",
          entity_type: "practice",
          entity_id: practice.id,
          details: { plan_months: term.plan_months, plan_days: term.plan_days, starts_at: startsAt.toISOString(), expires_at: expiresAt.toISOString(), owner_email: email }
        });
        if (auditError) {
          logClinicProvisioningFailure("insert_audit_log", auditError);
          await cleanup();
          throw new Error("Clinic creation was rolled back because its audit record could not be saved: " + auditError.message);
        }
    } else {
      const { data: invitation, error: invitationError } = await admin
        .from("practice_invitations")
        .insert({
          practice_id: practice.id,
          email,
          role: "owner",
          invited_by: user.id,
          status: "pending"
        }).select("id").single();
  
      if (invitationError || !invitation) {
        logClinicProvisioningFailure("insert_practice_invitation", invitationError ?? new Error("No invitation row returned"));
        await cleanup();
        throw new Error("Could not create the owner invitation: " + (invitationError?.message ?? "No invitation returned."));
      }
  
      const { error: auditError } = await admin.from("audit_logs").insert({
          practice_id: practice.id,
          actor_user_id: user.id,
          action: "platform_clinic_licensed",
          entity_type: "practice",
          entity_id: practice.id,
          details: { plan_months: term.plan_months, plan_days: term.plan_days, starts_at: startsAt.toISOString(), expires_at: expiresAt.toISOString(), owner_email: email }
        });
        if (auditError) {
          logClinicProvisioningFailure("insert_audit_log_new_owner", auditError);
          await cleanup();
          throw new Error("Clinic creation was rolled back because its audit record could not be saved: " + auditError.message);
        }
  
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
      if (!siteUrl) {
        logClinicProvisioningFailure("missing_site_url", new Error("NEXT_PUBLIC_SITE_URL is not configured"));
        await cleanup();
        throw new Error("NEXT_PUBLIC_SITE_URL is missing; the clinic was rolled back.");
      }
      let redirectTo: string;
      try {
        redirectTo = new URL("/auth/callback?next=/team", siteUrl).toString();
      } catch (error) {
        logClinicProvisioningFailure("build_invitation_redirect_url", error);
        await cleanup();
        throw new Error("Clinic was rolled back because the invitation URL is invalid: " + (error instanceof Error ? error.message : "Invalid URL"));
      }
      const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
        redirectTo,
        data: { practice_invitation_id: invitation.id }
      });
      if (inviteError) {
        // Email delivery is a separate operation: preserve the clinic, licence,
        // audit record and pending invitation so the administrator can retry.
        logClinicProvisioningFailure("send_owner_invitation", inviteError);
        redirect("/platform/licences?warning=" + encodeURIComponent(
          "Clinic and licence were created, but the owner invitation email was not sent: " +
          inviteError.message + ". Use the pending invitation section to retry after email delivery is available."
        ));
      }
    }
  
    revalidatePath("/platform/licences");
    redirect("/platform/licences?created=1");
  } catch (error) {
    const digest = error && typeof error === "object" ? (error as { digest?: unknown }).digest : undefined;
    if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT")) throw error;
    const message = error instanceof Error ? error.message : "Unexpected clinic provisioning error.";
    console.error("[ClinicLicence] action failed", { message });
    redirect("/platform/licences?error=" + encodeURIComponent(message.slice(0, 240)));
  }
}

export async function resendClinicOwnerInvitation(formData: FormData) {
  const invitationId = String(formData.get("invitation_id") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(invitationId)) {
    throw new Error("Invalid owner invitation.");
  }

  const { user, admin } = await requirePlatformAdmin();
  const { data: invitation, error: lookupError } = await admin
    .from("practice_invitations")
    .select("id, email, practice_id, role, status, expires_at")
    .eq("id", invitationId)
    .eq("role", "owner")
    .eq("status", "pending")
    .maybeSingle();

  if (lookupError || !invitation) {
    redirect("/platform/licences?inviteError=" + encodeURIComponent(
      "The pending owner invitation could not be found. Reload the page and verify its status."
    ));
  }
  if (new Date(invitation.expires_at).getTime() <= Date.now()) {
    redirect("/platform/licences?inviteError=" + encodeURIComponent(
      "This invitation has expired. A new invitation must be created before it can be sent."
    ));
  }

  // If the owner has registered since this pending invitation was created,
  // attach that verified identity instead of calling inviteUserByEmail again.
  let existingOwner: { id: string; email_confirmed_at?: string | null } | undefined;
  let userPage = 1;
  while (true) {
    const { data: authUsers, error: usersError } = await admin.auth.admin.listUsers({
      page: userPage,
      perPage: 1000
    });
    if (usersError) {
      logClinicProvisioningFailure("lookup_existing_owner_for_pending_invitation", usersError);
      redirect("/platform/licences?inviteError=" + encodeURIComponent(
        "Could not check the existing owner account. The invitation and licence remain unchanged."
      ));
    }
    existingOwner = authUsers.users.find(item => item.email?.toLowerCase() === invitation.email.toLowerCase());
    if (existingOwner || !authUsers.nextPage) break;
    userPage = authUsers.nextPage;
  }

  if (existingOwner) {
    if (!existingOwner.email_confirmed_at) {
      redirect("/platform/licences?inviteError=" + encodeURIComponent(
        "This email already has an account, but its email is not verified. The owner must sign in and complete email verification before clinic access can be linked."
      ));
    }

    const { error: memberError } = await admin.from("practice_members").upsert({
      practice_id: invitation.practice_id,
      user_id: existingOwner.id,
      role: "owner",
      is_active: true
    }, { onConflict: "practice_id,user_id" });
    if (memberError) {
      logClinicProvisioningFailure("attach_existing_owner_membership", memberError);
      redirect("/platform/licences?inviteError=" + encodeURIComponent(
        "The existing account was found, but could not be linked as clinic owner. The pending invitation and licence remain intact."
      ));
    }

    const { error: acceptedError } = await admin.from("practice_invitations")
      .update({ status: "accepted", accepted_user_id: existingOwner.id })
      .eq("id", invitation.id)
      .eq("status", "pending");
    if (acceptedError) {
      logClinicProvisioningFailure("mark_existing_owner_invitation_accepted", acceptedError);
      redirect("/platform/licences?inviteError=" + encodeURIComponent(
        "The account was linked, but the invitation status could not be updated. Contact the platform administrator before retrying."
      ));
    }

    const { error: auditError } = await admin.from("audit_logs").insert({
      practice_id: invitation.practice_id,
      actor_user_id: user.id,
      action: "platform_existing_owner_linked",
      entity_type: "practice_invitation",
      entity_id: invitation.id,
      details: { email: invitation.email, role: "owner" }
    });
    if (auditError) {
      logClinicProvisioningFailure("audit_existing_owner_link", auditError);
      redirect("/platform/licences?inviteError=" + encodeURIComponent(
        "The existing account was linked, but the audit record failed. Stop and contact the platform administrator."
      ));
    }

    revalidatePath("/platform/licences");
    redirect("/platform/licences?linked=1");
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) {
    redirect("/platform/licences?inviteError=" + encodeURIComponent(
      "The staging site URL is not configured, so the invitation was not sent."
    ));
  }

  let redirectTo: string;
  try {
    redirectTo = new URL("/auth/callback?next=/team", siteUrl).toString();
  } catch {
    redirect("/platform/licences?inviteError=" + encodeURIComponent(
      "The staging invitation URL is invalid. The invitation was not sent."
    ));
  }

  const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(invitation.email, {
    redirectTo,
    data: { practice_invitation_id: invitation.id }
  });
  if (inviteError) {
    logClinicProvisioningFailure("resend_owner_invitation", inviteError);
    redirect("/platform/licences?inviteError=" + encodeURIComponent(
      "Invitation email was not sent: " + inviteError.message +
      ". The clinic, licence and pending invitation remain intact."
    ));
  }

  revalidatePath("/platform/licences");
  redirect("/platform/licences?sent=1");
}

export async function updateClinicLicence(formData: FormData) {
  const practiceId = String(formData.get("practice_id") ?? "");
  const action = String(formData.get("licence_action") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(practiceId)) throw new Error("Invalid clinic reference.");
  if (!["renew", "suspend", "activate"].includes(action)) throw new Error("Invalid licence action.");
  const term = action === "renew" ? parseLicenceTerm(formData) : null;
  const startsAt = action === "renew" ? parseStartDate(formData.get("starts_at")) : null;

  const { user, admin } = await requirePlatformAdmin();
  const { data: current, error: lookupError } = await admin
    .from("practice_licenses")
    .select("id, status, plan_months, plan_days, starts_at, expires_at, access_until, updated_at")
    .eq("practice_id", practiceId)
    .maybeSingle();
  if (lookupError || !current) throw new Error("Could not find this clinic's licence.");

  let update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (action === "suspend") update.status = "suspended";
  if (action === "activate") {
    if (current.expires_at && new Date(current.expires_at).getTime() <= Date.now()) {
      throw new Error("This licence has expired. Renew it to restore clinic access.");
    }
    update.status = "active";
  }
  if (action === "renew" && term && startsAt) {
    const now = new Date();
    const existingStartIsActive = !current.starts_at || new Date(current.starts_at).getTime() <= now.getTime();
    const carriedAccessUntil = current.access_until && new Date(current.access_until).getTime() > now.getTime()
      ? current.access_until
      : existingStartIsActive && current.expires_at && new Date(current.expires_at).getTime() > now.getTime()
        ? current.expires_at
        : null;
    update = {
      status: "active",
      plan_months: term.plan_months,
      plan_days: term.plan_days,
      starts_at: startsAt.toISOString(),
      expires_at: addLicenceTerm(startsAt, term).toISOString(),
      access_until: carriedAccessUntil,
      updated_at: now.toISOString()
    };
  }

  // Compare the version read above so two platform administrators cannot silently
  // overwrite one another's licence changes.
  const { data: updated, error: updateError } = await admin
    .from("practice_licenses")
    .update(update)
    .eq("id", current.id)
    .eq("updated_at", current.updated_at)
    .select("id")
    .maybeSingle();
  if (updateError) throw new Error("Licence update failed: " + updateError.message);
  if (!updated) throw new Error("Another administrator changed this clinic licence. Reload the page and try again.");

  const { error: auditError } = await admin.from("audit_logs").insert({
    practice_id: practiceId,
    actor_user_id: user.id,
    action: "platform_clinic_licence_" + action,
    entity_type: "practice_license",
    entity_id: current.id,
    details: update
  });
  if (auditError) {
    const { data: restored, error: rollbackError } = await admin.from("practice_licenses").update({
      status: current.status,
      plan_months: current.plan_months,
      plan_days: current.plan_days,
      starts_at: current.starts_at,
      expires_at: current.expires_at,
      access_until: current.access_until,
      updated_at: current.updated_at
    }).eq("id", current.id).eq("updated_at", String(update.updated_at)).select("id").maybeSingle();
    if (rollbackError || !restored) {
      console.error("[ClinicLicence] licence rollback failed", {
        practiceId,
        rollbackError: rollbackError?.message ?? "Licence row changed before rollback could be applied"
      });
      throw new Error("The licence changed, but its audit record failed and automatic rollback could not safely complete. Stop further changes and contact the platform administrator.");
    }
    throw new Error("Licence change was rolled back because its audit record could not be saved: " + auditError.message);
  }

  revalidatePath("/platform/licences");
  redirect("/platform/licences?saved=1");
}
