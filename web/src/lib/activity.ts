export type ClinicActivityItem = {
  id: number;
  action: string;
  entity_type: string;
  entity_id: string | null;
  actor_user_id: string | null;
  actor_role: string;
  created_at: string;
};

const actionLabels: Record<string, string> = {
  patient_registered: "Registered a patient",
  patient_updated: "Updated a patient record",
  clinical_note_added: "Added a clinical note",
  tooth_chart_updated: "Updated the dental chart",
  tooth_surface_items_saved: "Saved tooth-surface findings",
  patient_radiograph_uploaded: "Uploaded a dental radiograph",
  appointment_created: "Created an appointment",
  appointment_status_updated: "Updated appointment status",
  invoice_created: "Created an invoice",
  invoice_payment_received: "Received an invoice payment",
  inventory_item_created: "Added an inventory item",
  inventory_supplier_created: "Added an inventory supplier",
  inventory_stock_movement: "Recorded an inventory movement",
  lab_order_created: "Created a laboratory order",
  lab_order_status_updated: "Updated a laboratory order",
  treatment_plan_created: "Created a treatment plan",
  treatment_consent_recorded: "Recorded treatment consent",
  treatment_sitting_completed: "Recorded a completed treatment sitting",
  tooth_surface_item_created: "Added a dental chart finding",
  tooth_surface_item_updated: "Updated a dental chart finding",
  radiograph_uploaded: "Uploaded a dental radiograph",
  clinic_profile_updated: "Updated clinic settings",
  branch_created: "Created a clinic branch",
  staff_membership_updated: "Updated staff access",
  staff_invitation_accepted: "A staff invitation was accepted",
  staff_membership_updated: "Updated staff access",
};

export function activityLabel(action: string, entityType: string) {
  return actionLabels[action] ?? `Updated ${entityType.replaceAll("_", " ") || "clinic"} record`;
}

export function activityActor(role: string) {
  const labels: Record<string, string> = {
    owner: "Clinic owner",
    admin: "Administrator",
    dentist: "Dentist",
    receptionist: "Receptionist",
    assistant: "Assistant",
    accountant: "Accountant",
  };
  return labels[role] ?? "Clinic staff";
}

export function formatActivityDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}
