/* PaperCraft AI — Main Application Logic */

const STORAGE_KEYS = {
  bank: "papercraft_bank_v1",
  draft: "papercraft_draft_v1",
  history: "papercraft_history_v1",
  settings: "papercraft_settings_v1",
};

const DEFAULT_BLUEPRINT = [
  { name: "Part A — Short Answer", count: 5, marks: 2, diffPref: "Easy" },
  { name: "Part B — Medium Answer", count: 4, marks: 5, diffPref: "Balanced" },
  { name: "Part C — Long Answer", count: 2, marks: 10, diffPref: "Hard" },
];

const VIEW_META = {
  dashboard: ["Dashboard", "Automated, balanced question papers with teacher-in-the-loop review"],
  bank: ["Question Bank", "Tag questions by unit, marks & difficulty with live similarity checking"],
  generate: ["Generate Paper", "Apply unit coverage, difficulty, and anti-repeat rules to build a draft paper"],
  review: ["Teacher Review", "Mandatory review step: edit, swap, AI-rephrase, and approve every question"],
  templates: ["Templates & Export", "Preview college-specific paper formats and export to PDF or Word (.doc)"],
  history: ["Paper History", "Previously finalized papers and the questions marked as used"],
};

let state = {
  bank: [],
  draft: null,
  history: [],
  settings: { endpoint: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini", apiKey: "" },
  blueprint: structuredClone(DEFAULT_BLUEPRINT),
  previewPaper: null, // either draft or a history item
};

/* Helpers */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function uid(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toast(msg, type = "info") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  $("#toast-container").appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function saveState() {
  localStorage.setItem(STORAGE_KEYS.bank, JSON.stringify(state.bank));
  if (state.draft) {
    localStorage.setItem(STORAGE_KEYS.draft, JSON.stringify(state.draft));
  } else {
    localStorage.removeItem(STORAGE_KEYS.draft);
  }
  localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(state.history));
  localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(state.settings));
}

function loadState() {
  try {
    const bank = JSON.parse(localStorage.getItem(STORAGE_KEYS.bank));
    state.bank = Array.isArray(bank) && bank.length ? bank : structuredClone(SEED_QUESTIONS);
    state.draft = JSON.parse(localStorage.getItem(STORAGE_KEYS.draft)) || null;
    state.history = JSON.parse(localStorage.getItem(STORAGE_KEYS.history)) || [];
    const settings = JSON.parse(localStorage.getItem(STORAGE_KEYS.settings));
    if (settings) state.settings = { ...state.settings, ...settings };
  } catch {
    state.bank = structuredClone(SEED_QUESTIONS);
    state.draft = null;
    state.history = [];
  }
  state.previewPaper = state.draft || state.history[0] || null;
}

