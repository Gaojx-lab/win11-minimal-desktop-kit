(function () {
  "use strict";
  const pad = (n) => (n < 10 ? "0" + n : "" + n);

  const els = {
    cityName: document.getElementById("cityName"),
    syncTime: document.getElementById("syncTime"),
    wxIcon: document.getElementById("wxIcon"),
    tempVal: document.getElementById("tempVal"),
    condText: document.getElementById("condText"),
    feelsVal: document.getElementById("feelsVal"),
    rangeVal: document.getElementById("rangeVal"),
    humidVal: document.getElementById("humidVal"),
    aqiVal: document.getElementById("aqiVal"),
    windVal: document.getElementById("windVal"),
    statusVal: document.getElementById("statusVal")
  };

  let state = {
    city: "北京",
    palette: "cyber",
    glitchFx: true,
    showFrame: true
  };

  let lastSummary = "赛博天气";
  let refreshTimer = null;
  let hidden = false;
  let lastFetchMs = 0;

  const WMO = {
    0: ["晴朗", "sun"],
    1: ["大部晴朗", "sun"],
    2: ["局部多云", "partly"],
    3: ["阴天", "cloud"],
    45: ["有雾", "fog"],
    48: ["冻雾", "fog"],
    51: ["微毛雨", "rain"],
    53: ["细雨", "rain"],
    55: ["小雨", "rain"],
    61: ["小雨", "rain"],
    63: ["中雨", "rain"],
    65: ["大雨", "rain"],
    66: ["冻雨", "rain"],
    67: ["强冻雨", "rain"],
    71: ["小雪", "snow"],
    73: ["中雪", "snow"],
    75: ["大雪", "snow"],
    77: ["雪粒", "snow"],
    80: ["阵雨", "rain"],
    81: ["中阵雨", "rain"],
    82: ["暴雨", "storm"],
    85: ["阵雪", "snow"],
    86: ["强阵雪", "snow"],
    95: ["雷暴", "storm"],
    96: ["雷暴冰雹", "storm"],
    99: ["强雷暴", "storm"]
  };

  function iconSvg(kind) {
    const p = "var(--primary)";
    const s = "var(--secondary)";
    if (kind === "sun") {
      return '<svg viewBox="0 0 48 48" fill="none" stroke-width="2.2" stroke-linecap="round">' +
        '<circle cx="24" cy="24" r="9" stroke="' + p + '"/>' +
        '<path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.5 10.5l3.5 3.5M34 34l3.5 3.5M37.5 10.5L34 14M14 34l-3.5 3.5" stroke="' + s + '"/>' +
        '</svg>';
    }
    if (kind === "partly") {
      return '<svg viewBox="0 0 48 48" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="19" cy="18" r="6" stroke="' + s + '"/>' +
        '<path d="M19 7v3M8 18h3M11.2 10.2l2.1 2.1M26.8 10.2l-2.1 2.1" stroke="' + s + '"/>' +
        '<path d="M16 35h18a7 7 0 0 0 1-13.9A9 9 0 0 0 17.6 22 6.5 6.5 0 0 0 16 35Z" stroke="' + p + '"/>' +
        '</svg>';
    }
    if (kind === "rain") {
      return '<svg viewBox="0 0 48 48" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M14 28h20a7 7 0 0 0 1-13.9A9.5 9.5 0 0 0 16.5 15 6.5 6.5 0 0 0 14 28Z" stroke="' + p + '"/>' +
        '<path d="M17 33l-2 6M25 33l-2 6M33 33l-2 6" stroke="' + s + '"/>' +
        '</svg>';
    }
    if (kind === "storm") {
      return '<svg viewBox="0 0 48 48" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M14 27h20a7 7 0 0 0 1-13.9A9.5 9.5 0 0 0 16.5 14 6.5 6.5 0 0 0 14 27Z" stroke="' + p + '"/>' +
        '<path d="M25 27l-5 8h6l-3 8" stroke="' + s + '"/>' +
        '</svg>';
    }
    if (kind === "snow") {
      return '<svg viewBox="0 0 48 48" fill="none" stroke-width="2.2" stroke-linecap="round">' +
        '<path d="M14 27h20a7 7 0 0 0 1-13.9A9.5 9.5 0 0 0 16.5 14 6.5 6.5 0 0 0 14 27Z" stroke="' + p + '"/>' +
        '<circle cx="17" cy="34" r="1.6" fill="' + s + '"/><circle cx="25" cy="37" r="1.6" fill="' + p + '"/><circle cx="32" cy="34" r="1.6" fill="' + s + '"/>' +
        '</svg>';
    }
    if (kind === "fog") {
      return '<svg viewBox="0 0 48 48" fill="none" stroke-width="2.4" stroke-linecap="round">' +
        '<path d="M10 18h28" stroke="' + p + '"/><path d="M7 25h34" stroke="' + s + '"/><path d="M12 32h24" stroke="' + p + '"/>' +
        '</svg>';
    }
    return '<svg viewBox="0 0 48 48" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M14 33h20a7.5 7.5 0 0 0 1-14.9A10 10 0 0 0 16.2 19 7 7 0 0 0 14 33Z" stroke="' + p + '"/>' +
      '</svg>';
  }

  function loadLocal() {
    try {
      const raw = localStorage.getItem("cyber-weather-state");
      if (raw) Object.assign(state, JSON.parse(raw));
    } catch (_) {}
  }

  function saveLocal() {
    try { localStorage.setItem("cyber-weather-state", JSON.stringify(state)); } catch (_) {}
  }

  function postHostState() {
    if (window.pf && typeof window.pf.post === "function") {
      try {
        Promise.resolve(window.pf.post({
          type: "cyber-weather:state",
          palette: state.palette,
          glitchFx: state.glitchFx,
          showFrame: state.showFrame,
          summary: lastSummary
        })).catch(() => {});
      } catch (_) {}
    }
  }

  function applyStyle() {
    document.body.setAttribute("data-palette", state.palette || "cyber");
    document.body.classList.toggle("no-glitch", !state.glitchFx);
    document.body.classList.toggle("no-frame", !state.showFrame);
    els.cityName.textContent = (state.city || "北京").trim();
    postHostState();
  }

  function renderWeather(data) {
    if (!data) return;
    const wmo = WMO[data.code] || ["多云", "cloud"];
    els.cityName.textContent = data.cityLabel || state.city;
    els.wxIcon.innerHTML = iconSvg(wmo[1]);
    els.tempVal.textContent = Math.round(data.temp) + "°";
    els.condText.textContent = wmo[0];
    els.feelsVal.textContent = Math.round(data.feels) + "°";
    els.rangeVal.textContent = Math.round(data.hi) + "° / " + Math.round(data.lo) + "°";
    els.humidVal.textContent = Math.round(data.humid) + "%";
    els.windVal.textContent = "WIND " + Math.round(data.wind) + " km/h";
    els.syncTime.textContent = "SYNC " + (data.sync || "--:--");

    els.aqiVal.className = "cell-v";
    if (typeof data.aqi === "number" && isFinite(data.aqi)) {
      const aqi = Math.round(data.aqi);
      let label = "优", cls = "aqi-good";
      if (aqi > 150) { label = "差"; cls = "aqi-bad"; }
      else if (aqi > 100) { label = "轻污"; cls = "aqi-warn"; }
      else if (aqi > 50) { label = "良"; cls = "aqi-mod"; }
      els.aqiVal.textContent = aqi + " " + label;
      els.aqiVal.classList.add(cls);
    } else {
      els.aqiVal.textContent = "--";
    }

    lastSummary = (data.cityLabel || state.city) + " " + Math.round(data.temp) + "° " + wmo[0];
    postHostState();
  }

  async function resolveGeo(city) {
    const cacheKey = "cyber-weather-geo:" + city;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) return JSON.parse(cached);
    } catch (_) {}

    const url = "https://geocoding-api.open-meteo.com/v1/search?name=" +
      encodeURIComponent(city) + "&count=1&language=zh&format=json";
    const resp = await fetch(url);
    if (!resp.ok) throw new Error("GEO HTTP " + resp.status);
    const json = await resp.json();
    if (!json.results || !json.results.length) throw new Error("未找到城市: " + city);
    const r = json.results[0];
    const geo = { lat: r.latitude, lon: r.longitude, label: r.name || city };
    try { localStorage.setItem(cacheKey, JSON.stringify(geo)); } catch (_) {}
    return geo;
  }

  async function fetchWeather(force) {
    const city = (state.city || "北京").trim();
    if (!force && Date.now() - lastFetchMs < 60000) return;
    els.statusVal.textContent = "SCANNING...";

    try {
      const geo = await resolveGeo(city);
      const wxUrl = "https://api.open-meteo.com/v1/forecast?latitude=" + geo.lat +
        "&longitude=" + geo.lon +
        "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m" +
        "&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1";
      const aqiUrl = "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" + geo.lat +
        "&longitude=" + geo.lon + "&current=us_aqi";

      const [wxResp, aqiResp] = await Promise.all([
        fetch(wxUrl),
        fetch(aqiUrl).catch(() => null)
      ]);
      if (!wxResp.ok) throw new Error("WX HTTP " + wxResp.status);
      const wx = await wxResp.json();
      let aqi = null;
      if (aqiResp && aqiResp.ok) {
        const aq = await aqiResp.json();
        if (aq && aq.current && typeof aq.current.us_aqi === "number") aqi = aq.current.us_aqi;
      }

      const now = new Date();
      const data = {
        cityLabel: geo.label,
        temp: wx.current.temperature_2m,
        feels: wx.current.apparent_temperature,
        humid: wx.current.relative_humidity_2m,
        code: wx.current.weather_code,
        wind: wx.current.wind_speed_10m,
        hi: wx.daily.temperature_2m_max[0],
        lo: wx.daily.temperature_2m_min[0],
        aqi: aqi,
        sync: pad(now.getHours()) + ":" + pad(now.getMinutes())
      };

      lastFetchMs = Date.now();
      try { localStorage.setItem("cyber-weather-cache:" + city, JSON.stringify(data)); } catch (_) {}
      renderWeather(data);
      els.statusVal.textContent = "OPEN-METEO // LIVE";
    } catch (err) {
      els.statusVal.textContent = "OFFLINE // CACHED";
    }
  }

  function showCachedThenFetch(force) {
    const city = (state.city || "北京").trim();
    try {
      const cached = localStorage.getItem("cyber-weather-cache:" + city);
      if (cached) renderWeather(JSON.parse(cached));
    } catch (_) {}
    fetchWeather(force);
  }

  function setPaused(p) {
    hidden = p;
    document.body.classList.toggle("paused", p);
    if (p) {
      if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
    } else {
      if (!refreshTimer) refreshTimer = setInterval(() => fetchWeather(false), 15 * 60 * 1000);
      if (Date.now() - lastFetchMs > 15 * 60 * 1000) fetchWeather(false);
    }
  }

  els.syncTime.addEventListener("click", () => fetchWeather(true));

  loadLocal();
  if (window.pf) {
    try {
      if (typeof window.pf.settings === "function") {
        Promise.resolve(window.pf.settings()).then((s) => {
          if (s && typeof s === "object") {
            const cityChanged = s.city && s.city !== state.city;
            Object.assign(state, s);
            applyStyle();
            showCachedThenFetch(cityChanged);
          }
        }).catch(() => {});
      }
      if (typeof window.pf.on === "function") {
        window.pf.on("settings", (s) => {
          if (s && typeof s === "object") {
            const cityChanged = s.city && s.city !== state.city;
            Object.assign(state, s);
            saveLocal();
            applyStyle();
            if (cityChanged) showCachedThenFetch(true);
          }
        });
        window.pf.on("message", (m) => {
          if (!m) return;
          if (m.type === "cyber-weather:refresh") {
            fetchWeather(true);
          } else if (m.type === "cyber-weather:set" && m.key in state) {
            state[m.key] = m.value;
            saveLocal();
            applyStyle();
          }
        });
        window.pf.on("hide", () => setPaused(true));
        window.pf.on("show", () => setPaused(false));
      }
    } catch (_) {}
  }

  applyStyle();
  showCachedThenFetch(true);
  refreshTimer = setInterval(() => fetchWeather(false), 15 * 60 * 1000);
  document.addEventListener("visibilitychange", () => setPaused(document.hidden));
})();
