"use client";

import { useState } from "react";

type ClinicalNoteFieldProps = {
  name: string;
  label: string;
  rows?: number;
  suggestions: string[];
};

export default function ClinicalNoteField({ name, label, rows = 3, suggestions }: ClinicalNoteFieldProps) {
  const [value, setValue] = useState("");
  const [selected, setSelected] = useState("");

  function addSuggestion(next: string) {
    setSelected("");
    if (!next) return;
    setValue(current => current.trim() ? current.trimEnd() + "\\n" + next : next);
  }

  return (
    <label className="clinical-note-field">
      <span>{label}</span>
      <select
        aria-label={label + " predefined phrases"}
        value={selected}
        onChange={event => addSuggestion(event.target.value)}
      >
        <option value="">Choose a common phrase to insert…</option>
        {suggestions.map((suggestion, index) => (
          <option key={index} value={suggestion}>{suggestion}</option>
        ))}
      </select>
      <textarea
        name={name}
        rows={rows}
        maxLength={5000}
        value={value}
        onChange={event => setValue(event.target.value)}
        placeholder="Select a phrase above or type your own clinical note…"
      />
      <small>Editable text · You can add, change or delete any wording.</small>
    </label>
  );
}
