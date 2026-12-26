import Link from "next/link";

const sections = [
  { title: "1. Patient identity and overview", items: [
    ["Patient name, code and mobile", "Confirm the patient name and unique patient code before documenting care. Check the mobile number before using the WhatsApp reminder link. The link opens WhatsApp with a prepared message; review it before sending."],
    ["Patient overview", "Displays the demographic information stored for this patient, including gender, date of birth when recorded, address, emergency contact and medical alerts. 'Not recorded' and 'None recorded' mean the information is not present in this record; ask and verify rather than assuming."],
  ]},
  { title: "2. Dated dental examinations", items: [
    ["Dated dental examinations", "Each dated examination holds a separate snapshot of the patient's chart findings. Select an examination link to view that session. 'Open · editable' indicates an open session; 'Signed' indicates it has been locked."],
    ["New examination date", "Choose the date for the new examination. The form defaults to today's date and does not allow a future date."],
    ["Examination title", "Choose a ready-made examination type or select Other to enter a custom title. Use a clear title that helps staff recognise the visit."],
    ["Copy forward from", "Choose an earlier examination to copy its findings into the new session, or choose Start with a blank chart. Copy-forward creates new findings in the new examination; it does not overwrite the old examination. Review copied entries before signing."],
    ["Create new examination", "Creates a separate dated examination. Check the date, title and copy-forward source before submitting."],
    ["Sign and lock this examination", "Signing freezes the selected examination. Review copied findings, notes, tooth numbers, surfaces and treatment states first. Ordinary edits are no longer allowed after signing. Do not sign an incomplete or unreviewed examination."],
  ]},
  { title: "3. FDI surface dental chart", items: [
    ["Adult / Pediatric / Mixed", "Adult displays permanent dentition, Pediatric displays primary dentition, and Mixed supports a patient with both. When using Mixed view, switch dentition to begin a separate selection; do not mix adult and primary teeth in one selection."],
    ["FDI tooth numbers", "The FDI system identifies teeth with two digits. In permanent dentition, the first digit identifies the quadrant (1–4) and the second identifies the tooth position from the midline (1–8). For example, 14 is the upper-right first premolar in the patient's mouth. Primary teeth use quadrants 5–8 and positions 1–5."],
    ["Tooth and surface selection", "Choose one or more teeth from the same dentition, then choose a surface. O means occlusal, the chewing surface; other surface choices are shown by the chart. Confirm the tooth and surface before saving."],
    ["Existing / baseline", "Use for the condition observed or already present at the start of the examination."],
    ["Planned", "Use for a recommended or intended treatment that has not yet been recorded as completed."],
    ["Completed", "Use for treatment that has actually been carried out. Do not mark a procedure completed before it is performed."],
    ["Finding / procedure", "Choose the finding or procedure that accurately describes the tooth/surface, such as Caries. The available choices are provided by the chart."],
    ["Clinical notes", "Optional surface-specific notes can add context to the selected tooth/surface. Enter concise, factual observations."],
    ["Save selected tooth/teeth", "Review the number of selected teeth, surface, finding/procedure and treatment state, then save. Saved entries appear under Recorded surface findings. A planned finding can be used to explain the proposed care and proceed to a treatment estimate where that action is offered."],
  ]},
  { title: "4. RVG and dental imaging", items: [
    ["RVG / X-ray image", "Upload an exported JPEG, PNG or WebP image up to 20 MB. Select the correct image for this patient; the image is stored in private clinic storage."],
    ["FDI tooth (optional)", "Enter the FDI tooth number when the image relates to a specific tooth, for example 36. Confirm the number against the image and clinical record."],
    ["Clinical note", "Add a short note describing the image, for example 'Pre-operative periapical view'. Avoid unsupported conclusions in the image label."],
    ["Upload private image", "Uploads the image and links it to the patient and selected open examination. Review the image and tooth tag after upload. This web MVP supports exported JPEG, PNG and WebP files; direct USB sensor capture and DICOM viewing require a compatible local RVG bridge and are not enabled here."],
  ]},
  { title: "5. Comparison and chart history", items: [
    ["Examination comparison", "Compares the selected examination with an earlier dated examination when one exists. If no earlier examination exists, create another dated examination before expecting a before-and-after comparison."],
    ["FDI chart change history", "This is the patient-wide audit history. Each event identifies its dated examination. Review the tooth, surface, finding, lifecycle/treatment state, notes and date/time. Use the examination link to open the chart that owns the event. The chart and comparison display the selected examination, while the history spans examinations."],
  ]},
  { title: "6. Prescription pad", items: [
    ["Medicine brands and Medicine", "Choose a saved clinic brand or search, select or type a medicine name. Confirm the selected medicine is appropriate for this patient and the current clinical decision."],
    ["Strength", "Optional field for the medicine strength, for example 500 mg. Enter the prescribed strength accurately."],
    ["Frequency", "Select the intended frequency from the available options. Check the selection before adding the medicine."],
    ["Quantity", "Optional field for the quantity, for example 10 tablets. Enter the quantity that matches the prescription."],
    ["Add medicine", "Add the completed medicine entry to the prescription. Review the medicine list before saving."],
    ["Dental instruction", "Choose a common dental instruction or type a custom instruction. The screen allows up to four instructions; these print at the lower-left of the prescription."],
    ["Next visit", "Set the intended next-visit date when one is appropriate. Check the date before saving."],
    ["Save prescription", "Saves the prescription for this patient. Review patient, medicine, strength, frequency, quantity, instructions and next visit before saving."],
  ]},
  { title: "7. Prescription history", items: [
    ["Prescription History", "Previously issued prescriptions are preserved. Use the history to review prior prescriptions before preparing another one. Confirm the patient and prescription date."],
  ]},
  { title: "8. Clinical notes and clinical history", items: [
    ["Subjective / patient complaint", "Record what the patient reports, using their words where useful. Example: 'Pain while chewing on the lower left side' (only if reported)."],
    ["Objective / examination findings", "Record what you observe or measure during examination. Keep this separate from the patient's reported symptoms."],
    ["Assessment / diagnosis", "Record your clinical assessment based on the examination and available information. Do not use this field as a substitute for observed findings."],
    ["Plan", "Record the proposed next steps, treatment discussion or follow-up plan."],
    ["Save unsigned clinical note", "Creates a new unsigned note. Existing notes are not overwritten. Review the four sections before saving."],
    ["Clinical history", "Shows the latest 30 append-only note entries, including date/time, signed/unsigned status and the available note sections. Earlier notes are preserved; use the history to review the patient's documented course."],
  ]},
];

