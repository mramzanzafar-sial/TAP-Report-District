/* =========================================================
   تنظیم اساتذہ پاکستان — ضلعی کارکردگی رپورٹ
   Application logic
   =========================================================
   DEPLOYMENT NOTE:
   Set CONFIG.SCRIPT_URL below to your deployed Google Apps
   Script Web App URL (see Code.gs + README.md) so that the
   "رپورٹ جمع کروائیں" button can save submissions to your
   Google Sheet. Until it is set, submissions are validated,
   compiled, and safely stored in the browser (localStorage)
   with a downloadable JSON backup.
   ========================================================= */
const CONFIG = {
  SCRIPT_URL: "", // e.g. "https://script.google.com/macros/s/AKfycb.../exec"
  STORAGE_KEY: "taap_district_report_draft_v1",
  MOBILE_PATTERN: /^03[0-9]{9}$/,
  EMAIL_PATTERN: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
};

/* =========================================================
   Urdu digit helper
   ========================================================= */
const URDU_DIGITS = ["۰","۱","۲","۳","۴","۵","۶","۷","۸","۹"];
function toUrduDigits(num){
  return String(num).replace(/[0-9]/g, d => URDU_DIGITS[+d]);
}

/* =========================================================
   State for dynamic tables / lists
   ========================================================= */
const state = {
  hr: [
    { key: "membersGovt",  label: "ارکان (گورنمنٹ)", prev:0, added:0, removed:0, target:0 },
    { key: "membersPvt",   label: "ارکان (پرائیویٹ)", prev:0, added:0, removed:0, target:0 },
    { key: "candidates",   label: "امیدواران",        prev:0, added:0, removed:0, target:0 },
    { key: "assistants",   label: "معاونین",           prev:0, added:0, removed:0, target:0 }
  ],
  hrInst: [
    { key: "universities", label: "جامعات", count:0 },
    { key: "colleges",     label: "کالجز",  count:0 },
    { key: "schools",      label: "سکولز",  count:0 }
  ],
  programs: [
    { name:"اجلاس ضلعی عاملہ (ماہانہ)",   target:0, held:0, avgAttendance:0, locked:true },
    { name:"اجلاس ضلعی انتظامیہ (سہ ماہی)", target:0, held:0, avgAttendance:0, locked:true },
    { name:"ضلعی اجتماع ارکان (ششماہی)",   target:0, held:0, avgAttendance:0, locked:true },
    { name:"تحصیل اجتماع ارکان (ماہانہ)",  target:0, held:0, avgAttendance:0, locked:true },
    { name:"تربیتی نشست",                target:0, held:0, avgAttendance:0, locked:true },
    { name:"سٹڈی سرکل",                   target:0, held:0, avgAttendance:0, locked:true },
    { name:"تعلیمی کانفرنس",              target:0, held:0, avgAttendance:0, locked:true }
  ],
  finance: [
    { key:"general", label:"عمومی اعانت",              prevBalance:0, collected:0, spent:0 },
    { key:"special",  label:"خصوصی اعانت",              prevBalance:0, collected:0, spent:0 },
    { key:"dues",     label:"واجبات (صوبائی اعانت)",    prevBalance:0, collected:0, spent:0 }
  ],
  fikr: [
    { name:"اجلاس مجلس فکر",       target:0, held:0, avgAttendance:0 },
    { name:"سیمینار / عوامی اجتماع", target:0, held:0, avgAttendance:0 }
  ],
  women: [
    { key:"members",    label:"ارکان",     govt:0, pvt:0 },
    { key:"candidates", label:"امیدواران", govt:0, pvt:0 },
    { key:"assistants", label:"معاونین",   govt:0, pvt:0 }
  ],
  resUnits: [],   // { name }
  eduUnits: []    // { name }
};

/* =========================================================
   Generic helpers
   ========================================================= */
function num(v){ const n = parseFloat(v); return isNaN(n) ? 0 : n; }
function fmt(n){ return new Intl.NumberFormat("en-US").format(n); }
function $(sel, root=document){ return root.querySelector(sel); }
function $all(sel, root=document){ return Array.from(root.querySelectorAll(sel)); }

/* =========================================================
   Table renderers
   ========================================================= */
