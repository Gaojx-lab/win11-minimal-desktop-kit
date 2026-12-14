(function () {
  "use strict";
  const pad = (n) => (n < 10 ? "0" + n : "" + n);
  const DAYS_EN = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const DAYS_CN = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

  const els = {
    tag: document.getElementById("tag"),
    tz: document.getElementById("tz"),
    hm: document.getElementById("hm"),
    hh: document.getElementById("hh"),
    mm: document.getElementById("mm"),
    colon: document.getElementById("colon"),
    secBox: document.getElementById("secBox"),
    ss: document.getElementById("ss"),
    laser: document.getElementById("laser"),
    dateMain: document.getElementById("dateMain"),
    dayEn: document.getElementById("dayEn"),
    dayCn: document.getElementById("dayCn")
  };

  let state = {
    palette: "cyber",
    tag: "GAOJX // LAB",
    showSeconds: true,
    glitchFx: true,
    showFrame: true
  };

  let isHidden = false;
  let timer = null;
  let lastTickSec = -1;

  function loadLocal() {
    try {
      const raw = localStorage.getItem("cyber-clock-state");
      if (raw) Object.assign(state, JSON.parse(raw));
    } catch (_) {}
  }

  function saveLocal() {
    try { localStorage.setItem("cyber-clock-state", JSON.stringify(state)); } catch (_) {}
  }

  function applyState() {
    document.body.setAttribute("data-palette", state.palette || "cyber");
    document.body.classList.toggle("no-glitch", !state.glitchFx);
    document.body.classList.toggle("no-frame", !state.showFrame);
    els.secBox.classList.toggle("hidden", !state.showSeconds);
    els.tag.textContent = String(state.tag || "GAOJX // LAB").trim();
    if (window.pf && typeof window.pf.post === "function") {
      try {
        Promise.resolve(window.pf.post({
          type: "cyber-clock:state",
          palette: state.palette,
          glitchFx: state.glitchFx,
          showFrame: state.showFrame
        })).catch(() => {});
      } catch (_) {}
    }
  }

  function renderClock() {
    const now = new Date();
    const s = now.getSeconds();
    if (s === lastTickSec) return;
    lastTickSec = s;

    els.hh.textContent = pad(now.getHours());
    els.mm.textContent = pad(now.getMinutes());
    els.ss.textContent = pad(s);
    els.colon.classList.toggle("dim", s % 2 === 1);
    els.laser.style.width = ((s / 59) * 100).toFixed(1) + "%";

    els.dateMain.textContent = now.getFullYear() + "." + pad(now.getMonth() + 1) + "." + pad(now.getDate());
    els.dayEn.textContent = DAYS_EN[now.getDay()];
    els.dayCn.textContent = DAYS_CN[now.getDay()];

    const offsetH = -now.getTimezoneOffset() / 60;
    els.tz.textContent = "UTC" + (offsetH >= 0 ? "+" : "") + offsetH;

    if (state.glitchFx && !isHidden && !document.hidden && s % 10 === 0) {
      els.hm.classList.remove("glitching");
      void els.hm.offsetWidth;
      els.hm.classList.add("glitching");
    }
  }

  function setPaused(paused) {
    isHidden = paused;
    document.body.classList.toggle("paused", paused);
    if (paused) {
      if (timer) { clearInterval(timer); timer = null; }
    } else {
      lastTickSec = -1;
      renderClock();
      if (!timer) timer = setInterval(renderClock, 250);
    }
  }

  loadLocal();
  if (window.pf) {
    try {
      if (typeof window.pf.settings === "function") {
        Promise.resolve(window.pf.settings()).then((s) => {
          if (s && typeof s === "object") { Object.assign(state, s); applyState(); }
        }).catch(() => {});
      } else if (window.pf.settings && typeof window.pf.settings === "object") {
        Object.assign(state, window.pf.settings);
      }
      if (typeof window.pf.on === "function") {
        window.pf.on("settings", (s) => {
          if (s && typeof s === "object") { Object.assign(state, s); saveLocal(); applyState(); }
        });
        window.pf.on("message", (m) => {
          if (m && m.type === "cyber-clock:set" && m.key in state) {
            state[m.key] = m.value;
            saveLocal();
            applyState();
          }
        });
        window.pf.on("hide", () => setPaused(true));
        window.pf.on("show", () => setPaused(false));
      }
    } catch (_) {}
  }

  applyState();
  renderClock();
  timer = setInterval(renderClock, 250);

  document.addEventListener("visibilitychange", () => setPaused(document.hidden));
})();
