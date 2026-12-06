"use client";

import { useState } from "react";

const titles = [
  "Initial Dental Examination", "Routine Dental Check-up", "Follow-up Visit",
  "Toothache / Emergency Visit", "Teeth Cleaning / Scaling", "Cavity / Caries Assessment",
  "Root Canal Treatment Visit", "Crown / Bridge Review", "Tooth Extraction Follow-up",
  "Denture Review", "Orthodontic Review", "Post-Treatment Review", "6-Month Recall Visit", "Other"
];

export default function ExaminationTitleField() {
  const [title, setTitle] = useState("Routine Dental Check-up");
  return <div className="examination-title-field">
    <label htmlFor="examination-title">Examination title *</label>
    <select id="examination-title" name="title" value={title} onChange={event => setTitle(event.target.value)} required>
      {titles.map(item => <option key={item} value={item}>{item === "Other" ? "Other / Custom title" : item}</option>)}
    </select>
    {title === "Other" && <input name="custom_title" maxLength={160} required placeholder="Type your examination title" autoFocus />}
    {title !== "Other" && <input type="hidden" name="custom_title" value="" />}
    <small className="field-hint">Choose a ready-made examination type or select Other to enter your own title.</small>
  </div>;
}