function renderHrTable(){
  const body = $("#hrTableBody");
  body.innerHTML = state.hr.map((row, i) => `
    <tr data-row="${i}">
      <td class="col-label">${row.label}</td>
      <td><input type="number" min="0" inputmode="numeric" data-hr="${i}" data-field="prev" value="${row.prev}"></td>
      <td><input type="number" min="0" inputmode="numeric" data-hr="${i}" data-field="added" value="${row.added}"></td>
      <td><input type="number" min="0" inputmode="numeric" data-hr="${i}" data-field="removed" value="${row.removed}"></td>
      <td><input type="number" readonly class="calc-input" data-hr-current="${i}" value="${row.prev + row.added - row.removed}"></td>
      <td><input type="number" min="0" inputmode="numeric" data-hr="${i}" data-field="target" value="${row.target}"></td>
    </tr>
  `).join("");

  body.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.hr === undefined) return;
    const i = +t.dataset.hr, field = t.dataset.field;
    state.hr[i][field] = num(t.value);
    const cur = state.hr[i].prev + state.hr[i].added - state.hr[i].removed;
    $(`[data-hr-current="${i}"]`).value = cur;
    markDirty(); updateProgress();
  });
}

function renderHrInstTable(){
  const body = $("#hrInstTableBody");
  body.innerHTML = state.hrInst.map((row, i) => `
    <tr data-row="${i}">
      <td class="col-label">${row.label}</td>
      <td><input type="number" min="0" inputmode="numeric" data-hrinst="${i}" value="${row.count}"></td>
    </tr>
  `).join("");
  body.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.hrinst === undefined) return;
    state.hrInst[+t.dataset.hrinst].count = num(t.value);
    updateHrInstTotal(); markDirty(); updateProgress();
  });
  updateHrInstTotal();
}
function updateHrInstTotal(){
  const total = state.hrInst.reduce((s, r) => s + r.count, 0);
  $("#hrInstTotal").textContent = fmt(total);
  const memberTotal = state.hr[0].prev + state.hr[0].added - state.hr[0].removed
                     + state.hr[1].prev + state.hr[1].added - state.hr[1].removed;
  const note = $("#hrInstMismatch");
  if (memberTotal && total && memberTotal !== total){
    note.textContent = `نوٹ: ادارہ جات کے لحاظ سے کل (${fmt(total)}) موجودہ ارکان کی تعداد (${fmt(memberTotal)}) سے مختلف ہے — براہِ کرم تصدیق کریں۔`;
  } else {
    note.textContent = "";
  }
}

function renderProgTable(){
  const body = $("#progTableBody");
  body.innerHTML = state.programs.map((row, i) => `
    <tr data-row="${i}">
      <td class="col-label">
        ${row.locked
          ? row.name
          : `<input type="text" data-prog-name="${i}" value="${row.name}" placeholder="سرگرمی کا نام">`}
      </td>
      <td><input type="number" min="0" inputmode="numeric" data-prog="${i}" data-field="target" value="${row.target}"></td>
      <td><input type="number" min="0" inputmode="numeric" data-prog="${i}" data-field="held" value="${row.held}"></td>
      <td><input type="number" min="0" inputmode="numeric" data-prog="${i}" data-field="avgAttendance" value="${row.avgAttendance}"></td>
      <td class="calc-cell" data-prog-pct="${i}">${progPct(row)}٪</td>
      ${row.locked ? "" : `<td><button type="button" class="row-remove" data-prog-remove="${i}" title="حذف کریں">✕</button></td>`}
    </tr>
  `).join("");

  body.onclick = (e) => {
    if (e.target.dataset.progRemove !== undefined){
      state.programs.splice(+e.target.dataset.progRemove, 1);
      renderProgTable(); markDirty(); updateProgress();
    }
  };
  body.oninput = (e) => {
    const t = e.target;
    if (t.dataset.progName !== undefined){
      state.programs[+t.dataset.progName].name = t.value;
    } else if (t.dataset.prog !== undefined){
      const i = +t.dataset.prog, field = t.dataset.field;
      state.programs[i][field] = num(t.value);
      $(`[data-prog-pct="${i}"]`).textContent = progPct(state.programs[i]) + "٪";
    }
    markDirty(); updateProgress();
  };
}
function progPct(row){
  if (!row.target) return 0;
  return Math.round((row.held / row.target) * 100);
}

