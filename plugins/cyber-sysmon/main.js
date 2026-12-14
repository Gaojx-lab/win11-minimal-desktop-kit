"use strict";
const PALETTES = [
  { id: "palette:cyber", label: "配色：电光青 + 赛博洋红" },
  { id: "palette:matrix", label: "配色：矩阵翠绿" },
  { id: "palette:arasaka", label: "配色：荒坂琥珀金" }
];

let activePalette = "cyber";
let glitchOn = true;
let frameOn = true;
let captionText = "SYS MONITOR";
let busy = false;
let ip = null;
let ipAsked = 0;

const menu = () => {
  const items = [
    { id: "openTaskmgr", title: "打开任务管理器" }
  ];
  PALETTES.forEach((p) => {
    items.push({
      id: p.id,
      title: p.label,
      checked: p.id === "palette:" + activePalette
    });
  });
  items.push({ id: "toggleGlitch", title: "赛博扫描线动效", checked: glitchOn });
  items.push({ id: "toggleFrame", title: "显示 HUD 四角瞄准框", checked: frameOn });
  return items;
};

const draw = () => pf.show({ caption: captionText, menu: menu() });

async function pollAndPush() {
  if (busy) return;
  busy = true;
  try {
    const now = pf.time.now();
    const askIp = now - ipAsked >= 30000;
    if (askIp) ipAsked = now;
    const [cpu, mem, gpus, drives, nextIp] = await Promise.all([
      pf.sys.cpu().catch(() => null),
      pf.sys.memory().catch(() => null),
      pf.sys.gpu ? pf.sys.gpu().catch(() => []) : [],
      pf.sys.drives().catch(() => []),
      askIp ? pf.sys.ip().catch(() => null) : ip
    ]);
    ip = nextIp;
    const validGpus = Array.isArray(gpus)
      ? gpus.filter((g) => g && typeof g.load === "number")
      : [];
    const gpu0 = validGpus.length ? validGpus[0] : null;
    if (cpu != null && mem != null) {
      captionText = "CPU " + Math.round(cpu) + "% · RAM " + Math.round(mem) + "%";
    }
    pf.post({
      type: "cyber-sysmon:data",
      cpu: cpu,
      memory: mem,
      gpu: gpu0,
      drives: Array.isArray(drives) ? drives : [],
      ip: ip
    });
    draw();
  } finally {
    busy = false;
  }
}

pf.on("start", () => {
  draw();
  pollAndPush();
});
pf.on("show", pollAndPush);
pf.every(2, pollAndPush);

pf.on("message", (m) => {
  if (!m) return;
  if (m.type === "cyber-sysmon:state") {
    if (typeof m.palette === "string") activePalette = m.palette;
    if (typeof m.glitchFx === "boolean") glitchOn = m.glitchFx;
    if (typeof m.showFrame === "boolean") frameOn = m.showFrame;
    draw();
  } else if (m.type === "cyber-sysmon:poll") {
    pollAndPush();
  } else if (m.type === "cyber-sysmon:taskmgr") {
    pf.openSystem("taskmgr").catch(() => {});
  } else if (m.type === "cyber-sysmon:copy-ip" && ip) {
    pf.clipboard.setText(ip).catch(() => {});
  }
});

pf.on("command", (e) => {
  if (!e || typeof e.id !== "string") return;
  if (e.id === "openTaskmgr") {
    pf.openSystem("taskmgr").catch(() => {});
  } else if (e.id.indexOf("palette:") === 0) {
    activePalette = e.id.slice(8);
    pf.post({ type: "cyber-sysmon:set", key: "palette", value: activePalette });
    draw();
  } else if (e.id === "toggleGlitch") {
    glitchOn = !glitchOn;
    pf.post({ type: "cyber-sysmon:set", key: "glitchFx", value: glitchOn });
    draw();
  } else if (e.id === "toggleFrame") {
    frameOn = !frameOn;
    pf.post({ type: "cyber-sysmon:set", key: "showFrame", value: frameOn });
    draw();
  }
});
