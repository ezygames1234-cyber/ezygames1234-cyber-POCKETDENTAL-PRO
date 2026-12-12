(() => {
  const adult = {
    upperLeft: ["18","17","16","15","14","13","12","11"],
    upperRight: ["21","22","23","24","25","26","27","28"],
    lowerLeft: ["48","47","46","45","44","43","42","41"],
    lowerRight: ["31","32","33","34","35","36","37","38"]
  };
  const primary = {
    upperLeft: ["55","54","53","52","51"],
    upperRight: ["61","62","63","64","65"],
    lowerLeft: ["85","84","83","82","81"],
    lowerRight: ["71","72","73","74","75"]
  };
  const findingNames = {
    CARIES: "Tooth decay (a cavity)",
    RESTORATION: "Existing filling or restoration",
    FRACTURE: "Crack or broken tooth structure",
    SEALANT: "Protective sealant coating",
    RCT: "Root canal treatment",
    CROWN: "Protective tooth cap (crown)",
    EXTRACTION: "Tooth removal",
    IMPLANT: "Dental implant",
    OTHER: "Other clinical finding"
  };
  const surfaceNames = {
    M: "Mesial — the side toward the front middle of the mouth",
    D: "Distal — the side away from the front middle",
    O: "Occlusal — the chewing surface",
    I: "Incisal — the cutting edge",
    B: "Buccal — the cheek-facing surface",
    F: "Facial — the lip-facing surface",
    L: "Lingual — the tongue-facing surface",
    P: "Palatal — the palate-facing surface",
    WHOLE: "The whole tooth"
  };
  const lifecycleNames = {
    BASELINE: "Existing / baseline finding",
    PLANNED: "Treatment planned",
    COMPLETED: "Treatment completed"
  };
  const positionNames = ["", "central incisor", "lateral incisor", "canine", "first premolar", "second premolar", "first molar", "second molar", "third molar"];
  const primaryPositionNames = ["", "central incisor", "lateral incisor", "canine", "first molar", "second molar"];
  const quadrantNames = {
    "1": "upper right", "2": "upper left", "3": "lower left", "4": "lower right",
    "5": "upper right", "6": "upper left", "7": "lower left", "8": "lower right"
  };
  let currentItems = [];
  let editable = false;
  let selectedCode = null;

  function toothDescription(code) {
    const digits = String(code);
    const isPrimary = ["5","6","7","8"].includes(digits[0]);
    const position = Number(digits[1]);
    const kind = isPrimary ? primaryPositionNames[position] : positionNames[position];
    return "FDI " + code + " is the " + (kind || "tooth") + " in the " + quadrantNames[digits[0]] +
      " part of the " + (isPrimary ? "primary (baby) dentition." : "permanent (adult) dentition.");
  }

  function explain(code) {
    const dialog = document.getElementById("toothExplanationDialog");
    const title = document.getElementById("toothExplanationTitle");
    const description = document.getElementById("toothExplanationDescription");
    const findings = document.getElementById("toothExplanationFindings");
    title.textContent = "Tooth " + code;
    description.textContent = toothDescription(code);
    findings.replaceChildren();
    const matches = currentItems.filter((item) => item.fdiCode === code);
    if (!matches.length) {
      const empty = document.createElement("div");
      empty.textContent = "No findings are recorded for this tooth in the selected examination.";
      findings.append(empty);
    }
    for (const item of matches) {
      const row = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = findingNames[item.findingCode] || item.findingCode;
      const detail = document.createElement("span");
      detail.textContent = " · " + (surfaceNames[item.surfaceCode] || item.surfaceCode) + " · " +
        (lifecycleNames[item.lifecycleState] || item.lifecycleState);
      row.append(strong, detail);
      if (item.notes) {
        const note = document.createElement("div");
        note.textContent = "Clinical note: " + item.notes;
        row.append(note);
      }
      findings.append(row);
    }
    if (typeof dialog.showModal === "function") dialog.showModal();
  }

  // Keep the surface picker aligned with the same tooth-anatomy rules
  // enforced by ToothChartService before a finding can be saved.
  const surfaceLabels = {
    M: "Mesial (M)", D: "Distal (D)", O: "Occlusal (O)", I: "Incisal (I)",
    B: "Buccal (B)", F: "Facial (F)", L: "Lingual (L)", P: "Palatal (P)",
    WHOLE: "Whole tooth"
  };

  function surfacesForTooth(code) {
    const digits = String(code || "");
    if (!/^([1-8])[1-8]$/.test(digits)) return ["WHOLE"];
    const anterior = Number(digits[1]) <= 3;
    const upperArch = ["1", "2", "5", "6"].includes(digits[0]);
    const valid = ["M", "D"];
    if (anterior) valid.push("I", "F");
    else valid.push("O", "B");
    valid.push(upperArch ? "P" : "L", "WHOLE");
    return valid;
  }

  function refreshSurfaceOptions() {
    const tooth = document.getElementById("chartFdiCode").value;
    const select = document.querySelector('#surfaceForm select[name="surfaceCode"]');
    if (!select) return;
    const previous = select.value;
    const allowed = surfacesForTooth(tooth);
    select.replaceChildren();
    for (const code of allowed) {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = surfaceLabels[code];
      select.append(option);
    }
    select.value = allowed.includes(previous) ? previous : allowed[0];
  }

  function makeTooth(code) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "fdi-tooth";
    button.textContent = code;
    const matches = currentItems.filter((item) => item.fdiCode === code);
    const markedSurfaces = surfacesForTooth(code).filter((surface) =>
      matches.some((item) => item.surfaceCode === surface)
    );
    button.setAttribute("aria-label", "FDI tooth " + code +
      (markedSurfaces.length ? ", recorded surfaces: " + markedSurfaces.join(", ") : ", no recorded findings"));
    if (matches.length) button.classList.add("has-finding");
    if (selectedCode === code) button.classList.add("selected");
    const surfaceMap = document.createElement("span");
    surfaceMap.className = "fdi-tooth-surfaces";
    for (const surface of surfacesForTooth(code)) {
      const mark = document.createElement("span");
      mark.className = "fdi-surface-mark";
      mark.dataset.surface = surface;
      mark.dataset.quadrant = code[0];
      mark.setAttribute("aria-hidden", "true");
      const surfaceFindings = matches.filter((item) => item.surfaceCode === surface);
      if (surfaceFindings.length) {
        mark.classList.add("has-finding");
        const state = surfaceFindings.some((item) => item.lifecycleState === "COMPLETED")
          ? "COMPLETED"
          : surfaceFindings.some((item) => item.lifecycleState === "PLANNED") ? "PLANNED" : "BASELINE";
        mark.classList.add("state-" + state.toLowerCase());
        mark.title = surfaceNames[surface] + ": " + surfaceFindings.map((item) =>
          (findingNames[item.findingCode] || item.findingCode) + " (" + (lifecycleNames[item.lifecycleState] || item.lifecycleState) + ")"
        ).join("; ");
      }
      surfaceMap.append(mark);
    }
    button.append(surfaceMap);
    if (matches.length) {
      const badge = document.createElement("small");
      badge.textContent = matches.length + " finding" + (matches.length === 1 ? "" : "s");
      button.append(badge);
    }
    button.setAttribute("aria-pressed", selectedCode === code ? "true" : "false");
    button.addEventListener("click", () => {
      selectedCode = code;
      // A signed examination remains strictly read-only: tooth selection may
      // show the patient explanation, but must not alter the hidden edit form.
      if (editable) {
        const dentition = document.getElementById("chartDentition");
        const fdi = document.getElementById("chartFdiCode");
        dentition.value = ["5","6","7","8"].includes(code[0]) ? "PRIMARY" : "ADULT";
        dentition.dispatchEvent(new Event("change", { bubbles: true }));
        fdi.value = code;
        refreshSurfaceOptions();
      }
      render();
      explain(code);
    });
    return button;
  }

  function render() {
    const root = document.getElementById("fdiVisualChart");
    if (!root) return;
    const isAdult = document.getElementById("chartDentition").value === "ADULT";
    const groups = isAdult ? adult : primary;
    const upper = document.createElement("div");
    const lower = document.createElement("div");
    upper.className = "fdi-arch";
    lower.className = "fdi-arch";
    const captionTop = document.createElement("p");
    captionTop.className = "fdi-arch-caption";
    captionTop.textContent = "UPPER ARCH · PATIENT'S RIGHT TO LEFT";
    const captionBottom = document.createElement("p");
    captionBottom.className = "fdi-arch-caption";
    captionBottom.textContent = "LOWER ARCH · PATIENT'S RIGHT TO LEFT";
    for (const code of groups.upperLeft) upper.append(makeTooth(code));
    for (const code of groups.upperRight) upper.append(makeTooth(code));
    for (const code of groups.lowerLeft) lower.append(makeTooth(code));
    for (const code of groups.lowerRight) lower.append(makeTooth(code));
    root.replaceChildren(captionTop, upper);
    const midline = document.createElement("div");
    midline.className = "fdi-midline";
    root.append(midline, captionBottom, lower);
  }

  window.addEventListener("pocketdental:chart-items", (event) => {
    currentItems = Array.isArray(event.detail && event.detail.items) ? event.detail.items : [];
    editable = Boolean(event.detail && event.detail.editable);
    render();
  });
  document.getElementById("chartDentition").addEventListener("change", () => {
    render();
    refreshSurfaceOptions();
  });
  document.getElementById("chartFdiCode").addEventListener("change", refreshSurfaceOptions);
  refreshSurfaceOptions();
  document.getElementById("closeToothExplanation").addEventListener("click", () => {
    document.getElementById("toothExplanationDialog").close();
  });
  document.getElementById("toothExplanationDialog").addEventListener("click", (event) => {
    if (event.target === event.currentTarget) event.currentTarget.close();
  });
  render();
})();