"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Props = {
  name: string;
  label: string;
  options: string[];
  placeholder: string;
  multiple?: boolean;
  maxLength?: number;
  hint?: string;
  defaultValue?: string;
  required?: boolean;
  onValueChange?: (value: string) => void;
  onSelect?: (value: string) => void;
};

export default function SearchablePicker({ name, label, options, placeholder, multiple = false, maxLength = 120, hint, defaultValue = "", required = false, onValueChange, onSelect }: Props) {
  const [query, setQuery] = useState(defaultValue);
  const [selected, setSelected] = useState<string[]>(defaultValue ? [defaultValue] : []);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !open) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      const restored = multiple ? "" : (selected[0] || defaultValue);
      setQuery(restored);
      onValueChange?.(restored);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape, true);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape, true);
    };
  }, [open, multiple, selected, defaultValue, onValueChange]);
  const filtered = useMemo(() => options.filter(option =>
    option.toLowerCase().includes(query.trim().toLowerCase()) &&
    (!multiple || !selected.includes(option))
  ).slice(0, 12), [options, query, multiple, selected]);
  const value = multiple ? selected.join(", ") : (query || selected[0] || "");
  function add(valueToAdd: string) {
    const value = valueToAdd.trim();
    if (!value) return;
    if (multiple) {
      setSelected(current => current.includes(value) ? current : [...current, value]);
      onValueChange?.(value);
      onSelect?.(value);
      setQuery("");
      setOpen(false);
    } else {
      setSelected([value]);
      onValueChange?.(value);
      onSelect?.(value);
      setQuery(value);
      setOpen(false);
    }
  }
  function remove(valueToRemove: string) {
    setSelected(current => current.filter(value => value !== valueToRemove));
  }
  return <div className="search-picker" ref={rootRef}>
    <label htmlFor={name + "-search"}>{label}</label>
    <input type="hidden" name={name} value={value} />
    <div className="search-picker-control">
      {multiple && selected.length > 0 && <div className="search-picker-chips">{selected.map(item =>
        <span className="search-picker-chip" key={item}>{item}<button type="button" aria-label={"Remove " + item} onClick={() => remove(item)}>×</button></span>
      )}</div>}
      <input id={name + "-search"} type="text" autoComplete="off" maxLength={maxLength}
        value={query} placeholder={placeholder} required={required}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={event => { setQuery(event.target.value); onValueChange?.(event.target.value); setOpen(true); }}
        onKeyDown={event => {
          if (event.key === "Enter") {
            event.preventDefault();
            if (filtered[0] && query.trim().toLowerCase() === filtered[0].toLowerCase()) add(filtered[0]);
            else add(query);
          }
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            const restored = multiple ? "" : (selected[0] || defaultValue);
            setQuery(restored);
            onValueChange?.(restored);
          }
        }}
      />
      {open && <div className="search-picker-options" role="listbox">
        {filtered.map(option => <button type="button" key={option} role="option" aria-selected={selected.includes(option)}
          onMouseDown={event => event.preventDefault()} onClick={() => add(option)}>{option}</button>)}
        {query.trim() && !options.some(option => option.toLowerCase() === query.trim().toLowerCase()) &&
          <button type="button" className="search-picker-custom" onMouseDown={event => event.preventDefault()} onClick={() => add(query)}>＋ Add “{query.trim()}”</button>}
        {!filtered.length && !query.trim() && <span className="search-picker-empty">Start typing to search</span>}
      </div>}
    </div>
    {hint && <small className="field-hint">{hint}</small>}
    {multiple && <small className="field-hint">Select a work type, then reopen the list to add another. Custom work types are supported.</small>}
  </div>;
}
