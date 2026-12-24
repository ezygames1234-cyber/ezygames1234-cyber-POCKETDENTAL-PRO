import Link from "next/link";

const fieldGuides = [
  ["Full name *", "Required; 2–120 characters. Enter the patient's name as confirmed with them. Example: Ananya Patil."],
  ["Mobile number *", "Required; 10–13 digits after non-digit characters are removed. Families may share a phone number; duplicate checking matches the same normalized name and phone within this clinic."],
  ["Date of birth", "Optional. Select the correct date if known. Future dates are rejected."],
  ["Gender *", "Required. Select Female, Male, Other or Prefer not to say, according to the patient's response. Do not guess."],
  ["Branch", "Optional. Choose an active branch belonging to the selected clinic, or leave No branch selected."],
  ["Phone belongs to", "Optional; defaults to Self. Choices: Self, Parent, Spouse, Child, Guardian, Other. Use Parent or Guardian when a child uses a family member's number."],
  ["Address", "Optional; up to 500 characters. Enter house, street, area and city if supplied."],
  ["Emergency contact", "Optional; up to 120 characters. Enter a confirmed contact name and phone number."],
  ["Medical alerts", "Optional. Enter confirmed short alerts separated by commas. Up to 20 entries are stored. This is not a full medical-history questionnaire."]
];

export default function PatientRegistrationGuidePage() {
  return <main className="pd-guide-page">
    <div className="pd-guide-actions"><Link href="/patients">← Back to Patients</Link><span>To save as PDF: use your browser's Print command and choose “Save as PDF”.</span></div>
    <header><p>POCKETDENTAL PRO · CLINIC WORKSPACE</p><h1>Patient Registration Guide</h1><p>Lesson 2 · Field-by-field help for the Patients module</p></header>
    <section><h2>Before you begin</h2><p>Confirm the active clinic shown at the top of the Patients page. Use only information supplied or confirmed by the patient or an authorised guardian. For training, use fictional details only.</p></section>
    <section><h2>Every registration field</h2>{fieldGuides.map(([name, detail]) => <article key={name}><h3>{name}</h3><p>{detail}</p></article>)}</section>
    <section><h2>Register patient</h2><p>Review the details and click Register patient once. The server validates required information, your access to the selected clinic, duplicate records and any selected branch. If successful, it creates a patient record in that clinic, attempts to write an audit event and returns you to Patients with a success message.</p><p>If a matching patient name and phone number already exist in this clinic, the app shows a duplicate warning instead of creating another record. Open the existing patient record rather than registering a duplicate.</p></section>
    <section><h2>What happens next?</h2><ol><li>The patient is saved under the active clinic.</li><li>The database returns a patient code.</li><li>The patient should appear near the top of Recent patients.</li><li>The table shows name/code, mobile number, date of birth and medical alerts.</li><li>Select the patient's name to open their patient record.</li></ol></section>
    <section><h2>Practical example</h2><p>A parent brings a child for a check-up. Register the child's name and date of birth, enter the parent's mobile number, choose Parent for Phone belongs to, and add only confirmed emergency contact or medical alert information. Example values must be fictional during training.</p></section>
    <section><h2>Important notes</h2><ul><li>Do not guess demographic or medical information.</li><li>Medical alerts is a short alert field, not a complete medical history.</li><li>Do not repeatedly submit if an error appears. Read the message and ask the clinic administrator/support if needed.</li><li>The registration form does not itself capture a full dental history, consent signature, insurance details or an appointment.</li></ul></section>
    <footer>POCKETDENTAL PRO · Patient Registration Training · Verify the live screen labels before training staff.</footer>
  </main>;
}