function renderFinanceTable(){
  const body = $("#financeTableBody");
  body.innerHTML = state.finance.map((row, i) => `
    <tr data-row="${i}">
      <td class="col-label">${row.label}</td>
      <td><input type="number" min="0" inputmode="numeric" data-fin="${i}" data-field="prevBalance" value="${row.prevBalance}"></td>
      <td><input type="number" min="0" inputmode="numeric" data-fin="${i}" data-field="collected" value="${row.collected}"></td>
      <td><input type="number" min="0" inputmode="numeric" data-fin="${i}" data-field="spent" value="${row.spent}"></td>
      <td><input type="number" readonly class="calc-input" data-fin-balance="${i}" value="${finBalance(row)}"></td>
    </tr>
  `).join("");
  body.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.fin === undefined) return;
    const i = +t.dataset.fin, field = t.dataset.field;
    state.finance[i][field] = num(t.value);
    $(`[data-fin-balance="${i}"]`).value = finBalance(state.finance[i]);
    updateFinanceTotals(); markDirty(); updateProgress();
  });
  updateFinanceTotals();
}
function finBalance(row){ return row.prevBalance + row.collected - row.spent; }
function updateFinanceTotals(){
  const totals = state.finance.reduce((a, r) => ({
    prev: a.prev + r.prevBalance,
    in: a.in + r.collected,
    out: a.out + r.spent,
    bal: a.bal + finBalance(r)
  }), { prev:0, in:0, out:0, bal:0 });
  $("#finTotalPrev").textContent = fmt(totals.prev);
  $("#finTotalIn").textContent = fmt(totals.in);
  $("#finTotalOut").textContent = fmt(totals.out);
  $("#finTotalBalance").textContent = fmt(totals.bal);
}

function renderFikrTable(){
  const body = $("#fikrTableBody");
  body.innerHTML = state.fikr.map((row, i) => `
    <tr data-row="${i}">
      <td class="col-label">${row.name}</td>
      <td><input type="number" min="0" inputmode="numeric" data-fikr="${i}" data-field="target" value="${row.target}"></td>
      <td><input type="number" min="0" inputmode="numeric" data-fikr="${i}" data-field="held" value="${row.held}"></td>
      <td><input type="number" min="0" inputmode="numeric" data-fikr="${i}" data-field="avgAttendance" value="${row.avgAttendance}"></td>
    </tr>
  `).join("");
  body.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.fikr === undefined) return;
    state.fikr[+t.dataset.fikr][t.dataset.field] = num(t.value);
    markDirty(); updateProgress();
  });
}

function renderWomenTable(){
  const body = $("#womenTableBody");
  body.innerHTML = state.women.map((row, i) => `
    <tr data-row="${i}">
      <td class="col-label">${row.label}</td>
      <td><input type="number" min="0" inputmode="numeric" data-women="${i}" data-field="govt" value="${row.govt}"></td>
      <td><input type="number" min="0" inputmode="numeric" data-women="${i}" data-field="pvt" value="${row.pvt}"></td>
      <td class="calc-cell" data-women-total="${i}">${row.govt + row.pvt}</td>
    </tr>
  `).join("");
  body.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.women === undefined) return;
    const i = +t.dataset.women;
    state.women[i][t.dataset.field] = num(t.value);
    $(`[data-women-total="${i}"]`).textContent = fmt(state.women[i].govt + state.women[i].pvt);
    markDirty(); updateProgress();
  });
}

/* Dynamic name lists (رہائشی / تعلیمی یونٹس) */
function renderUnitList(listKey){
  const container = $(`#${listKey}List`);
  const list = state[listKey];
  if (list.length === 0){
    container.innerHTML = `<p class="dynamic-list-empty">ابھی کوئی یونٹ شامل نہیں کیا گیا۔</p>`;
  } else {
    container.innerHTML = list.map((item, i) => `
      <div class="dynamic-list-row">
        <input type="text" placeholder="یونٹ کا نام" data-unit-list="${listKey}" data-unit-index="${i}" value="${item.name}">
        <button type="button" class="row-remove" data-unit-remove="${listKey}" data-unit-remove-index="${i}" title="حذف کریں">✕</button>
      </div>
    `).join("");
  }
  const currentField = $(`#${listKey === "resUnits" ? "resUnitsCurrent" : "eduUnitsCurrent"}`);
  currentField.value = list.length;
}
function bindUnitEvents(){
  document.body.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.unitList !== undefined){
      state[t.dataset.unitList][+t.dataset.unitIndex].name = t.value;
      markDirty();
    }
  });
  document.body.addEventListener("click", (e) => {
    if (e.target.dataset.unitRemove !== undefined){
      const key = e.target.dataset.unitRemove;
      state[key].splice(+e.target.dataset.unitRemoveIndex, 1);
      renderUnitList(key); markDirty(); updateProgress();
    }
  });
  $all("[data-add-list]").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.addList;
      state[key].push({ name: "" });
      renderUnitList(key);
      const inputs = $all(`[data-unit-list="${key}"]`);
      if (inputs.length) inputs[inputs.length - 1].focus();
      markDirty(); updateProgress();
    });
  });
}

/* =========================================================
   Accordion sections + sidebar nav
   ========================================================= */
