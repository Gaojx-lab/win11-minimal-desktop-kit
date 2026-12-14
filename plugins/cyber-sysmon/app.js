(function () {
  "use strict";
  const GB = 1024 * 1024 * 1024;

  const els = {
    btnTaskmgr: document.getElementById("btnTaskmgr"),
    cpuVal: document.getElementById("cpuVal"),
    cpuFill: document.getElementById("cpuFill"),
    memVal: document.getElementById("memVal"),
    memFill: document.getElementById("memFill"),
    gpuMeter: document.getElementById("gpuMeter"),
    gpuVal: document.getElementById("gpuVal"),
    gpuTemp: document.getElementById("gpuTemp"),
    gpuFill: document.getElementById("gpuFill"),
    drives: document.getElementById("drives"),
    ipBtn: document.getElementById("ipBtn")
  };

  let state = {
    palette: "cyber",
    glitchFx: true,
    showFrame: true
  };
  let currentIp = null;
  let copiedTimer = null;

  function loadLocal() {
    try {
      const raw = localStorage.getItem("cyber-sysmon-state");
      if (raw) Object.assign(state, JSON.parse(raw));
    } catch (_) {}
  }

  function saveLocal() {
    try { localStorage.setItem("cyber-sysmon-state", JSON.stringify(state)); } catch (_) {}
  }

  function applyStyle() {
    document.body.setAttribute("data-palette", state.palette || "cyber");
    document.body.classList.toggle("no-glitch", !state.glitchFx);
    document.body.classList.toggle("no-frame", !state.showFrame);
    if (window.pf && typeof window.pf.post === "function") {
      try {
        Promise.resolve(window.pf.post({
          type: "cyber-sysmon:state",
          palette: state.palette,
          glitchFx: state.glitchFx,
          showFrame: state.showFrame
        })).catch(() => {});
      } catch (_) {}
    }
  }

  function setBar(valEl, fillEl, pct, warmAt, hotAt) {
    if (typeof pct !== "number" || !isFinite(pct)) {
      valEl.textContent = "--%";
      fillEl.style.width = "0%";
      valEl.className = "meter-val";
      fillEl.className = "fill";
      return;
    }
    const v = Math.max(0, Math.min(100, Math.round(pct)));
    valEl.textContent = v + "%";
    fillEl.style.width = v + "%";
    const lvl = v >= hotAt ? "hot" : (v >= warmAt ? "warm" : "");
    valEl.className = "meter-val" + (lvl ? " " + lvl : "");
    fillEl.className = "fill" + (lvl ? " " + lvl : "");
  }

  function renderData(d) {
    if (!d) return;
    setBar(els.cpuVal, els.cpuFill, d.cpu, 60, 85);
    setBar(els.memVal, els.memFill, d.memory, 75, 90);

    if (d.gpu && typeof d.gpu.load === "number") {
      els.gpuMeter.style.display = "";
      setBar(els.gpuVal, els.gpuFill, d.gpu.load, 60, 85);
      els.gpuTemp.textContent = (typeof d.gpu.temperature === "number")
        ? Math.round(d.gpu.temperature) + "°C"
        : "";
    } else {
      els.gpuVal.textContent = "IDLE";
      els.gpuTemp.textContent = "";
      els.gpuFill.style.width = "0%";
    }

    if (Array.isArray(d.drives) && d.drives.length) {
      els.drives.innerHTML = "";
      d.drives.slice(0, 4).forEach((drv) => {
        const size = Number(drv.size) || 0;
        const free = Number(drv.free) || 0;
        const usedPct = size > 0 ? Math.max(0, Math.min(100, Math.round((1 - free / size) * 100))) : 0;
        const freeGb = Math.round(free / GB);

        const card = document.createElement("div");
        card.className = "drive-card";

        const head = document.createElement("div");
        head.className = "drive-head";
        const letSpan = document.createElement("span");
        letSpan.className = "drive-letter";
        letSpan.textContent = (drv.letter || "?") + ":";
        const freeSpan = document.createElement("span");
        freeSpan.className = "drive-free";
        freeSpan.textContent = freeGb + "GB 空";
        head.appendChild(letSpan);
        head.appendChild(freeSpan);

        const trk = document.createElement("div");
        trk.className = "drive-track";
        const fl = document.createElement("div");
        fl.className = "drive-fill" + (usedPct >= 88 ? " low" : "");
        fl.style.width = usedPct + "%";
        trk.appendChild(fl);

        card.appendChild(head);
        card.appendChild(trk);
        els.drives.appendChild(card);
      });
    }

    currentIp = d.ip || null;
    if (!copiedTimer) {
      els.ipBtn.textContent = currentIp ? ("IP " + currentIp) : "IP OFFLINE";
    }
  }

  els.btnTaskmgr.addEventListener("click", () => {
    if (window.pf) {
      if (typeof window.pf.openSystem === "function") {
        Promise.resolve(window.pf.openSystem("taskmgr")).catch(() => {});
      } else if (typeof window.pf.post === "function") {
        Promise.resolve(window.pf.post({ type: "cyber-sysmon:taskmgr" })).catch(() => {});
      }
    }
  });

  els.ipBtn.addEventListener("click", () => {
    if (!currentIp) return;
    if (window.pf) {
      if (window.pf.clipboard && typeof window.pf.clipboard.setText === "function") {
        Promise.resolve(window.pf.clipboard.setText(currentIp)).catch(() => {});
      } else if (typeof window.pf.post === "function") {
        Promise.resolve(window.pf.post({ type: "cyber-sysmon:copy-ip" })).catch(() => {});
      }
    }
    els.ipBtn.textContent = "COPIED // " + currentIp;
    els.ipBtn.classList.add("copied");
    if (copiedTimer) clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => {
      copiedTimer = null;
      els.ipBtn.classList.remove("copied");
      els.ipBtn.textContent = currentIp ? ("IP " + currentIp) : "IP OFFLINE";
    }, 1800);
  });

  loadLocal();
  if (window.pf) {
    try {
      if (typeof window.pf.settings === "function") {
        Promise.resolve(window.pf.settings()).then((s) => {
          if (s && typeof s === "object") { Object.assign(state, s); applyStyle(); }
        }).catch(() => {});
      }
      if (typeof window.pf.on === "function") {
        window.pf.on("settings", (s) => {
          if (s && typeof s === "object") { Object.assign(state, s); saveLocal(); applyStyle(); }
        });
        window.pf.on("message", (m) => {
          if (!m) return;
          if (m.type === "cyber-sysmon:data") {
            renderData(m);
          } else if (m.type === "cyber-sysmon:set" && m.key in state) {
            state[m.key] = m.value;
            saveLocal();
            applyStyle();
          }
        });
        window.pf.on("hide", () => document.body.classList.add("paused"));
        window.pf.on("show", () => {
          document.body.classList.remove("paused");
          if (typeof window.pf.post === "function") {
            Promise.resolve(window.pf.post({ type: "cyber-sysmon:poll" })).catch(() => {});
          }
        });
      }
    } catch (_) {}
  }

  applyStyle();
  if (window.pf && typeof window.pf.post === "function") {
    Promise.resolve(window.pf.post({ type: "cyber-sysmon:poll" })).catch(() => {});
  }
})();
