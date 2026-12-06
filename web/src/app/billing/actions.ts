"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function getBillingContext(practiceId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!practiceId) throw new Error("Select a clinic before continuing.");
  const { data: memberships, error } = await supabase.from("practice_members")
    .select("practice_id, role").eq("user_id", user.id).eq("is_active", true).limit(100);
  if (error || !memberships?.length) redirect("/setup/clinic");
  const member = memberships.find(candidate => candidate.practice_id === practiceId);
  if (!member) throw new Error("The selected clinic is not available to this account.");
  if (!["owner", "admin", "receptionist", "accountant"].includes(member.role)) {
    throw new Error("Your role in this clinic cannot manage billing.");
  }
  return { supabase, user, member };
}

function toPaise(value: string) {
  const normalized = value.trim().replace(/[₹,\s]/g, "");
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(normalized)) throw new Error("Enter a valid amount in rupees.");
  const amount = Math.round(Number(normalized) * 100);
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1000000000) {
    throw new Error("Amount must be greater than zero and within the supported limit.");
  }
  return amount;
}

export async function createInvoice(formData: FormData) {
  const practiceId = String(formData.get("practice_id") ?? "").trim();
  const { supabase, user, member } = await getBillingContext(practiceId);
  const patientId = String(formData.get("patient_id") ?? "").trim();
  const sourceSurfaceItemId = String(formData.get("source_surface_item_id") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const subtotal = toPaise(String(formData.get("subtotal_rupees") ?? ""));
  const gst = Number(formData.get("gst_percent") ?? 0);
  const dueDate = String(formData.get("due_date") ?? "").trim();
  if (!patientId || description.length < 2 || description.length > 300) throw new Error("Select a patient and enter an invoice description.");
  if (!Number.isFinite(gst) || gst < 0 || gst > 28 || !Number.isInteger(gst * 100)) throw new Error("GST must be between 0 and 28 percent.");
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) throw new Error("Choose a valid due date.");
  const { data: patient, error: patientError } = await supabase.from("patients")
    .select("id, branch_id").eq("id", patientId).eq("practice_id", member.practice_id).is("archived_at", null).maybeSingle();
  if (patientError || !patient) throw new Error("Select an active patient from this clinic.");
  if (sourceSurfaceItemId) {
    const { data: allowed, error: sourceError } = await supabase.rpc("can_invoice_completed_surface_item", {
      target_item_id: sourceSurfaceItemId,
      target_patient_id: patientId,
      target_practice_id: member.practice_id
    });
    if (sourceError || allowed !== true) {
      throw new Error("The linked FDI chart entry is not a completed procedure for this patient or your billing role cannot access it.");
    }
  }
  const invoiceNumber = `INV-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 6).toUpperCase()}`;
  const { data: invoice, error } = await supabase.from("invoices").insert({
    practice_id: member.practice_id, branch_id: patient.branch_id, patient_id: patientId,
    invoice_number: invoiceNumber, description, subtotal_paise: subtotal,
    gst_bps: Math.round(gst * 100), due_date: dueDate || null, created_by: user.id,
    source_surface_item_id: sourceSurfaceItemId || null
  }).select("id").single();
  if (error?.code === "23505" && sourceSurfaceItemId) redirect(`/billing?practice=${encodeURIComponent(member.practice_id)}&duplicate=1`);
  if (error || !invoice) throw new Error("Invoice could not be saved. " + (error?.message ?? ""));
  await supabase.from("audit_logs").insert({
    practice_id: member.practice_id, actor_user_id: user.id, action: "invoice_created",
    entity_type: "invoice", entity_id: invoice.id, details: { invoice_number: invoiceNumber, total_paise: subtotal + Math.round(subtotal * gst / 100) }
  });
  revalidatePath("/billing");
  redirect(`/billing?practice=${encodeURIComponent(member.practice_id)}&created=1`);
}

export async function recordInvoicePayment(formData: FormData) {
  const practiceId = String(formData.get("practice_id") ?? "").trim();
  const { supabase, user, member } = await getBillingContext(practiceId);
  const invoiceId = String(formData.get("invoice_id") ?? "").trim();
  const amount = toPaise(String(formData.get("amount_rupees") ?? ""));
  const method = String(formData.get("method") ?? "");
  const reference = String(formData.get("reference") ?? "").trim();
  if (!invoiceId || !["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"].includes(method) || reference.length > 120) {
    throw new Error("Check the payment details and try again.");
  }
  const { data: invoice, error: invoiceError } = await supabase.from("invoices")
    .select("id, total_paise, paid_paise, status").eq("id", invoiceId).eq("practice_id", member.practice_id).maybeSingle();
  if (invoiceError || !invoice) throw new Error("Invoice was not found in this clinic.");
  if (invoice.status === "VOID" || amount > invoice.total_paise - invoice.paid_paise) {
    throw new Error("Payment exceeds the current outstanding balance or the invoice is void. Refresh and retry.");
  }
  const { data: payment, error } = await supabase.from("invoice_payments").insert({
    practice_id: member.practice_id, invoice_id: invoiceId, amount_paise: amount,
    method, reference, received_by: user.id
  }).select("id").single();
  if (error || !payment) throw new Error("Payment could not be recorded: " + (error?.message ?? "Please refresh and retry."));
  await supabase.from("audit_logs").insert({
    practice_id: member.practice_id, actor_user_id: user.id, action: "invoice_payment_received",
    entity_type: "invoice", entity_id: invoiceId, details: { payment_id: payment.id, amount_paise: amount, method }
  });
  revalidatePath("/billing");
  redirect(`/billing?practice=${encodeURIComponent(member.practice_id)}&payment=1`);
}
