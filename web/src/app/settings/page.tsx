import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { addBranch, updateClinicName } from "./actions";

type SettingsPageProps = {
  searchParams: Promise<{ saved?: string }>;
};

const legalSections = [
  {
    title: "1. Purpose and scope of PocketDental Pro",
    content: (
      <>
        <p>PocketDental Pro is clinic practice-management and record-keeping software. Depending on the features enabled for your clinic, it may help organise patient records, appointments, clinical notes, dental charts, treatment plans, laboratory cases, billing and reports.</p>
        <p>The software is a support tool. It is not a substitute for a registered dental practitioner's professional knowledge, examination, diagnosis, treatment planning, informed clinical judgement or direct supervision. Unless a feature is separately documented and legally cleared for that purpose, do not treat software output, reminders, templates, calculations or generated text as an autonomous diagnosis, prescription or treatment recommendation.</p>
        <p>Use of the software does not create a dentist-patient relationship with Svanam Softs. The clinical relationship remains between the patient and the treating dental practitioner or clinic.</p>
      </>
    )
  },
  {
    title: "2. Dentist's professional and clinical responsibility",
    content: (
      <>
        <p>The treating dentist and clinic remain responsible for patient examination, diagnosis, treatment selection, referrals, prescriptions, procedures, infection prevention, informed consent, post-operative advice, follow-up and the clinical outcome.</p>
        <ul>
          <li>Verify the patient's identity, medical history, allergies, medicines and relevant alerts before treatment.</li>
          <li>Check tooth numbering, surfaces, clinical findings, radiographs, treatment plans and procedure entries before saving or relying on them.</li>
          <li>Explain material risks, benefits, alternatives, fees and likely outcomes to the patient and document consent or refusal as required.</li>
          <li>Review all clinical notes, templates, reminders and reports for accuracy. Correct errors through the clinic's approved record-correction process.</li>
          <li>Refer patients when the required care is outside the treating practitioner's competence or facilities, and respond appropriately to emergencies.</li>
        </ul>
        <p>PocketDental Pro does not verify that a diagnosis, treatment plan, prescription, chart entry or clinical instruction is correct or appropriate for a particular patient.</p>
      </>
    )
  },
  {
    title: "3. Dental records and professional requirements in India",
    content: (
      <>
        <p>Registered dental practitioners must maintain relevant outpatient and inpatient dental records in accordance with applicable professional requirements. The Revised Dentists (Code of Ethics) Regulations, 2014 specify a minimum preservation period of three years from commencement of treatment. The regulations state that requested records may be issued to the competent authority within 72 hours after obtaining a valid receipt for all documents; the clinic should follow the exact procedure and keep evidence of the handover.</p>
        <p>The clinic must confirm the current requirements applicable to its practitioners and retain records for longer where another law, court direction, insurer requirement, professional rule or documented clinic policy requires it. Do not assume that deleting a record from the software satisfies a legal retention or disposal obligation.</p>
        <p>The dentist/clinic is responsible for ensuring that prescriptions, certificates, receipts and other professional documents contain required particulars, including the practitioner's registration details where required.</p>
      </>
    )
  },
  {
    title: "4. Patient information, confidentiality and data protection",
    content: (
      <>
        <p>Patient information is confidential. The clinic must collect, use, disclose, retain and delete patient information only for lawful and appropriate purposes, provide any notices required by law, obtain consent or rely on another lawful basis where permitted, honour applicable patient rights, and restrict access to authorised people.</p>
        <p>The Digital Personal Data Protection Act, 2023 and the Digital Personal Data Protection Rules, 2025 have phased commencement dates. Under the published commencement schedule, certain provisions commenced on 13 November 2025, the Consent Manager provision commenced on 13 November 2026, and the remaining substantive provisions are scheduled for 13 May 2027. The clinic and Svanam Softs must comply with provisions in force and prepare for provisions scheduled to commence; check for later Gazette amendments before relying on these dates. Other applicable Indian laws and rules, including the Information Technology Act, 2000 and rules to the extent applicable, may also apply during the transition.</p>
        <p>Depending on the actual service arrangement and processing activity, the clinic may act as a Data Fiduciary and Svanam Softs may act as a Data Processor or may have another legally defined role. The parties' roles and duties are determined by the facts, applicable law and the signed service/data-processing terms—not by this label alone.</p>
        <p>This section is a general software-use statement. It is not a separate patient privacy notice, patient consent form or a substitute for the clinic's own legally required patient-facing information and consent process.</p>
      </>
    )
  },
  {
    title: "5. Clinic account, staff access and security",
    content: (
      <>
        <p>The clinic is responsible for appointing authorised users and assigning permissions appropriate to their duties. Each person should use an individual account where the product supports it. Do not share passwords, one-time codes or administrator credentials.</p>
        <ul>
          <li>Use strong, unique passwords and enable available account security features.</li>
          <li>Remove or promptly disable access when a staff member leaves or no longer needs it.</li>
          <li>Keep devices, browsers, email accounts and clinic networks reasonably secure and up to date.</li>
          <li>Do not access, export, photograph or disclose patient records without proper authority and a legitimate clinic purpose.</li>
          <li>Notify the clinic administrator and Svanam Softs through the designated support channel promptly if an account, device or patient record may have been compromised.</li>
        </ul>
        <p>Svanam Softs will apply the technical and organisational safeguards that are actually provided for the relevant service and required by applicable law and the parties' agreement. No online system can be represented as completely risk-free.</p>
      </>
    )
  },
  {
    title: "6. Data accuracy, exports, backups and service availability",
    content: (
      <>
        <p>The clinic must enter accurate information, review records, maintain appropriate source documents and use available export or backup facilities in accordance with the service plan and operating instructions. Confirm that a backup or export has completed successfully before relying on it.</p>
        <p>Availability may be affected by internet connectivity, power, devices, scheduled maintenance, hosting providers, telecommunications, third-party services, cyber incidents or events outside reasonable control. Svanam Softs will use reasonable efforts to maintain and restore the service in line with the applicable service commitments, but does not promise uninterrupted or error-free operation.</p>
        <p>Unless a written service agreement expressly says otherwise, the clinic should maintain a suitable independent continuity process for essential clinical information and should not rely on PocketDental Pro as the only source of records needed for urgent patient care.</p>
      </>
    )
  },
  {
    title: "7. Laboratory, supplier and third-party services",
    content: (
      <>
        <p>Laboratory case records, prescriptions, shade details, scans, photographs, dispatch entries and due dates are administrative aids. The clinic and treating dentist must verify the prescription and the returned restoration before use, including fit, margins, contacts, occlusion, shade, design and patient suitability.</p>
        <p>External dental laboratories, payment providers, messaging services, email services, hosting providers and other third parties may operate independently and may have their own terms, service levels and privacy practices. The clinic must verify third-party details and instructions before relying on them. Svanam Softs is not responsible for the independent clinical work, manufacturing quality, delivery or conduct of an external laboratory.</p>
      </>
    )
  },
  {
    title: "8. Billing, taxes and financial records",
    content: (
      <>
        <p>Billing and payment features help record transactions; they do not replace the clinic's accounting, tax, GST, invoicing, audit or statutory obligations. The clinic is responsible for confirming fees, discounts, taxes, receipts, refunds, payment status, outstanding balances and supplier invoices before issuing or relying on financial documents.</p>
        <p>Do not mark a payment as received unless it has actually been received and reconciled. Do not treat a laboratory expense as a patient payment or assume a software-generated total is a certified accounting statement.</p>
      </>
    )
  },
  {
    title: "9. Svanam Softs' role and reasonable limitations",
    content: (
      <>
        <p>Svanam Softs provides and maintains the PocketDental Pro software services described in the applicable plan and written service agreement. Svanam Softs does not practise dentistry, examine or treat patients, select clinical treatment, supervise a clinic's staff or control the clinic's independent professional decisions.</p>
        <p>To the maximum extent permitted by applicable law and subject to the signed agreement, Svanam Softs is not responsible for losses arising from inaccurate or incomplete information entered by clinic users, unauthorised sharing of clinic credentials, misuse contrary to instructions, the clinic's failure to maintain required records or independent backups, decisions made without professional review, or outages and acts of third-party services outside Svanam Softs' reasonable control.</p>
        <p>To the maximum extent permitted by law, Svanam Softs will not be liable for indirect, incidental, special or consequential loss, loss of profits or business opportunity, or losses caused by events outside its reasonable control. Nothing in this disclaimer excludes or limits liability that cannot lawfully be excluded or limited, or overrides any non-waivable statutory or consumer right. Any agreed liability cap, service credit or remedy must be set out in the applicable written agreement and remain legally valid.</p>
        <p>Nothing in this section removes Svanam Softs' own obligations concerning its services, security safeguards, confidentiality, lawful processing, support commitments or conduct under applicable law and contract.</p>
      </>
    )
  },
  {
    title: "10. Support, changes and termination",
    content: (
      <>
        <p>Support availability, response targets, maintenance windows, data export, account closure, retention and deletion arrangements are governed by the clinic's service plan and written agreement. Contact the designated support channel with the clinic name, a description of the issue and relevant non-sensitive reference details. Do not send passwords, access tokens or unnecessary patient identifiers in a support request.</p>
        <p>Svanam Softs may update the software to improve security, reliability, functionality or legal compliance. Material changes to contractual terms should be communicated as required by the applicable agreement and law.</p>
      </>
    )
  },
  {
    title: "11. Governing law and interpretation",
    content: (
      <>
        <p>This disclaimer is intended to be read with the applicable PocketDental Pro subscription, licence, service and data-processing agreements. It does not replace those agreements. The laws of India apply, subject to mandatory jurisdiction, consumer protection and other non-waivable legal rights.</p>
        <p>If any provision is held unenforceable, the remaining provisions continue to the extent permitted by law. No provision is intended to waive a patient's statutory rights or a practitioner's professional duties.</p>
      </>
    )
  }
];

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: memberships, error: membershipError } = await supabase
    .from("practice_members")
    .select("practice_id, role")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1);

  if (membershipError || !memberships?.length) redirect("/setup/clinic");
  const membership = memberships[0];

  const [{ data: practice, error: practiceError }, { data: branches }, params] = await Promise.all([
    supabase.from("practices").select("id, name").eq("id", membership.practice_id).maybeSingle(),
    supabase.from("branches").select("id, name, address, phone, is_active, created_at").eq("practice_id", membership.practice_id).order("created_at"),
    searchParams
  ]);

  const canManage = ["owner", "admin"].includes(membership.role);

  return (
    <main className="settings-shell">
      <header className="settings-top">
        <div>
          <Link href="/" className="settings-back">← Back to workspace</Link>
          <p className="settings-eyebrow">CLINIC MANAGEMENT</p>
          <h1>Clinic settings</h1>
          <p className="settings-subtitle">Manage your clinic identity, branch locations and legal information.</p>
        </div>
        <span className="settings-role">{membership.role.replaceAll("_", " ")}</span>
      </header>

      {params.saved && <div className="settings-success" role="status">{params.saved === "clinic" ? "Clinic profile saved successfully." : "New branch added successfully."}</div>}
      {practiceError || !practice ? <div className="settings-empty" role="status">Your clinic membership is active, but the clinic profile could not be loaded. Settings is available; clinic profile editing is temporarily unavailable. Please contact support if this message remains.</div> : null}

      {practice && <section className="settings-card">
        <div className="settings-card-heading"><div><h2>Clinic profile</h2><p>Your clinic's name shown across the workspace.</p></div><span className="settings-symbol">✚</span></div>
        <form action={updateClinicName} className="settings-form">
          <label htmlFor="clinic-name">Clinic name</label>
          <input id="clinic-name" name="name" defaultValue={practice.name} maxLength={120} required disabled={!canManage}/>
          {canManage ? <button className="settings-primary" type="submit">Save clinic profile</button> : <p className="settings-readonly">Only clinic owners and administrators can edit this profile.</p>}
        </form>
      </section>}

      <section className="settings-card">
        <div className="settings-card-heading"><div><h2>Branches</h2><p>Clinic locations registered under this practice.</p></div><span className="branch-count">{branches?.length ?? 0} locations</span></div>
        <div className="branch-list">
          {(branches ?? []).map(branch => <article className="branch-item" key={branch.id}>
            <div className="branch-mark">⌖</div>
            <div className="branch-detail"><strong>{branch.name}</strong><span>{branch.address || "Address not added"}</span><span>{branch.phone || "Phone not added"}</span></div>
            <span className={branch.is_active ? "branch-active" : "branch-inactive"}>{branch.is_active ? "Active" : "Inactive"}</span>
          </article>)}
          {!branches?.length && <p className="settings-empty">No branches have been added yet.</p>}
        </div>
      </section>

      {canManage && practice && <section className="settings-card">
        <div className="settings-card-heading"><div><h2>Add a branch</h2><p>Register another clinic location. You can add details now or later.</p></div></div>
        <form action={addBranch} className="settings-form branch-form">
          <div><label htmlFor="branch-name">Branch name *</label><input id="branch-name" name="name" placeholder="e.g. Main clinic" maxLength={100} required/></div>
          <div><label htmlFor="branch-phone">Phone</label><input id="branch-phone" name="phone" type="tel" placeholder="Clinic contact number" maxLength={30}/></div>
          <div className="branch-address"><label htmlFor="branch-address">Address</label><input id="branch-address" name="address" placeholder="Street, area, city" maxLength={250}/></div>
          <button className="settings-primary" type="submit">Add branch</button>
        </form>
      </section>}

      <section className="settings-card legal-card" aria-labelledby="legal-heading">
        <div className="settings-card-heading legal-heading">
          <div>
            <p className="legal-kicker">SVANAM SOFTS · POCKETDENTAL PRO</p>
            <h2 id="legal-heading">Legal Disclaimer &amp; Software Use</h2>
            <p>Important information for clinics and authorised users in India.</p>
          </div>
          <span className="legal-shield" aria-hidden="true">§</span>
        </div>
        <div className="legal-notice">
          <strong>Draft for legal review</strong>
          <span>This software-use summary is not a substitute for a signed service agreement, data-processing agreement or legal advice. Have the final wording reviewed by an Indian legal professional before treating it as a complete contractual notice.</span>
        </div>
        <div className="legal-meta">
          <span>Version 1.0</span><span>Last updated: 24 December 2026</span><span>Applies to PocketDental Pro software use</span>
        </div>
        <div className="legal-intro">
          PocketDental Pro helps clinics organise practice workflows and records. The clinic and its dental professionals remain responsible for patient care, professional compliance and the accuracy of records entered into the system.
        </div>
        <div className="legal-accordion">
          {legalSections.map((section, index) => (
            <details className="legal-section" key={section.title} open={index === 0}>
              <summary><span>{section.title}</span><span className="legal-chevron" aria-hidden="true">⌄</span></summary>
              <div className="legal-section-content">{section.content}</div>
            </details>
          ))}
        </div>
        <div className="legal-footer-note">
          <strong>Questions or security concerns?</strong>
          <p>Contact your clinic administrator or the official PocketDental Pro support channel. Do not include passwords, authentication codes or unnecessary patient details in support messages.</p>
          <p className="legal-copyright">© 2026 Svanam Softs · PocketDental Pro</p>
        </div>
      </section>

      <p className="settings-footnote">Changes are restricted to your authenticated clinic membership. This page does not allow changing staff roles or transferring clinic ownership.</p>
    </main>
  );
}