export default function ClinicalWorkspaceGuidePage() {
  return <main className="pd-guide-page">
    <div className="pd-guide-actions"><Link href="/patients">← Back to Patients</Link><span>To save as PDF: use your browser's Print command and choose “Save as PDF”.</span></div>
    <header><p>POCKETDENTAL PRO · CLINIC WORKSPACE</p><h1>Clinical Workspace Guide</h1><p>Patient clinical record · Step-by-step doctor training</p></header>
    <section><h2>Before you begin</h2><p>Confirm the patient name, patient code and mobile number. Confirm you are in the correct clinic and the correct dated examination. Use only information verified with the patient or observed by the clinician. Use fictional patient details for training.</p></section>
    {sections.map(section => <section key={section.title}><h2>{section.title}</h2>{section.items.map(([name, detail]) => <article key={name}><h3>{name}</h3><p>{detail}</p><p><b>Doctor's check:</b> Confirm the patient, tooth/surface and examination before saving any clinical information.</p></article>)}</section>)}
    <section><h2>Example clinical workflow</h2><ol><li>Confirm patient identity and review the overview and medical alerts.</li><li>Open the correct dated examination or create a new one.</li><li>Review any copied findings before making changes.</li><li>Record the tooth, surface, finding and treatment state in the FDI chart.</li><li>Upload and tag relevant exported X-ray images where appropriate.</li><li>Review comparison and chart history when available.</li><li>Prepare and check a prescription if clinically appropriate.</li><li>Save a structured clinical note and confirm it appears in Clinical history.</li><li>Sign and lock the examination only after a final review, when appropriate for the clinic's workflow.</li></ol></section>
    <section><h2>Important safety and workflow notes</h2><ul><li>Clinical software supports documentation; it does not replace professional clinical judgement.</li><li>Do not guess patient information, findings, tooth numbers, diagnoses or treatment completion.</li><li>Signing locks the examination. Review the record before signing.</li><li>Copy-forward creates a new examination record; earlier examinations are not overwritten.</li><li>Planned and completed are different treatment states. Mark completed only after treatment has been performed.</li><li>Use only images that belong to the selected patient. Confirm tooth tags before upload.</li><li>Unsigned clinical notes remain labelled unsigned in the history.</li><li>Direct USB RVG capture and DICOM viewing are not enabled in this web MVP.</li></ul></section>
    <footer>POCKETDENTAL PRO · Clinical Workspace Training · Verify the live screen and clinic workflow before training staff.</footer>
  </main>;
}