function initAccordion(){
  $all(".section-header").forEach((btn, idx) => {
    btn.addEventListener("click", () => {
      const section = document.getElementById(btn.dataset.target);
      section.classList.toggle("open");
    });
  });
  // Open the first section by default
  document.getElementById("sec-0").classList.add("open");
}

function buildSideNav(){
  const listEl = $("#sideNavList");
  const sections = $all(".report-section");
  listEl.innerHTML = sections.map(sec => {
    const num = $(".section-number", sec).dataset.num;
    const title = sec.dataset.sectionTitle;
    return `<li><a href="#${sec.id}" class="nav-item" data-nav-for="${sec.id}">
      <span class="nav-num">${num}</span><span class="nav-label">${title}</span><span class="nav-dot"></span>
    </a></li>`;
  }).join("");

  listEl.addEventListener("click", (e) => {
    const link = e.target.closest(".nav-item");
    if (!link) return;
    e.preventDefault();
    const target = document.getElementById(link.dataset.navFor);
    target.classList.add("open");
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    if (window.matchMedia("(max-width: 980px)").matches){
      $("#sideNav").classList.add("collapsed");
    }
  });

  // Scrollspy
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      const navItem = $(`.nav-item[data-nav-for="${entry.target.id}"]`);
      if (!navItem) return;
      if (entry.isIntersecting) {
        $all(".nav-item.active").forEach(n => n.classList.remove("active"));
        navItem.classList.add("active");
      }
    });
  }, { rootMargin: "-40% 0px -50% 0px", threshold: 0 });
  sections.forEach(sec => observer.observe(sec));
}

function initMobileNavToggle(){
  const sideNav = $("#sideNav");
  const toggle = $("#navToggle");
  const label = $("#navToggleLabel");
  if (window.matchMedia("(max-width: 980px)").matches){
    sideNav.classList.add("collapsed");
  }
  toggle.addEventListener("click", () => {
    const collapsed = sideNav.classList.toggle("collapsed");
    toggle.setAttribute("aria-expanded", String(!collapsed));
    label.textContent = collapsed ? "حصے دیکھیں" : "حصے چھپائیں";
  });
}

/* =========================================================
   Validation
   ========================================================= */
function fieldValidators(){
  return [
    { el: $("#districtName"), required: true },
    { el: $("#province"), required: true },
    { el: $("#districtEmail"), required: true, pattern: CONFIG.EMAIL_PATTERN, msg: "درست ای میل ایڈریس درج کریں" },
    { el: $("#presidentMobile"), required: false, pattern: CONFIG.MOBILE_PATTERN, msg: "نمبر 03xxxxxxxxx کی صورت میں ہونا چاہیے" },
    { el: $("#secretaryMobile"), required: false, pattern: CONFIG.MOBILE_PATTERN, msg: "نمبر 03xxxxxxxxx کی صورت میں ہونا چاہیے" },
    { el: $("#delegate2Mobile"), required: false, pattern: CONFIG.MOBILE_PATTERN, msg: "نمبر 03xxxxxxxxx کی صورت میں ہونا چاہیے" },
    { el: $("#mediaInchargeMobile"), required: false, pattern: CONFIG.MOBILE_PATTERN, msg: "نمبر 03xxxxxxxxx کی صورت میں ہونا چاہیے" },
    { el: $("#financeInchargeMobile"), required: false, pattern: CONFIG.MOBILE_PATTERN, msg: "نمبر 03xxxxxxxxx کی صورت میں ہونا چاہیے" },
    { el: $("#fikrInchargeMobile"), required: false, pattern: CONFIG.MOBILE_PATTERN, msg: "نمبر 03xxxxxxxxx کی صورت میں ہونا چاہیے" },
    { el: $("#heInchargeMobile"), required: false, pattern: CONFIG.MOBILE_PATTERN, msg: "نمبر 03xxxxxxxxx کی صورت میں ہونا چاہیے" },
    { el: $("#womenInchargeMobile"), required: false, pattern: CONFIG.MOBILE_PATTERN, msg: "نمبر 03xxxxxxxxx کی صورت میں ہونا چاہیے" },
    { el: $("#researchInchargeMobile"), required: false, pattern: CONFIG.MOBILE_PATTERN, msg: "نمبر 03xxxxxxxxx کی صورت میں ہونا چاہیے" },
    { el: $("#welfareInchargeMobile"), required: false, pattern: CONFIG.MOBILE_PATTERN, msg: "نمبر 03xxxxxxxxx کی صورت میں ہونا چاہیے" },
    { el: $("#teachersWelfareInchargeMobile"), required: false, pattern: CONFIG.MOBILE_PATTERN, msg: "نمبر 03xxxxxxxxx کی صورت میں ہونا چاہیے" }
  ];
}