/* Navigation */
function switchView(name) {
  $$(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === name));
  $$(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${name}`));
  const [title, sub] = VIEW_META[name] || ["PaperCraft AI", ""];
  $("#page-title").textContent = title;
  $("#page-subtitle").textContent = sub;

  if (name === "dashboard") renderDashboard();
  if (name === "bank") renderBank();
  if (name === "generate") renderBlueprint();
  if (name === "review") renderReview();
  if (name === "templates") renderPreview();
  if (name === "history") renderHistory();
}

function updateBadges() {
  $("#nav-bank-count").textContent = state.bank.length;
  const draftBadge = $("#nav-review-badge");
  draftBadge.hidden = !state.draft;
  if (state.draft) {
    draftBadge.textContent = state.draft.status === "finalized" ? "Ready" : "Draft";
  }
}

/* Dashboard */
function renderDashboard() {
  updateBadges();
  const total = state.bank.length;
  const used = state.bank.filter((q) => q.used).length;
  const unused = total - used;
  $("#stat-total").textContent = total;
  $("#stat-unused").textContent = unused;
  $("#stat-used").textContent = used;
  $("#stat-papers").textContent = state.history.length;

  const list = $("#unit-readiness-list");
  list.innerHTML = "";
  for (let u = 1; u <= 5; u++) {
    const qs = state.bank.filter((q) => Number(q.unit) === u);
    const uUnused = qs.filter((q) => !q.used).length;
    const uUsed = qs.length - uUnused;
    const denom = Math.max(1, qs.length);
    const row = document.createElement("div");
    row.className = "unit-bar-row";
    row.innerHTML = `
      <span class="unit-bar-label" title="${escapeHtml(UNIT_NAMES[u] || "")}">Unit ${u}</span>
      <div class="unit-bar-track">
        <div class="unit-bar-unused" style="width:${(uUnused / denom) * 100}%"></div>
        <div class="unit-bar-used" style="width:${(uUsed / denom) * 100}%"></div>
      </div>
      <span class="unit-bar-count">${uUnused} free / ${qs.length}</span>
    `;
    list.appendChild(row);
  }

  $("#dash-easy").textContent = state.bank.filter((q) => q.difficulty === "Easy").length;
  $("#dash-medium").textContent = state.bank.filter((q) => q.difficulty === "Medium").length;
  $("#dash-hard").textContent = state.bank.filter((q) => q.difficulty === "Hard").length;

  // Sync subject pill with generator inputs
  const subCode = $("#gen-code")?.value.trim() || "CS301";
  const subName = $("#gen-subject")?.value.trim() || "DSA";
  const shortSub = subName.length > 22 ? subName.slice(0, 22).trim() + "…" : subName;
  const pill = $("#dash-subject-pill");
  if (pill) pill.textContent = `${subCode} • ${shortSub}`;

  renderUnitMarksMatrix();
}

function renderUnitMarksMatrix() {
  const container = $("#unit-marks-matrix");
  if (!container) return;
  const marksList = [2, 5, 10];
  let rows = "";
  for (let u = 1; u <= 5; u++) {
    const unitQs = state.bank.filter((q) => Number(q.unit) === u);
    const cells = marksList
      .map((m) => {
        const match = unitQs.filter((q) => Number(q.marks) === m);
        const free = match.filter((q) => !q.used).length;
        const cls = free === 0 ? "empty" : free === 1 ? "low" : "ok";
        return `<td><span class="matrix-cell ${cls}" title="${free} available out of ${match.length} total">${free} / ${match.length}</span></td>`;
      })
      .join("");
    const totalFree = unitQs.filter((q) => !q.used).length;
    rows += `<tr>
      <td>Unit ${u} <span class="hint" style="display:block;">${escapeHtml(UNIT_NAMES[u] || "")}</span></td>
      ${cells}
      <td><strong>${totalFree} / ${unitQs.length}</strong></td>
    </tr>`;
  }
  container.innerHTML = `
    <table class="matrix-table">
      <thead>
        <tr>
          <th>Unit</th>
          <th>2 Marks</th>
          <th>5 Marks</th>
          <th>10 Marks</th>
          <th>Unit Total</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

/* Question Bank */
function renderBank() {
  updateBadges();
  const search = $("#bank-search").value.trim().toLowerCase();
  const fUnit = $("#bank-filter-unit").value;
  const fMarks = $("#bank-filter-marks").value;
  const fDiff = $("#bank-filter-diff").value;
  const fStatus = $("#bank-filter-status").value;

  const filtered = state.bank.filter((q) => {
    if (fUnit !== "all" && String(q.unit) !== fUnit) return false;
    if (fMarks !== "all" && String(q.marks) !== fMarks) return false;
    if (fDiff !== "all" && q.difficulty !== fDiff) return false;
    if (fStatus === "used" && !q.used) return false;
    if (fStatus === "unused" && q.used) return false;
    if (search) {
      const hay = `${q.text} ${q.topic || ""} unit ${q.unit} ${q.co || ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  $("#bank-showing-count").textContent = `Showing ${filtered.length} of ${state.bank.length} questions`;
  const tbody = $("#bank-tbody");
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:28px; color:#64748b;">No questions match the current filters.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (q) => `
    <tr>
      <td>
        <div>${escapeHtml(q.text)}</div>
        ${q.topic ? `<span class="q-topic-tag">Topic: ${escapeHtml(q.topic)}</span>` : ""}
      </td>
      <td><strong>U${q.unit}</strong></td>
      <td>${q.marks}m</td>
      <td><span class="badge-diff ${q.difficulty}">${q.difficulty}</span></td>
      <td>${escapeHtml(q.co || "CO" + q.unit)}</td>
      <td>
        ${
          q.used
            ? `<span class="pill muted" title="${escapeHtml(q.usedIn || "Past Paper")}">Used</span>`
            : `<span class="pill success">Available</span>`
        }
      </td>
      <td>
        <div class="row-actions">
          <button class="icon-btn" title="Toggle Used/Available" data-action="toggle-used" data-id="${q.id}">${q.used ? "↺" : "✓"}</button>
          <button class="icon-btn" title="AI Rephrase" data-action="rephrase" data-id="${q.id}">✦</button>
          <button class="icon-btn" title="Edit" data-action="edit" data-id="${q.id}">✎</button>
          <button class="icon-btn danger" title="Delete" data-action="delete" data-id="${q.id}">✕</button>
        </div>
      </td>
    </tr>`
    )
    .join("");
}

function openQuestionModal(q = null) {
  $("#modal-q-title").textContent = q ? "Edit Question" : "Add Question";
  $("#q-id").value = q ? q.id : "";
  $("#q-text").value = q ? q.text : "";
  $("#q-unit").value = q ? String(q.unit) : "1";
  $("#q-marks").value = q ? String(q.marks) : "5";
  $("#q-diff").value = q ? q.difficulty : "Medium";
  $("#q-co").value = q ? q.co || `CO${q.unit}` : "CO1";
  $("#q-topic").value = q ? q.topic || "" : "";
  updateSimilarityBox();
  $("#modal-question").hidden = false;
}

function updateSimilarityBox() {
  const text = $("#q-text").value.trim();
  const excludeId = $("#q-id").value || null;
  const box = $("#sim-check-box");

  if (text.length < 8) {
    box.hidden = true;
    return;
  }

  const best = findMostSimilar(text, state.bank, excludeId);
  const pct = Math.round(best.score * 100);
  box.hidden = false;
  box.classList.remove("warn", "high");
  if (pct >= 70) box.classList.add("high");
  else if (pct >= 45) box.classList.add("warn");

  $("#sim-box-score").textContent = `${pct}% similar`;
  $("#sim-bar-fill").style.width = `${pct}%`;

  if (best.question && pct >= 30) {
    const label = pct >= 70 ? "High duplicate risk!" : pct >= 45 ? "Similar question exists:" : "Closest match:";
    $("#sim-box-match").innerHTML = `<strong>${label}</strong> [U${best.question.unit}, ${best.question.marks}m] "${escapeHtml(best.question.text)}"`;
  } else {
    $("#sim-box-match").textContent = "Looks unique compared to the existing question bank.";
  }
}

/* Blueprint & Paper Generation */
function renderBlueprint() {
  const container = $("#blueprint-rows");
  container.innerHTML = state.blueprint
    .map(
      (sec, idx) => `
    <div class="bp-row">
      <label class="field">
        <span>Section Title</span>
        <input type="text" class="input bp-name" data-idx="${idx}" value="${escapeHtml(sec.name)}" />
      </label>
      <label class="field">
        <span>Questions</span>
        <input type="number" class="input bp-count" data-idx="${idx}" min="1" max="20" value="${sec.count}" />
      </label>
      <label class="field">
        <span>Marks Each</span>
        <select class="select bp-marks" data-idx="${idx}">
          <option value="2" ${Number(sec.marks) === 2 ? "selected" : ""}>2 Marks</option>
          <option value="5" ${Number(sec.marks) === 5 ? "selected" : ""}>5 Marks</option>
          <option value="10" ${Number(sec.marks) === 10 ? "selected" : ""}>10 Marks</option>
        </select>
      </label>
      <label class="field">
        <span>Difficulty Hint</span>
        <select class="select bp-diff" data-idx="${idx}">
          <option value="Balanced" ${sec.diffPref === "Balanced" ? "selected" : ""}>Balanced</option>
          <option value="Easy" ${sec.diffPref === "Easy" ? "selected" : ""}>Prefer Easy</option>
          <option value="Medium" ${sec.diffPref === "Medium" ? "selected" : ""}>Prefer Medium</option>
          <option value="Hard" ${sec.diffPref === "Hard" ? "selected" : ""}>Prefer Hard</option>
        </select>
      </label>
      <button class="icon-btn danger bp-remove" data-idx="${idx}" title="Remove section" style="height:36px;" ${state.blueprint.length <= 1 ? "disabled" : ""}>✕</button>
    </div>`
    )
    .join("");

  const total = state.blueprint.reduce((sum, s) => sum + Number(s.count) * Number(s.marks), 0);
  $("#gen-total-marks").textContent = total;
}

function updatePctHint() {
  const e = Number($("#gen-easy-pct").value) || 0;
  const m = Number($("#gen-med-pct").value) || 0;
  const h = Number($("#gen-hard-pct").value) || 0;
  const sum = e + m + h;
  const el = $("#gen-pct-hint");
  el.textContent = sum === 100 ? "Total: 100% (Valid)" : `Total: ${sum}% (Will be normalized to 100% automatically)`;
  el.style.color = sum === 100 ? "#15803d" : "#b45309";
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generatePaper(extraExcludeIds = null, overrideSetLabel = null) {
  const selectedUnits = $$("#gen-unit-checks input:checked").map((c) => Number(c.value));
  if (!selectedUnits.length) {
    toast("Please select at least one unit.", "warn");
    return;
  }

  const requireAllUnits = $("#gen-require-all-units").checked;
  const excludeUsed = $("#gen-exclude-used").checked;
  const checkSim = $("#gen-check-sim").checked;
  const simThreshold = Number($("#gen-sim-threshold").value) / 100;

  // Normalize difficulty targets
  let tEasy = Number($("#gen-easy-pct").value) || 0;
  let tMed = Number($("#gen-med-pct").value) || 0;
  let tHard = Number($("#gen-hard-pct").value) || 0;
  const tSum = tEasy + tMed + tHard || 100;
  const targetDiff = { Easy: tEasy / tSum, Medium: tMed / tSum, Hard: tHard / tSum };

  const targetTotalMarks = state.blueprint.reduce((sum, s) => sum + Number(s.count) * Number(s.marks), 0);
  const warnings = [];
  const pickedIds = new Set(extraExcludeIds ? [...extraExcludeIds] : []);
  const pickedTexts = [];
  const unitCounts = {};
  selectedUnits.forEach((u) => (unitCounts[u] = 0));
  const diffCounts = { Easy: 0, Medium: 0, Hard: 0 };

  let totalPicked = 0;

  const scoreCandidate = (q, prefDiff) => {
    let score = Math.random() * 0.4; // controlled randomness (Hybrid Method!)
    // Strongly favor uncovered units so every unit appears
    const uCount = unitCounts[q.unit] || 0;
    if (requireAllUnits && uCount === 0) score += 100;
    else score -= uCount * 8;

    // Difficulty balancing
    const expectedRatio = targetDiff[q.difficulty] || 0.33;
    const actualRatio = totalPicked > 0 ? diffCounts[q.difficulty] / totalPicked : 0;
    score += (expectedRatio - actualRatio) * 14;

    if (prefDiff && prefDiff !== "Balanced" && q.difficulty === prefDiff) {
      score += 5;
    }
    return score;
  };

  const isTooSimilar = (q) => {
    if (!checkSim) return false;
    return pickedTexts.some((t) => computeSimilarity(q.text, t) >= simThreshold);
  };

  const sections = state.blueprint.map((sec) => {
    const count = Math.max(1, Number(sec.count));
    const marks = Number(sec.marks);
    const questions = [];

    for (let i = 0; i < count; i++) {
      // Tier 1: strict match (marks, unit, unused, not picked, not similar)
      let pool = state.bank.filter(
        (q) =>
          Number(q.marks) === marks &&
          selectedUnits.includes(Number(q.unit)) &&
          !pickedIds.has(q.id) &&
          (!excludeUsed || !q.used) &&
          !isTooSimilar(q)
      );

      // Tier 2: relax similarity check
      if (!pool.length && checkSim) {
        pool = state.bank.filter(
          (q) =>
            Number(q.marks) === marks &&
            selectedUnits.includes(Number(q.unit)) &&
            !pickedIds.has(q.id) &&
            (!excludeUsed || !q.used)
        );
        if (pool.length) warnings.push(`Similarity check relaxed once for ${sec.name} (${marks}m) due to limited pool.`);
      }

      // Tier 3: relax used exclusion
      if (!pool.length && excludeUsed) {
        pool = state.bank.filter(
          (q) => Number(q.marks) === marks && selectedUnits.includes(Number(q.unit)) && !pickedIds.has(q.id)
        );
        if (pool.length) warnings.push(`Included a previously used ${marks}-mark question in ${sec.name} (not enough unused questions left).`);
      }

      if (!pool.length) {
        warnings.push(`Could not fill slot ${i + 1} in ${sec.name} (${marks}m) — add more ${marks}-mark questions to the bank.`);
        continue;
      }

      // Rank candidates with hybrid scoring + randomness
      const ranked = shuffle(pool).sort((a, b) => scoreCandidate(b, sec.diffPref) - scoreCandidate(a, sec.diffPref));
      const chosen = ranked[0];

      pickedIds.add(chosen.id);
      pickedTexts.push(chosen.text);
      unitCounts[chosen.unit] = (unitCounts[chosen.unit] || 0) + 1;
      diffCounts[chosen.difficulty] = (diffCounts[chosen.difficulty] || 0) + 1;
      totalPicked++;

      questions.push({
        slotId: uid("slot"),
        bankId: chosen.id,
        text: chosen.text,
        unit: chosen.unit,
        marks: chosen.marks,
        difficulty: chosen.difficulty,
        co: chosen.co || `CO${chosen.unit}`,
        approved: false,
        edited: false,
      });
    }

    return { name: sec.name, marksPerQ: marks, questions };
  });

  const missingUnits = selectedUnits.filter((u) => !unitCounts[u]);
  if (missingUnits.length) {
    warnings.push(`Units not covered: Unit ${missingUnits.join(", Unit ")}. Increase section count or add matching questions.`);
  }

  const actualTotalMarks = sections.reduce((sum, s) => sum + s.questions.reduce((qs, q) => qs + Number(q.marks), 0), 0);

  const customInstructions = ($("#gen-instructions")?.value || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const setLabel = overrideSetLabel !== null ? overrideSetLabel : ($("#gen-set-label")?.value || "");

  state.draft = {
    id: uid("paper"),
    createdAt: new Date().toISOString(),
    status: "draft",
    template: $("#gen-template").value,
    meta: {
      college: $("#gen-college").value.trim() || "Institution Name",
      exam: $("#gen-exam").value.trim() || "Examination",
      subject: $("#gen-subject").value.trim() || "Subject",
      code: $("#gen-code").value.trim() || "CODE",
      date: $("#gen-date").value || new Date().toISOString().slice(0, 10),
      duration: $("#gen-duration").value.trim() || "3 Hours",
      setLabel,
      totalMarks: actualTotalMarks,
      targetTotalMarks,
    },
    instructions: customInstructions,
    selectedUnits,
    targetDiff,
    warnings: [...new Set(warnings)],
    sections,
  };

  state.previewPaper = state.draft;
  saveState();
  updateBadges();
  toast(setLabel ? `Draft ${setLabel} generated! Please complete teacher review.` : "Draft paper generated! Please complete teacher review.", "success");
  switchView("review");
}

/* Teacher Review */
function computePaperStats(paper) {
  const allQs = paper.sections.flatMap((s) => s.questions);
  const actualMarks = allQs.reduce((s, q) => s + Number(q.marks), 0);
  const coveredUnits = [...new Set(allQs.map((q) => Number(q.unit)))].sort((a, b) => a - b);
  const missingUnits = (paper.selectedUnits || []).filter((u) => !coveredUnits.includes(u));
  const diff = { Easy: 0, Medium: 0, Hard: 0 };
  const diffMarks = { Easy: 0, Medium: 0, Hard: 0 };
  const coMarks = {};
  allQs.forEach((q) => {
    diff[q.difficulty] = (diff[q.difficulty] || 0) + 1;
    diffMarks[q.difficulty] = (diffMarks[q.difficulty] || 0) + Number(q.marks);
    const coKey = q.co || `CO${q.unit}`;
    coMarks[coKey] = (coMarks[coKey] || 0) + Number(q.marks);
  });

  // Highest pair similarity inside paper
  let maxPair = 0;
  for (let i = 0; i < allQs.length; i++) {
    for (let j = i + 1; j < allQs.length; j++) {
      const s = computeSimilarity(allQs[i].text, allQs[j].text);
      if (s > maxPair) maxPair = s;
    }
  }
  const approvedCount = allQs.filter((q) => q.approved).length;
  return { totalQs: allQs.length, actualMarks, coveredUnits, missingUnits, diff, diffMarks, coMarks, maxPair: Math.round(maxPair * 100), approvedCount };
}

function updateReviewSummaryStrip() {
  if (!state.draft) return;
  const p = state.draft;
  const st = computePaperStats(p);
  const marksMatch = st.actualMarks === p.meta.targetTotalMarks;
  $("#review-checks-strip").innerHTML = `
    <span class="pill ${marksMatch ? "success" : "danger"}">Marks: ${st.actualMarks} / ${p.meta.targetTotalMarks}</span>
    <span class="pill ${st.missingUnits.length ? "warn" : "success"}">Units: ${st.coveredUnits.map((u) => "U" + u).join(", ") || "None"}</span>
    <span class="pill">Easy ${st.diff.Easy} • Med ${st.diff.Medium} • Hard ${st.diff.Hard}</span>
    <span class="pill ${st.maxPair >= 60 ? "warn" : "success"}">Max Internal Similarity: ${st.maxPair}%</span>
  `;

  const pct = st.totalQs ? Math.round((st.approvedCount / st.totalQs) * 100) : 0;
  $("#approval-progress-text").textContent = `${st.approvedCount} / ${st.totalQs} approved (${pct}%)`;
  $("#approval-progress-fill").style.width = `${pct}%`;

  // Render Difficulty & CO Analytics
  const analyticsEl = $("#review-analytics");
  if (analyticsEl) {
    const tDiff = p.targetDiff || { Easy: 0.3, Medium: 0.45, Hard: 0.25 };
    const totalM = Math.max(1, st.actualMarks);
    const diffBars = ["Easy", "Medium", "Hard"]
      .map((d) => {
        const countPct = st.totalQs ? Math.round((st.diff[d] / st.totalQs) * 100) : 0;
        const targetPct = Math.round((tDiff[d] || 0) * 100);
        return `<div class="dist-row">
          <span>${d}</span>
          <div class="dist-track"><div class="dist-fill ${d.toLowerCase()}" style="width:${countPct}%"></div></div>
          <span class="dist-val">${countPct}% (tgt ${targetPct}%)</span>
        </div>`;
      })
      .join("");

    const coKeys = Object.keys(st.coMarks).sort();
    const coBars = coKeys.length
      ? coKeys
          .map((co) => {
            const m = st.coMarks[co];
            const pctM = Math.round((m / totalM) * 100);
            return `<div class="dist-row">
              <span>${escapeHtml(co)}</span>
              <div class="dist-track"><div class="dist-fill co" style="width:${pctM}%"></div></div>
              <span class="dist-val">${m}m (${pctM}%)</span>
            </div>`;
          })
          .join("")
      : `<div class="hint">No questions yet.</div>`;

    analyticsEl.innerHTML = `
      <div class="analytics-card">
        <div class="analytics-title">Difficulty Distribution (Actual vs Target)</div>
        ${diffBars}
      </div>
      <div class="analytics-card">
        <div class="analytics-title">Course Outcome (CO) Marks Breakdown</div>
        ${coBars}
      </div>`;
  }
}

function renderReview() {
  updateBadges();
  const empty = $("#review-empty");
  const content = $("#review-content");
  if (!state.draft) {
    empty.hidden = false;
    content.hidden = true;
    return;
  }

  empty.hidden = true;
  content.hidden = false;

  const p = state.draft;
  const st = computePaperStats(p);
  const isFinal = p.status === "finalized";

  const pill = $("#review-status-pill");
  pill.textContent = isFinal ? "Finalized & Approved" : "Draft — Needs Teacher Review";
  pill.className = isFinal ? "pill success" : "pill warn";

  const setSuffix = p.meta.setLabel ? ` [${p.meta.setLabel}]` : "";
  $("#review-paper-title").textContent = `${p.meta.exam} — ${p.meta.subject} (${p.meta.code})${setSuffix}`;
  $("#review-paper-meta").textContent = `${p.meta.college} • ${p.meta.date} • ${p.meta.duration} • ${st.totalQs} questions`;

  updateReviewSummaryStrip();

  const warnBox = $("#review-warnings");
  if (p.warnings && p.warnings.length) {
    warnBox.hidden = false;
    warnBox.innerHTML = `<strong>Generator Notes:</strong><ul style="margin:4px 0 0 18px;">${p.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join("")}</ul>`;
  } else {
    warnBox.hidden = true;
  }

  const btnFinal = $("#btn-finalize-paper");
  btnFinal.disabled = isFinal;
  btnFinal.textContent = isFinal ? "Already Finalized" : "Finalize & Mark Used";

  const container = $("#review-sections-container");
  let qNum = 1;
  container.innerHTML = p.sections
    .map(
      (sec, sIdx) => `
    <div class="card review-section-card">
      <div class="card-header" style="margin-bottom:4px;">
        <h2>${escapeHtml(sec.name)}</h2>
        <span class="hint">${sec.questions.length} × ${sec.marksPerQ} Marks</span>
      </div>
      ${sec.questions
        .map(
          (q, qIdx) => `
        <div class="review-q-item ${q.approved ? "approved" : ""}">
          <div class="review-q-top">
            <div class="review-q-tags">
              <strong>Q${qNum++}.</strong>
              <span class="pill">Unit ${q.unit}</span>
              <span class="pill">${q.marks} Marks</span>
              <span class="badge-diff ${q.difficulty}">${q.difficulty}</span>
              <span class="pill muted">${escapeHtml(q.co || "CO" + q.unit)}</span>
              ${q.edited ? `<span class="pill warn">Edited</span>` : ""}
            </div>
            <div class="review-q-controls">
              <button class="btn btn-secondary btn-sm" data-rev-action="swap" data-s="${sIdx}" data-q="${qIdx}" ${isFinal ? "disabled" : ""}>↻ Swap</button>
              <button class="btn btn-secondary btn-sm" data-rev-action="rephrase" data-s="${sIdx}" data-q="${qIdx}" ${isFinal ? "disabled" : ""}>✦ Rephrase</button>
              <label class="approve-toggle">
                <input type="checkbox" data-rev-action="approve" data-s="${sIdx}" data-q="${qIdx}" ${q.approved ? "checked" : ""} ${isFinal ? "disabled" : ""} />
                ${q.approved ? "Approved" : "Approve"}
              </label>
            </div>
          </div>
          <textarea class="review-q-text" rows="2" data-rev-action="edit-text" data-s="${sIdx}" data-q="${qIdx}" ${isFinal ? "disabled" : ""}>${escapeHtml(q.text)}</textarea>
        </div>`
        )
        .join("")}
    </div>`
    )
    .join("");
}

function swapDraftQuestion(sIdx, qIdx) {
  const p = state.draft;
  if (!p) return;
  const current = p.sections[sIdx].questions[qIdx];
  const usedInDraft = new Set(p.sections.flatMap((s) => s.questions.map((q) => q.bankId)));

  // Prefer same unit + same marks + unused
  let pool = state.bank.filter(
    (q) => Number(q.marks) === Number(current.marks) && Number(q.unit) === Number(current.unit) && !usedInDraft.has(q.id) && !q.used
  );
  if (!pool.length) {
    pool = state.bank.filter((q) => Number(q.marks) === Number(current.marks) && !usedInDraft.has(q.id) && !q.used);
  }
  if (!pool.length) {
    pool = state.bank.filter((q) => Number(q.marks) === Number(current.marks) && !usedInDraft.has(q.id));
  }
  if (!pool.length) {
    toast("No alternate questions available with the same marks.", "warn");
    return;
  }

  const pick = shuffle(pool)[0];
  p.sections[sIdx].questions[qIdx] = {
    slotId: current.slotId,
    bankId: pick.id,
    text: pick.text,
    unit: pick.unit,
    marks: pick.marks,
    difficulty: pick.difficulty,
    co: pick.co || `CO${pick.unit}`,
    approved: false,
    edited: false,
  };
  saveState();
  renderReview();
  toast(`Swapped with a question from Unit ${pick.unit}.`, "info");
}

function finalizeDraftPaper() {
  if (!state.draft) return;
  const allQs = state.draft.sections.flatMap((s) => s.questions);
  const unapproved = allQs.filter((q) => !q.approved).length;
  if (unapproved > 0) {
    const ok = confirm(`${unapproved} question(s) are not yet checked as approved. Finalize anyway?`);
    if (!ok) return;
    allQs.forEach((q) => (q.approved = true));
  }

  const label = `${state.draft.meta.exam}${state.draft.meta.setLabel ? " " + state.draft.meta.setLabel : ""} (${state.draft.meta.date})`;
  state.draft.status = "finalized";
  state.draft.finalizedAt = new Date().toISOString();

  // Mark every included question as Used in the Question Bank (Limitation 01)
  let markedCount = 0;
  for (const q of allQs) {
    const bankQ = state.bank.find((b) => b.id === q.bankId);
    if (bankQ) {
      bankQ.used = true;
      bankQ.usedIn = label;
      markedCount++;
    }
  }

  // Save snapshot into history
  state.history.unshift(structuredClone(state.draft));
  state.previewPaper = state.history[0];
  saveState();
  updateBadges();
  renderDashboard();
  toast(`Paper finalized! ${markedCount} question(s) marked as Used in the bank.`, "success");
  switchView("templates");
}

/* Templates & Preview */
function getPaperHtml(paper, template, showTags, showInstructions, showAudit = false) {
  if (!paper) {
    return `<div style="text-align:center; padding:60px 20px; color:#6b7280; font-family:sans-serif;">
      <h2>No Question Paper Selected</h2>
      <p style="margin-top:8px;">Generate a paper or open one from Paper History to preview and export.</p>
    </div>`;
  }

  const m = paper.meta;
  const totalMarks = paper.sections.reduce((s, sec) => s + sec.questions.reduce((qs, q) => qs + Number(q.marks), 0), 0);
  const setBadge = m.setLabel ? `<div class="paper-set-badge">${escapeHtml(m.setLabel)}</div>` : "";

  const headerHtml =
    template === "midterm"
      ? `<div class="paper-header compact">
          <div>
            <div class="paper-college">${escapeHtml(m.college)}</div>
            <div class="paper-exam">${escapeHtml(m.exam)} — ${escapeHtml(m.subject)} (${escapeHtml(m.code)})</div>
            ${setBadge}
          </div>
          <div style="text-align:right; font-size:12px;">
            <div><strong>Date:</strong> ${escapeHtml(m.date)}</div>
            <div><strong>Time:</strong> ${escapeHtml(m.duration)} | <strong>Max Marks:</strong> ${totalMarks}</div>
          </div>
        </div>`
      : `<div class="paper-header">
          <div class="paper-college">${escapeHtml(m.college)}</div>
          <div class="paper-exam">${escapeHtml(m.exam)}</div>
          <div style="font-size:14px; margin-top:2px;"><strong>${escapeHtml(m.subject)}</strong> (${escapeHtml(m.code)})</div>
          ${setBadge}
          <div class="paper-meta-grid">
            <span><strong>Date:</strong> ${escapeHtml(m.date)}</span>
            <span><strong>Duration:</strong> ${escapeHtml(m.duration)}</span>
            <span><strong>Maximum Marks:</strong> ${totalMarks}</span>
          </div>
        </div>`;

  const instrLines =
    Array.isArray(paper.instructions) && paper.instructions.length
      ? paper.instructions
      : [
          "Answer all questions as directed in each section.",
          "Figures to the right indicate full marks.",
          "Illustrate answers with neat diagrams, pseudocode, or examples wherever necessary.",
        ];

  const instrHtml = showInstructions
    ? `<div class="paper-instructions">
        <strong>General Instructions:</strong>
        <ul>
          ${instrLines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}
        </ul>
      </div>`
    : "";

  let qNum = 1;
  let bodyHtml = "";

  if (template === "obe") {
    bodyHtml = paper.sections
      .map((sec) => {
        const secMarks = sec.questions.reduce((s, q) => s + Number(q.marks), 0);
        return `
        <div class="paper-section">
          <div class="paper-section-head">
            <span>${escapeHtml(sec.name)}</span>
            <span>${secMarks} Marks</span>
          </div>
          <table class="obe-table">
            <thead>
              <tr>
                <th style="width:46px;">Q.No</th>
                <th>Question</th>
                ${showTags ? `<th style="width:52px;">Unit</th><th style="width:54px;">CO</th><th style="width:66px;">Level</th>` : ""}
                <th style="width:56px; text-align:right;">Marks</th>
              </tr>
            </thead>
            <tbody>
              ${sec.questions
                .map(
                  (q) => `
                <tr>
                  <td><strong>${qNum++}</strong></td>
                  <td>${escapeHtml(q.text)}</td>
                  ${showTags ? `<td style="text-align:center;">U${q.unit}</td><td style="text-align:center;">${escapeHtml(q.co || "CO" + q.unit)}</td><td style="text-align:center;">${q.difficulty}</td>` : ""}
                  <td style="text-align:right;"><strong>${q.marks}</strong></td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>`;
      })
      .join("");
  } else {
    bodyHtml = paper.sections
      .map((sec) => {
        const secMarks = sec.questions.reduce((s, q) => s + Number(q.marks), 0);
        return `
        <div class="paper-section">
          <div class="paper-section-head">
            <span>${escapeHtml(sec.name)}</span>
            <span>(${sec.questions.length} × ${sec.marksPerQ} = ${secMarks} Marks)</span>
          </div>
          ${sec.questions
            .map(
              (q) => `
            <div class="paper-q-row">
              <div class="paper-q-num">${qNum++}.</div>
              <div class="paper-q-body">
                ${escapeHtml(q.text)}
                ${showTags ? `<span class="paper-q-tags">[U${q.unit} | ${q.difficulty} | ${escapeHtml(q.co || "CO" + q.unit)}]</span>` : ""}
              </div>
              <div class="paper-q-marks">[${q.marks}]</div>
            </div>`
            )
            .join("")}
        </div>`;
      })
      .join("");
  }

  let auditHtml = "";
  if (showAudit) {
    const st = computePaperStats(paper);
    const totalM = Math.max(1, st.actualMarks);
    const coRows = Object.keys(st.coMarks)
      .sort()
      .map(
        (co) => `<tr><td>${escapeHtml(co)}</td><td style="text-align:right;">${st.coMarks[co]}</td><td style="text-align:right;">${Math.round((st.coMarks[co] / totalM) * 100)}%</td></tr>`
      )
      .join("");
    const diffRows = ["Easy", "Medium", "Hard"]
      .map(
        (d) => `<tr><td>${d}</td><td style="text-align:center;">${st.diff[d]}</td><td style="text-align:right;">${st.diffMarks[d]} (${Math.round((st.diffMarks[d] / totalM) * 100)}%)</td></tr>`
      )
      .join("");
    auditHtml = `
      <div class="audit-section">
        <div class="audit-title">OBE Blueprint Audit Summary (For Faculty / Accreditation Records)</div>
        <div class="audit-grid">
          <table class="obe-table">
            <thead><tr><th>Course Outcome</th><th style="text-align:right;">Marks</th><th style="text-align:right;">Share</th></tr></thead>
            <tbody>${coRows}</tbody>
          </table>
          <table class="obe-table">
            <thead><tr><th>Difficulty</th><th style="text-align:center;">Questions</th><th style="text-align:right;">Marks (%)</th></tr></thead>
            <tbody>${diffRows}</tbody>
          </table>
        </div>
      </div>`;
  }

  const footerHtml = `<div class="paper-footer">
    ${paper.status === "finalized" ? "Approved & Finalized Question Paper" : "DRAFT — Pending Teacher Review"} • Generated with PaperCraft AI • *** End of Question Paper ***
  </div>`;

  return headerHtml + instrHtml + bodyHtml + footerHtml + auditHtml;
}

function renderPreview() {
  const paper = state.previewPaper || state.draft || state.history[0] || null;
  state.previewPaper = paper;

  if (paper && paper.template) {
    $("#preview-template-select").value = paper.template;
  }
  const tpl = $("#preview-template-select").value;
  const showTags = $("#preview-show-tags").checked;
  const showInstr = $("#preview-show-instructions").checked;
  const showAudit = $("#preview-show-audit")?.checked || false;

  $("#preview-draft-notice").hidden = !(paper && paper.status !== "finalized");
  $("#paper-preview-sheet").innerHTML = getPaperHtml(paper, tpl, showTags, showInstr, showAudit);
}

function exportWordDoc() {
  const paper = state.previewPaper;
  if (!paper) {
    toast("No question paper available to export.", "warn");
    return;
  }
  const tpl = $("#preview-template-select").value;
  const showTags = $("#preview-show-tags").checked;
  const showInstr = $("#preview-show-instructions").checked;
  const showAudit = $("#preview-show-audit")?.checked || false;
  const inner = getPaperHtml(paper, tpl, showTags, showInstr, showAudit);

  const docHtml = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(paper.meta.subject)} Question Paper</title>
      <style>
        body { font-family: "Times New Roman", serif; font-size: 12pt; color: #111; }
        .paper-header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 12px; }
        .paper-college { font-size: 16pt; font-weight: bold; text-transform: uppercase; }
        .paper-exam { font-size: 13pt; font-weight: bold; }
        .paper-meta-grid { margin-top: 8px; font-size: 10.5pt; }
        .paper-meta-grid span { margin: 0 12px; }
        .paper-instructions { background: #f5f5f5; border: 1px solid #ccc; padding: 8px 12px; margin-bottom: 14px; font-size: 10.5pt; }
        .paper-section-head { font-weight: bold; font-size: 12pt; border-bottom: 1px solid #333; padding-bottom: 2px; margin: 14px 0 8px; text-transform: uppercase; }
        .paper-q-row { margin-bottom: 8px; }
        .paper-q-num, .paper-q-body, .paper-q-marks { display: inline; }
        .paper-q-num { font-weight: bold; margin-right: 6px; }
        .paper-q-marks { font-weight: bold; float: right; }
        .paper-q-tags { font-size: 9pt; color: #555; margin-left: 6px; }
        .obe-table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 10.5pt; }
        .obe-table th, .obe-table td { border: 1px solid #333; padding: 6px; vertical-align: top; }
        .obe-table th { background: #eee; }
        .paper-footer { margin-top: 24px; border-top: 1px solid #ccc; padding-top: 8px; text-align: center; font-size: 10pt; color: #555; }
        .paper-set-badge { display: inline-block; border: 1px solid #000; padding: 2px 8px; font-size: 9pt; font-weight: bold; margin-top: 4px; }
        .audit-section { margin-top: 20px; border-top: 1px dashed #666; padding-top: 10px; }
        .audit-title { font-weight: bold; font-size: 10.5pt; margin-bottom: 6px; }
      </style>
    </head>
    <body>${inner}</body>
    </html>`;

  const blob = new Blob(["\ufeff", docHtml], { type: "application/msword" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeCode = (paper.meta.code || "paper").replace(/[^a-zA-Z0-9_-]/g, "");
  a.href = url;
  a.download = `${safeCode}_${paper.meta.date || "exam"}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast("Downloaded Word (.doc) file!", "success");
}

/* History */
function renderHistory() {
  const el = $("#history-list");
  if (!state.history.length) {
    el.innerHTML = `<div class="empty-state" style="padding:28px;"><p>No finalized papers yet. Finalize a paper from Teacher Review to see it here.</p></div>`;
    return;
  }
  el.innerHTML = state.history
    .map((h, idx) => {
      const qCount = h.sections.reduce((s, sec) => s + sec.questions.length, 0);
      return `
      <div class="history-item">
        <div>
          <div class="history-title">${escapeHtml(h.meta.exam)}${h.meta.setLabel ? " [" + escapeHtml(h.meta.setLabel) + "]" : ""} — ${escapeHtml(h.meta.subject)} (${escapeHtml(h.meta.code)})</div>
          <div class="history-meta">${escapeHtml(h.meta.college)} • ${escapeHtml(h.meta.date)} • ${h.meta.totalMarks} Marks • ${qCount} Questions • Template: ${escapeHtml(h.template)}</div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn btn-secondary btn-sm" data-hist-action="preview" data-idx="${idx}">Preview / Export</button>
          <button class="btn btn-secondary btn-sm" data-hist-action="release" data-idx="${idx}" title="Mark this paper's questions as Available again">Release Used</button>
          <button class="btn btn-danger btn-sm" data-hist-action="delete" data-idx="${idx}">Delete</button>
        </div>
      </div>`;
    })
    .join("");
}

/* CSV Helpers */
function escapeCsvCell(val) {
  const s = String(val ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ",") {
        out.push(cur);
        cur = "";
      } else cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function exportBankCsv() {
  const headers = ["id", "unit", "marks", "difficulty", "co", "topic", "text", "used", "usedIn"];
  const lines = [
    headers.join(","),
    ...state.bank.map((q) => headers.map((h) => escapeCsvCell(q[h] ?? "")).join(",")),
  ];
  const blob = new Blob(["\ufeff", lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "papercraft-question-bank.csv";
  a.click();
  URL.revokeObjectURL(url);
  toast("Exported question bank CSV.", "success");
}

/* Duplicate Scanner */
function renderDuplicateScan() {
  const threshold = Number($("#dup-threshold").value) / 100;
  $("#dup-threshold-label").textContent = `${Math.round(threshold * 100)}%`;
  const pairs = [];
  for (let i = 0; i < state.bank.length; i++) {
    for (let j = i + 1; j < state.bank.length; j++) {
      const score = computeSimilarity(state.bank[i].text, state.bank[j].text);
      if (score >= threshold) {
        pairs.push({ a: state.bank[i], b: state.bank[j], score });
      }
    }
  }
  pairs.sort((x, y) => y.score - x.score);
  $("#dup-summary").textContent = pairs.length ? `Found ${pairs.length} similar pair(s)` : "No pairs above threshold";
  const list = $("#dup-results-list");
  if (!pairs.length) {
    list.innerHTML = `<div class="empty-state" style="padding:28px;"><p>No duplicate or highly similar question pairs found at ${Math.round(threshold * 100)}% or above.</p></div>`;
    return;
  }
  list.innerHTML = pairs
    .slice(0, 40)
    .map((pair) => {
      const pct = Math.round(pair.score * 100);
      const badgeCls = pct >= 70 ? "danger" : "warn";
      return `
        <div class="dup-pair-card">
          <div class="dup-pair-head">
            <span class="pill ${badgeCls}">${pct}% Similar</span>
            <span class="hint">U${pair.a.unit} (${pair.a.marks}m) vs U${pair.b.unit} (${pair.b.marks}m)</span>
          </div>
          <div class="dup-q-row">
            <span><strong>[U${pair.a.unit}, ${pair.a.marks}m]</strong> ${escapeHtml(pair.a.text)}</span>
            <button class="icon-btn danger" data-dup-del="${pair.a.id}" title="Delete this question">Delete</button>
          </div>
          <div class="dup-q-row">
            <span><strong>[U${pair.b.unit}, ${pair.b.marks}m]</strong> ${escapeHtml(pair.b.text)}</span>
            <button class="icon-btn danger" data-dup-del="${pair.b.id}" title="Delete this question">Delete</button>
          </div>
        </div>`;
    })
    .join("");
}

/* Event Wiring */
function initEvents() {
  // Sidebar navigation
  $$(".nav-item").forEach((btn) => btn.addEventListener("click", () => switchView(btn.dataset.view)));
  $$("[data-goto]").forEach((btn) => btn.addEventListener("click", () => switchView(btn.dataset.goto)));

  // Topbar quick actions
  $("#btn-quick-add").addEventListener("click", () => openQuestionModal(null));
  $("#btn-quick-generate").addEventListener("click", () => switchView("generate"));

  // Close modals
  $$("[data-close]").forEach((btn) => btn.addEventListener("click", () => ($(`#${btn.dataset.close}`).hidden = true)));
  $$(".modal-backdrop").forEach((bd) =>
    bd.addEventListener("click", (e) => {
      if (e.target === bd) bd.hidden = true;
    })
  );

  // Bank filters
  ["#bank-search", "#bank-filter-unit", "#bank-filter-marks", "#bank-filter-diff", "#bank-filter-status"].forEach((sel) => {
    $(sel).addEventListener("input", renderBank);
    $(sel).addEventListener("change", renderBank);
  });

  $("#btn-add-question").addEventListener("click", () => openQuestionModal(null));

  $("#btn-reset-used").addEventListener("click", () => {
    if (!confirm("Reset ALL questions back to Available (Unused)?")) return;
    state.bank.forEach((q) => {
      q.used = false;
      q.usedIn = null;
    });
    saveState();
    renderBank();
    renderDashboard();
    toast("All questions reset to Available.", "success");
  });

  $("#btn-export-bank").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state.bank, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "papercraft-question-bank.json";
    a.click();
    URL.revokeObjectURL(url);
    toast("Exported question bank JSON.", "success");
  });

  $("#btn-export-csv").addEventListener("click", exportBankCsv);

  $("#input-import-csv").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = (await file.text()).replace(/^\uFEFF/, "");
      const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) throw new Error("Empty CSV");
      const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
      const idxOf = (name) => headers.indexOf(name);
      const iText = idxOf("text");
      const iUnit = idxOf("unit");
      const iMarks = idxOf("marks");
      if (iText === -1 || iUnit === -1 || iMarks === -1) {
        throw new Error("Missing required columns: unit, marks, text");
      }
      let added = 0;
      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const text = (cols[iText] || "").trim();
        const unit = Number(cols[iUnit]);
        const marks = Number(cols[iMarks]);
        if (!text || !unit || !marks) continue;
        const diff = idxOf("difficulty") !== -1 ? (cols[idxOf("difficulty")] || "Medium").trim() : "Medium";
        const co = idxOf("co") !== -1 ? (cols[idxOf("co")] || `CO${unit}`).trim() : `CO${unit}`;
        const topic = idxOf("topic") !== -1 ? (cols[idxOf("topic")] || "").trim() : "";
        const usedVal = idxOf("used") !== -1 ? String(cols[idxOf("used")]).trim().toLowerCase() : "false";
        const usedIn = idxOf("usedin") !== -1 ? (cols[idxOf("usedin")] || "").trim() || null : null;
        state.bank.push({
          id: uid("q"),
          unit,
          marks,
          difficulty: ["Easy", "Medium", "Hard"].includes(diff) ? diff : "Medium",
          co: co || `CO${unit}`,
          topic,
          text,
          used: usedVal === "true" || usedVal === "1" || usedVal === "yes",
          usedIn,
        });
        added++;
      }
      saveState();
      renderBank();
      renderDashboard();
      toast(`Imported ${added} question(s) from CSV.`, "success");
    } catch (err) {
      toast(`CSV import failed: ${err.message}`, "error");
    }
    e.target.value = "";
  });

  $("#btn-scan-duplicates").addEventListener("click", () => {
    renderDuplicateScan();
    $("#modal-duplicates").hidden = false;
  });

  $("#dup-threshold").addEventListener("input", renderDuplicateScan);

  $("#dup-results-list").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-dup-del]");
    if (!btn) return;
    if (!confirm("Delete this question from the bank?")) return;
    const delId = btn.dataset.dupDel;
    state.bank = state.bank.filter((q) => q.id !== delId);
    saveState();
    renderDuplicateScan();
    renderBank();
    renderDashboard();
    toast("Question deleted.", "info");
  });

  $("#input-import-bank").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed)) throw new Error("Invalid format");
      let added = 0;
      for (const item of parsed) {
        if (item.text && item.unit && item.marks) {
          state.bank.push({
            id: uid("q"),
            unit: Number(item.unit),
            marks: Number(item.marks),
            difficulty: item.difficulty || "Medium",
            co: item.co || `CO${item.unit}`,
            topic: item.topic || "",
            text: String(item.text).trim(),
            used: Boolean(item.used),
            usedIn: item.usedIn || null,
          });
          added++;
        }
      }
      saveState();
      renderBank();
      toast(`Imported ${added} question(s).`, "success");
    } catch {
      toast("Could not import JSON file. Check format.", "error");
    }
    e.target.value = "";
  });

  // Bank table actions
  $("#bank-tbody").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const id = btn.dataset.id;
    const q = state.bank.find((x) => x.id === id);
    if (!q) return;

    if (btn.dataset.action === "edit") openQuestionModal(q);
    if (btn.dataset.action === "delete") {
      if (!confirm("Delete this question from the bank?")) return;
      state.bank = state.bank.filter((x) => x.id !== id);
      saveState();
      renderBank();
      toast("Question deleted.", "info");
    }
    if (btn.dataset.action === "toggle-used") {
      q.used = !q.used;
      q.usedIn = q.used ? "Manually marked" : null;
      saveState();
      renderBank();
      toast(q.used ? "Marked as Used." : "Marked as Available.", "info");
    }
    if (btn.dataset.action === "rephrase") {
      btn.disabled = true;
      const res = await aiRephrase(q.text, state.settings);
      btn.disabled = false;
      openQuestionModal({ ...q, text: res.text });
      toast(res.source === "api" ? "Rephrased with live AI. Review before saving." : "Rephrased with built-in AI helper. Review before saving.", "info");
    }
  });

  // Question modal form
  $("#q-text").addEventListener("input", updateSimilarityBox);

  $("#btn-modal-rephrase").addEventListener("click", async () => {
    const txt = $("#q-text").value.trim();
    if (!txt) return;
    const res = await aiRephrase(txt, state.settings);
    $("#q-text").value = res.text;
    updateSimilarityBox();
    toast("Question rephrased. Check similarity before saving.", "info");
  });

  $("#form-question").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = $("#q-id").value;
    const text = $("#q-text").value.trim();
    const best = findMostSimilar(text, state.bank, id || null);
    if (best.score >= 0.85) {
      if (!confirm(`Warning: This question is ${Math.round(best.score * 100)}% similar to an existing question. Save anyway?`)) {
        return;
      }
    }

    const payload = {
      unit: Number($("#q-unit").value),
      marks: Number($("#q-marks").value),
      difficulty: $("#q-diff").value,
      co: $("#q-co").value,
      topic: $("#q-topic").value.trim(),
      text,
    };

    if (id) {
      const existing = state.bank.find((q) => q.id === id);
      if (existing) Object.assign(existing, payload);
      toast("Question updated.", "success");
    } else {
      state.bank.unshift({ id: uid("q"), ...payload, used: false, usedIn: null });
      toast("Question added to bank.", "success");
    }
    saveState();
    $("#modal-question").hidden = true;
    renderBank();
    renderDashboard();
  });

  // AI Draft modal
  $("#btn-ai-draft-modal").addEventListener("click", () => {
    $("#ai-draft-result").hidden = true;
    $("#btn-save-ai-draft").disabled = true;
    $("#ai-mode-hint").textContent = state.settings.apiKey
      ? `Live AI enabled (${state.settings.model}). Falls back to offline drafter if unreachable.`
      : "Using built-in offline Bloom's taxonomy drafter (add an API key in Settings for live LLM generation).";
    $("#modal-ai-draft").hidden = false;
  });

  $("#btn-run-ai-draft").addEventListener("click", async () => {
    const params = {
      unit: Number($("#ai-unit").value),
      marks: Number($("#ai-marks").value),
      difficulty: $("#ai-diff").value,
      topic: $("#ai-topic").value.trim(),
    };
    const btn = $("#btn-run-ai-draft");
    btn.disabled = true;
    btn.textContent = "Drafting...";
    const res = await aiDraftNew(params, state.settings);
    btn.disabled = false;
    btn.textContent = "Generate Draft";

    $("#ai-draft-text").value = res.text;
    const sim = findMostSimilar(res.text, state.bank);
    $("#ai-draft-sim").textContent = `Similarity vs bank: ${Math.round(sim.score * 100)}% ${sim.score >= 0.6 ? "(Consider tweaking wording)" : "(Unique)"}`;
    $("#ai-draft-result").hidden = false;
    $("#btn-save-ai-draft").disabled = false;
  });

  $("#btn-save-ai-draft").addEventListener("click", () => {
    const text = $("#ai-draft-text").value.trim();
    if (!text) return;
    const unit = Number($("#ai-unit").value);
    state.bank.unshift({
      id: uid("q"),
      unit,
      marks: Number($("#ai-marks").value),
      difficulty: $("#ai-diff").value,
      co: `CO${unit}`,
      topic: $("#ai-topic").value.trim(),
      text,
      used: false,
      usedIn: null,
    });
    saveState();
    $("#modal-ai-draft").hidden = true;
    renderBank();
    toast("AI-drafted question added to bank.", "success");
  });

  // Generator controls
  ["#gen-easy-pct", "#gen-med-pct", "#gen-hard-pct"].forEach((s) => $(s).addEventListener("input", updatePctHint));
  $("#gen-sim-threshold").addEventListener("input", (e) => ($("#gen-sim-label").textContent = `${e.target.value}%`));

  $("#blueprint-rows").addEventListener("input", (e) => {
    const idx = Number(e.target.dataset.idx);
    if (Number.isNaN(idx)) return;
    if (e.target.classList.contains("bp-name")) state.blueprint[idx].name = e.target.value;
    if (e.target.classList.contains("bp-count")) state.blueprint[idx].count = Math.max(1, Number(e.target.value) || 1);
    const total = state.blueprint.reduce((sum, s) => sum + Number(s.count) * Number(s.marks), 0);
    $("#gen-total-marks").textContent = total;
  });

  $("#blueprint-rows").addEventListener("change", (e) => {
    const idx = Number(e.target.dataset.idx);
    if (Number.isNaN(idx)) return;
    if (e.target.classList.contains("bp-marks")) state.blueprint[idx].marks = Number(e.target.value);
    if (e.target.classList.contains("bp-diff")) state.blueprint[idx].diffPref = e.target.value;
    renderBlueprint();
  });

  $("#blueprint-rows").addEventListener("click", (e) => {
    const btn = e.target.closest(".bp-remove");
    if (!btn) return;
    state.blueprint.splice(Number(btn.dataset.idx), 1);
    renderBlueprint();
  });

  $("#btn-add-section").addEventListener("click", () => {
    state.blueprint.push({ name: `Part ${String.fromCharCode(65 + state.blueprint.length)}`, count: 2, marks: 5, diffPref: "Balanced" });
    renderBlueprint();
  });

  $$("[data-preset]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const p = btn.dataset.preset;
      if (p === "30") {
        state.blueprint = [
          { name: "Part A — Short Answer", count: 5, marks: 2, diffPref: "Easy" },
          { name: "Part B — Analytical", count: 4, marks: 5, diffPref: "Balanced" },
        ];
      } else if (p === "70") {
        state.blueprint = [
          { name: "Part A — Short Answer", count: 5, marks: 2, diffPref: "Easy" },
          { name: "Part B — Medium Answer", count: 6, marks: 5, diffPref: "Balanced" },
          { name: "Part C — Long Answer", count: 3, marks: 10, diffPref: "Hard" },
        ];
      } else {
        state.blueprint = structuredClone(DEFAULT_BLUEPRINT);
      }
      renderBlueprint();
    })
  );

  $("#btn-run-generate").addEventListener("click", () => generatePaper());

  // Teacher Review events
  $("#btn-approve-all").addEventListener("click", () => {
    if (!state.draft) return;
    state.draft.sections.forEach((s) => s.questions.forEach((q) => (q.approved = true)));
    saveState();
    renderReview();
    toast("All questions marked as approved.", "success");
  });

  $("#btn-generate-alt-set").addEventListener("click", () => {
    if (!state.draft) return;
    const currentLabel = state.draft.meta.setLabel || "Set A";
    const nextLabel = currentLabel === "Set A" ? "Set B" : currentLabel === "Set B" ? "Set C" : "Set B";
    const excludeIds = new Set(state.draft.sections.flatMap((s) => s.questions.map((q) => q.bankId)));
    if (!confirm(`Generate parallel ${nextLabel} avoiding all ${excludeIds.size} questions from ${currentLabel}?`)) return;
    generatePaper(excludeIds, nextLabel);
  });

  $("#btn-regenerate-draft").addEventListener("click", () => {
    if (confirm("Generate a brand new draft paper using your current generator rules?")) {
      generatePaper();
    }
  });

  $("#btn-finalize-paper").addEventListener("click", finalizeDraftPaper);

  $("#review-sections-container").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-rev-action]");
    if (!btn || !state.draft) return;
    const sIdx = Number(btn.dataset.s);
    const qIdx = Number(btn.dataset.q);
    if (btn.dataset.revAction === "swap") swapDraftQuestion(sIdx, qIdx);
    if (btn.dataset.revAction === "rephrase") {
      const q = state.draft.sections[sIdx].questions[qIdx];
      btn.disabled = true;
      const res = await aiRephrase(q.text, state.settings);
      btn.disabled = false;
      q.text = res.text;
      q.edited = true;
      q.approved = false;
      saveState();
      renderReview();
      toast("Question rephrased — please verify and re-approve.", "info");
    }
  });

  $("#review-sections-container").addEventListener("change", (e) => {
    if (!state.draft) return;
    const act = e.target.dataset.revAction;
    if (act === "approve") {
      const sIdx = Number(e.target.dataset.s);
      const qIdx = Number(e.target.dataset.q);
      state.draft.sections[sIdx].questions[qIdx].approved = e.target.checked;
      saveState();
      renderReview();
    }
  });

  $("#review-sections-container").addEventListener("input", (e) => {
    if (!state.draft || e.target.dataset.revAction !== "edit-text") return;
    const sIdx = Number(e.target.dataset.s);
    const qIdx = Number(e.target.dataset.q);
    const q = state.draft.sections[sIdx].questions[qIdx];
    q.text = e.target.value;
    q.edited = true;
    if (q.approved) {
      q.approved = false;
      const card = e.target.closest(".review-q-item");
      if (card) {
        card.classList.remove("approved");
        const chk = card.querySelector('input[data-rev-action="approve"]');
        if (chk) chk.checked = false;
      }
    }
    saveState();
    updateReviewSummaryStrip();
  });

  // Preview & Export
  ["#preview-template-select", "#preview-show-tags", "#preview-show-instructions", "#preview-show-audit"].forEach((s) =>
    $(s)?.addEventListener("change", () => {
      if (state.previewPaper && s === "#preview-template-select") {
        state.previewPaper.template = $("#preview-template-select").value;
        saveState();
      }
      renderPreview();
    })
  );

  $("#btn-export-pdf").addEventListener("click", () => {
    if (!state.previewPaper) {
      toast("No question paper available to export.", "warn");
      return;
    }
    window.print();
  });

  $("#btn-export-word").addEventListener("click", exportWordDoc);

  // History actions
  $("#history-list").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-hist-action]");
    if (!btn) return;
    const idx = Number(btn.dataset.idx);
    if (btn.dataset.histAction === "preview") {
      state.previewPaper = state.history[idx];
      switchView("templates");
    }
    if (btn.dataset.histAction === "release") {
      const target = state.history[idx];
      if (!target) return;
      const bankIds = new Set(target.sections.flatMap((s) => s.questions.map((q) => q.bankId)));
      let count = 0;
      state.bank.forEach((q) => {
        if (bankIds.has(q.id) && q.used) {
          q.used = false;
          q.usedIn = null;
          count++;
        }
      });
      saveState();
      renderDashboard();
      toast(`Released ${count} question(s) back to Available.`, "success");
    }
    if (btn.dataset.histAction === "delete") {
      if (!confirm("Delete this paper from history? (Used flags in the bank remain unchanged unless you click Release Used.)")) return;
      const deleted = state.history[idx];
      state.history.splice(idx, 1);
      if (state.previewPaper && deleted && state.previewPaper.id === deleted.id) {
        state.previewPaper = state.draft || state.history[0] || null;
      }
      saveState();
      renderHistory();
      renderDashboard();
    }
  });

  // Settings Modal
  $("#btn-open-settings").addEventListener("click", () => {
    $("#set-endpoint").value = state.settings.endpoint || "";
    $("#set-model").value = state.settings.model || "";
    $("#set-apikey").value = state.settings.apiKey || "";
    $("#modal-settings").hidden = false;
  });

  $("#btn-save-settings").addEventListener("click", () => {
    state.settings.endpoint = $("#set-endpoint").value.trim();
    state.settings.model = $("#set-model").value.trim() || "gpt-4o-mini";
    state.settings.apiKey = $("#set-apikey").value.trim();
    saveState();
    $("#modal-settings").hidden = true;
    toast("Settings saved locally in browser.", "success");
  });

  $("#btn-reset-demo").addEventListener("click", () => {
    if (!confirm("Reset the entire app to fresh demo data?")) return;
    Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
    loadState();
    $("#modal-settings").hidden = true;
    renderDashboard();
    toast("Demo data restored.", "info");
  });
}

/* Boot */
loadState();
$("#gen-date").value = new Date().toISOString().slice(0, 10);
initEvents();
updatePctHint();
renderDashboard();
renderBlueprint();
