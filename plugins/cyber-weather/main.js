"use strict";
const PALETTES = [
  { id: "palette:cyber", label: "配色：电光青 + 赛博洋红" },
  { id: "palette:matrix", label: "配色：矩阵翠绿" },
  { id: "palette:arasaka", label: "配色：荒坂琥珀金" }
];

let activePalette = "cyber";
let glitchOn = true;
let frameOn = true;
let summary = "赛博天气";

const menu = () => {
  const items = [
    { id: "refreshNow", title: "立即刷新天气" }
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

const draw = () => pf.show({ caption: summary, menu: menu() });
draw();

pf.on("message", (m) => {
  if (!m || m.type !== "cyber-weather:state") return;
  if (typeof m.palette === "string") activePalette = m.palette;
  if (typeof m.glitchFx === "boolean") glitchOn = m.glitchFx;
  if (typeof m.showFrame === "boolean") frameOn = m.showFrame;
  if (typeof m.summary === "string" && m.summary) summary = m.summary;
  draw();
});

pf.on("command", (e) => {
  if (!e || typeof e.id !== "string") return;
  if (e.id === "refreshNow") {
    pf.post({ type: "cyber-weather:refresh" });
  } else if (e.id.indexOf("palette:") === 0) {
    activePalette = e.id.slice(8);
    pf.post({ type: "cyber-weather:set", key: "palette", value: activePalette });
    draw();
  } else if (e.id === "toggleGlitch") {
    glitchOn = !glitchOn;
    pf.post({ type: "cyber-weather:set", key: "glitchFx", value: glitchOn });
    draw();
  } else if (e.id === "toggleFrame") {
    frameOn = !frameOn;
    pf.post({ type: "cyber-weather:set", key: "showFrame", value: frameOn });
    draw();
  }
});