function validateField(v){
  const val = (v.el.value || "").trim();
  let ok = true, msg = "";
  if (v.required && !val){ ok = false; msg = "یہ خانہ لازمی ہے"; }
  else if (val && v.pattern && !v.pattern.test(val)){ ok = false; msg = v.msg || "غلط قدر"; }
  const errorEl = v.el.parentElement.querySelector(".field-error");
  if (ok){
    v.el.classList.remove("invalid");
    if (errorEl) errorEl.textContent = "";
  } else {
    v.el.classList.add("invalid");
    if (errorEl) errorEl.textContent = msg;
  }
  return ok;
}

function validateAll(){
  const validators = fieldValidators();
  let allOk = true;
  let firstInvalidSection = null;
  validators.forEach(v => {
    const ok = validateField(v);
    if (!ok){
      allOk = false;
      const sec = v.el.closest(".report-section");
      if (!firstInvalidSection) firstInvalidSection = sec;
    }
  });
  if (firstInvalidSection){
    firstInvalidSection.classList.add("open");
    firstInvalidSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  return allOk;
}

/* live validation on blur */
function bindLiveValidation(){
  fieldValidators().forEach(v => {
    v.el.addEventListener("blur", () => validateField(v));
  });
}

/* =========================================================
   Section completion status + overall progress
   ========================================================= */
function trackableFieldsIn(section){
  return $all("input, select, textarea", section).filter(el =>
    !el.readOnly && el.type !== "button" && el.type !== "submit" && !el.classList.contains("calc-input")
  );
}
function isFilled(el){
  if (el.type === "radio"){
    return $all(`input[name="${el.name}"]`).some(r => r.checked);
  }
  return (el.value || "").trim() !== "";
}
function updateProgress(){
  const sections = $all(".report-section");
  let totalFields = 0, filledFields = 0;

  sections.forEach(sec => {
    const fields = trackableFieldsIn(sec);
    // de-dupe radios by name
    const seen = new Set();
    const uniqueFields = fields.filter(el => {
      if (el.type === "radio"){
        if (seen.has(el.name)) return false;
        seen.add(el.name); return true;
      }
      return true;
    });
    const filled = uniqueFields.filter(isFilled).length;
    totalFields += uniqueFields.length;
    filledFields += filled;

    const statusEl = $(`[data-status-for="${sec.id}"]`);
    const requiredHere = fieldValidators().filter(v => v.required && sec.contains(v.el));
    const requiredOk = requiredHere.every(v => (v.el.value || "").trim() !== "");
    let label = "نامکمل", complete = false;
    if (requiredHere.length){
      if (requiredOk && requiredHere.every(v => validateFieldSilently(v))) { label = "مکمل"; complete = true; }
      else if (filled > 0) label = "جاری";
    } else {
      if (uniqueFields.length && filled === uniqueFields.length && uniqueFields.length > 0) { label = "مکمل"; complete = true; }
      else if (filled > 0) label = "جاری";
    }
    if (statusEl){
      statusEl.textContent = label;
      statusEl.classList.toggle("complete", complete);
    }
    const navDot = $(`.nav-item[data-nav-for="${sec.id}"]`);
    if (navDot) navDot.classList.toggle("done", complete);
  });

  const pct = totalFields ? Math.round((filledFields / totalFields) * 100) : 0;
  $("#progressFill").style.width = pct + "%";
  $("#progressPercent").textContent = toUrduDigits(pct);
}
function validateFieldSilently(v){
  const val = (v.el.value || "").trim();
  if (v.required && !val) return false;
  if (val && v.pattern && !v.pattern.test(val)) return false;
  return true;
}

/* =========================================================
   Autosave (localStorage)
   ========================================================= */
let saveTimer = null;
function markDirty(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveDraft(false), 800);
}
function collectSimpleFields(){
  const data = {};
  $all("#reportForm input[name], #reportForm select[name], #reportForm textarea[name]").forEach(el => {
    if (el.type === "radio"){
      if (el.checked) data[el.name] = el.value;
      else if (!(el.name in data)) data[el.name] = data[el.name] || "";
    } else {
      data[el.name] = el.value;
    }
  });
  return data;
}
function applySimpleFields(data){
  Object.keys(data || {}).forEach(name => {
    const els = $all(`#reportForm [name="${CSS.escape(name)}"]`);
    els.forEach(el => {
      if (el.type === "radio"){ el.checked = (el.value === data[name]); }
      else { el.value = data[name]; }
    });
  });
}
function saveDraft(showToast=true){
  const payload = { simple: collectSimpleFields(), state, savedAt: new Date().toISOString(), reportId: currentReportId };
  try {
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(payload));
    $("#autosaveNote").textContent = "مسودہ خودکار محفوظ ہوگیا — " + new Date().toLocaleTimeString("ur-PK");
    if (showToast) showToastMsg("مسودہ محفوظ کر دیا گیا۔");
  } catch(err){
    if (showToast) showToastMsg("مسودہ محفوظ کرنے میں مسئلہ پیش آیا۔", true);
  }
}
function loadDraft(){
  const raw = localStorage.getItem(CONFIG.STORAGE_KEY);
  if (!raw) return false;
  try {
    const payload = JSON.parse(raw);
    if (payload.state){
      Object.keys(payload.state).forEach(k => { if (state[k] !== undefined) state[k] = payload.state[k]; });
    }
    renderAll();
    if (payload.simple) applySimpleFields(payload.simple);
    if (payload.reportId) currentReportId = payload.reportId;
    return true;
  } catch(err){ return false; }
}

/* =========================================================
   Report ID
   ========================================================= */
let currentReportId = null;
function ensureReportId(){
  if (!currentReportId){
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,"0")}${String(d.getDate()).padStart(2,"0")}`;
    const rand = Math.floor(1000 + Math.random()*9000);
    currentReportId = `TAAP-${ymd}-${rand}`;
  }
  $("#reportId").textContent = currentReportId;
}

/* =========================================================
   Compile full report object
   ========================================================= */
function compileReport(){
  const simple = collectSimpleFields();
  return {
    reportId: currentReportId,
    submittedAt: new Date().toISOString(),
    basicInfo: {
      districtName: simple.districtName,
      province: simple.province,
      presidentName: simple.presidentName,
      presidentMobile: simple.presidentMobile,
      districtEmail: simple.districtEmail,
      secretaryName: simple.secretaryName,
      secretaryMobile: simple.secretaryMobile,
      delegate2Name: simple.delegate2Name,
      delegate2Mobile: simple.delegate2Mobile
    },
    humanResource: {
      table: state.hr.map(r => ({ ...r, current: r.prev + r.added - r.removed })),
      institutions: state.hrInst,
      institutionsTotal: state.hrInst.reduce((s,r)=>s+r.count,0)
    },
    structureVisits: {
      totalTehsils: num(simple.totalTehsils),
      activeTehsils: num(simple.activeTehsils),
      presidentVisits: num(simple.presidentVisits),
      secretaryVisits: num(simple.secretaryVisits),
      residentialUnits: { previous: num(simple.resUnitsPrev), current: state.resUnits.length, names: state.resUnits.map(u=>u.name).filter(Boolean) },
      educationalUnits: { previous: num(simple.eduUnitsPrev), current: state.eduUnits.length, names: state.eduUnits.map(u=>u.name).filter(Boolean) }
    },
    programs: state.programs.map(p => ({ ...p, achievementPercent: progPct(p) })),
    dawahContacts: {
      quranCircles: num(simple.quranCircles),
      quranLocations: num(simple.quranLocations),
      studentTeacherContacts: num(simple.studentTeacherContacts),
      newInstitutionVisits: num(simple.newInstitutionVisits),
      officialMeetings: num(simple.officialMeetings),
      eduCamps: num(simple.eduCamps),
      delegationsCount: num(simple.delegationsCount),
      literatureDistributed: num(simple.literatureDistributed),
      individualMatters: {
        dailyQuranReaders: num(simple.dailyQuranReaders),
        contactRule358: num(simple.contactRule358),
        monthlyDonors1pc: num(simple.monthlyDonors1pc),
        afkarSubscribers: num(simple.afkarSubscribers)
      }
    },
    mediaSocial: {
      inchargeName: simple.mediaInchargeName,
      inchargeMobile: simple.mediaInchargeMobile,
      socialPosts: num(simple.socialPosts),
      whatsappMessages: num(simple.whatsappMessages),
      facebookPosts: num(simple.facebookPosts),
      twitterPosts: num(simple.twitterPosts),
      newsIssued: num(simple.newsIssued),
      newsPublished: num(simple.newsPublished),
      pressConferences: num(simple.pressConferences),
      afkarReceived: num(simple.afkarReceived),
      articlesSent: num(simple.articlesSent),
      pamphlets: num(simple.pamphlets),
      columns: num(simple.columns)
    },
    finance: {
      inchargeName: simple.financeInchargeName,
      inchargeMobile: simple.financeInchargeMobile,
      table: state.finance.map(r => ({ ...r, balance: finBalance(r) })),
      totals: state.finance.reduce((a, r) => ({
        prevBalance: a.prevBalance + r.prevBalance,
        collected: a.collected + r.collected,
        spent: a.spent + r.spent,
        balance: a.balance + finBalance(r)
      }), { prevBalance:0, collected:0, spent:0, balance:0 })
    },
    majlisFikr: {
      inchargeName: simple.fikrInchargeName,
      inchargeMobile: simple.fikrInchargeMobile,
      table: state.fikr
    },
    higherEducation: {
      inchargeName: simple.heInchargeName,
      inchargeMobile: simple.heInchargeMobile,
      participated: simple.heParticipated || "",
      seatDetail: simple.heSeatDetail,
      resultDetail: simple.heResultDetail,
      winnersNames: simple.heWinnersNames
    },
    womenWing: {
      inchargeName: simple.womenInchargeName,
      inchargeMobile: simple.womenInchargeMobile,
      table: state.women.map(r => ({ ...r, total: r.govt + r.pvt }))
    },
    educationResearch: {
      inchargeName: simple.researchInchargeName,
      inchargeMobile: simple.researchInchargeMobile,
      eduSeminars: num(simple.eduSeminars),
      trainingWorkshops: num(simple.trainingWorkshops),
      curriculumReviews: num(simple.curriculumReviews),
      researchPapers: num(simple.researchPapers)
    },
    studentWelfare: {
      inchargeName: simple.welfareInchargeName,
      inchargeMobile: simple.welfareInchargeMobile,
      studentsHelped: num(simple.studentsHelped),
      totalSpentStudents: num(simple.totalSpentStudents),
      itemsDistributed: simple.itemsDistributed
    },
    teachersWelfare: {
      inchargeName: simple.teachersWelfareInchargeName,
      inchargeMobile: simple.teachersWelfareInchargeMobile,
      issuesResolved: num(simple.issuesResolved),
      guidanceCamps: num(simple.guidanceCamps),
      newsIssuedPublished: num(simple.newsIssuedPublished),
      newMembersAdded: num(simple.newMembersAdded),
      collegeSchoolElections: simple.collegeSchoolElections,
      associationsSupport: simple.associationsSupport
    },
    remarks: simple.districtRemarks || ""
  };
}

/* =========================================================
   Preview modal
   ========================================================= */
function renderPreview(){
  const r = compileReport();
  const kv = (k, v) => `<tr><td class="k">${k}</td><td>${v !== undefined && v !== "" ? v : "—"}</td></tr>`;
  let html = "";

  html += `<h4>بنیادی ضلعی معلومات</h4><table>
    ${kv("ضلع", r.basicInfo.districtName)}
    ${kv("صوبہ", r.basicInfo.province)}
    ${kv("صدر ضلع", r.basicInfo.presidentName)}
    ${kv("سیکرٹری ضلع", r.basicInfo.secretaryName)}
    ${kv("ای میل", r.basicInfo.districtEmail)}
  </table>`;

  html += `<h4>افرادی قوت</h4><table>` +
    r.humanResource.table.map(row => kv(row.label, `موجودہ: ${fmt(row.current)} | ہدف: ${fmt(row.target)}`)).join("") +
    kv("ادارہ جات میں کل ارکان", fmt(r.humanResource.institutionsTotal)) + `</table>`;

  html += `<h4>تنظیمی ڈھانچہ و دورہ جات</h4><table>
    ${kv("مجموعی تحصیلیں", fmt(r.structureVisits.totalTehsils))}
    ${kv("فعال تحصیلیں", fmt(r.structureVisits.activeTehsils))}
    ${kv("رہائشی یونٹس (موجودہ)", fmt(r.structureVisits.residentialUnits.current))}
    ${kv("تعلیمی یونٹس (موجودہ)", fmt(r.structureVisits.educationalUnits.current))}
  </table>`;

  html += `<h4>پروگرامات و اجتماعات</h4><table>` +
    r.programs.map(p => kv(p.name, `منعقدہ ${fmt(p.held)} / ہدف ${fmt(p.target)} (${p.achievementPercent}٪)`)).join("") + `</table>`;

  html += `<h4>شعبہ مالیات</h4><table>
    ${kv("کل سابقہ بقایا", "Rs " + fmt(r.finance.totals.prevBalance))}
    ${kv("کل جمع شدہ", "Rs " + fmt(r.finance.totals.collected))}
    ${kv("کل خرچ شدہ", "Rs " + fmt(r.finance.totals.spent))}
    ${kv("موجودہ بدست", "Rs " + fmt(r.finance.totals.balance))}
  </table>`;

  html += `<h4>شعبہ خواتین</h4><table>` +
    r.womenWing.table.map(row => kv(row.label, `گورنمنٹ ${fmt(row.govt)} | پرائیویٹ ${fmt(row.pvt)} | کل ${fmt(row.total)}`)).join("") + `</table>`;

  html += `<h4>تبصرہ</h4><table>${kv("ضلعی نظم کا تبصرہ", r.remarks)}</table>`;

  $("#previewBody").innerHTML = html;
}
function openPreview(){ renderPreview(); $("#previewModal").classList.add("show"); $("#previewModal").setAttribute("aria-hidden","false"); }
function closePreview(){ $("#previewModal").classList.remove("show"); $("#previewModal").setAttribute("aria-hidden","true"); }

/* =========================================================
   Toast
   ========================================================= */
let toastTimer = null;
function showToastMsg(msg, isError=false){
  const t = $("#toast");
  t.textContent = msg;
  t.classList.toggle("error", isError);
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
}

/* =========================================================
   Submit
   ========================================================= */
async function submitReport(e){
  e.preventDefault();
  if (!validateAll()){
    showToastMsg("براہِ کرم لازمی خانے مکمل کریں۔", true);
    return;
  }
  ensureReportId();
  const report = compileReport();
  $("#submitOverlay").classList.add("show");
  $("#submitOverlay").setAttribute("aria-hidden","false");
  $("#btnSubmit").disabled = true;

  try {
    if (CONFIG.SCRIPT_URL){
      const res = await fetch(CONFIG.SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" }, // avoids CORS preflight for Apps Script
        body: JSON.stringify(report)
      });
      if (!res.ok) throw new Error("Server responded with status " + res.status);
    } else {
      // No backend configured yet — keep the submission safe locally.
      console.warn("CONFIG.SCRIPT_URL is not set. Report was validated and compiled but not sent to a server.");
    }
    // Backup copy + clear draft
    localStorage.setItem("taap_last_submitted_report", JSON.stringify(report));
    localStorage.removeItem(CONFIG.STORAGE_KEY);
    downloadJSON(report);
    showToastMsg(CONFIG.SCRIPT_URL ? "رپورٹ کامیابی سے جمع کروا دی گئی۔" : "رپورٹ مکمل ہوگئی۔ سرور سیٹ نہ ہونے کی وجہ سے JSON فائل ڈاؤن لوڈ کر دی گئی ہے۔");
  } catch (err){
    console.error(err);
    showToastMsg("جمع کرواتے وقت مسئلہ پیش آیا۔ رپورٹ محفوظ کر لی گئی ہے، دوبارہ کوشش کریں۔", true);
    saveDraft(false);
  } finally {
    $("#submitOverlay").classList.remove("show");
    $("#submitOverlay").setAttribute("aria-hidden","true");
    $("#btnSubmit").disabled = false;
  }
}
function downloadJSON(obj){
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${obj.reportId || "taap-report"}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* =========================================================
   Init
   ========================================================= */
function renderAll(){
  renderHrTable();
  renderHrInstTable();
  renderProgTable();
  renderFinanceTable();
  renderFikrTable();
  renderWomenTable();
  renderUnitList("resUnits");
  renderUnitList("eduUnits");
}

document.addEventListener("DOMContentLoaded", () => {
  renderAll();
  bindUnitEvents();
  initAccordion();
  buildSideNav();
  initMobileNavToggle();
  bindLiveValidation();
  ensureReportId();

  const hadDraft = loadDraft();
  if (hadDraft) showToastMsg("پہلے کا محفوظ شدہ مسودہ بحال کر دیا گیا۔");
  updateProgress();

  $("#addProgRow").addEventListener("click", () => {
    state.programs.push({ name: "", target: 0, held: 0, avgAttendance: 0, locked: false });
    renderProgTable(); markDirty(); updateProgress();
  });

  $("#reportForm").addEventListener("input", () => { markDirty(); updateProgress(); });
  $("#reportForm").addEventListener("change", () => { markDirty(); updateProgress(); });
  $("#reportForm").addEventListener("submit", submitReport);

  $("#btnSaveDraft").addEventListener("click", () => saveDraft(true));
  $("#btnPreview").addEventListener("click", openPreview);
  $("#closePreview").addEventListener("click", closePreview);
  $("#closePreviewBtn").addEventListener("click", closePreview);
  $("#previewModal").addEventListener("click", (e) => { if (e.target.id === "previewModal") closePreview(); });
  $("#printPreview").addEventListener("click", () => window.print());

  // periodic autosave safety net
  setInterval(() => saveDraft(false), 60000);
  window.addEventListener("beforeunload", () => saveDraft(false));
});
