/* ASTERRE — carte/peinture.js · Peinture procédurale du paysage (style illustré, palette douce « Frieren »).
   Le paysage est peint UNE fois dans un canvas (mer, hauts-fonds, côtes, biomes, relief, forêts, champs,
   rivières, texture de papier), puis posé comme image sous la couche vectorielle (routes, lieux, noms).
   Tout est déterministe : même pays → même image. Activé par reglages.rendu = "illustre" dans le fichier pays. */
import { catmullPath, pointInPoly, wobble } from "./geometrie.js?v=17";
import { rng } from "../utils.js?v=17";

const ECHELLE = 1.1;                 // pixels de l'image par unité de carte
export const MARGE = 400;            // la peinture déborde du cadre (pas de couture visible en se déplaçant)
const cache = new Map();             // id du pays → URL de l'image

/* ── Bruit de valeur 2D (déterministe) ── */
function bruit(seed) {
  const h = (x, y) => { let n = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const lisse = t => t * t * (3 - 2 * t);
  const v = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = lisse(x - xi), yf = lisse(y - yi);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
  return (x, y, oct = 4) => { let s = 0, amp = 1, f = 1, tot = 0; for (let i = 0; i < oct; i++) { s += amp * v(x * f, y * f); tot += amp; amp *= .5; f *= 2; } return s / tot; };
}

const PALETTE = {
  merProfonde: "#2f6b7c", merMoyenne: "#3f8597", hautFond: "#8fd0d0", ecume: "#e9f6f2",
  sable: "#e9dcab", terre: "#c9cf93", coteTrait: "#4c3d27",
  prairie: "#b4cb7c", colline: "#c7bf84", marais: "#8fa27e", foret: "#5f8a52", "foret-neige": "#8ea596",
  "montagne-neige": "#c9c6bd", ville: "#d8c79c", champs: ["#d9cf86", "#c9d27d", "#e3d79a", "#b9c873", "#d5c27a"]
};

function cheminIle(ile) {
  const pts = wobble(ile.forme, ile.seed, ile.type === "ilot" ? 4 : 10, 3);
  return new Path2D(catmullPath(pts, true));
}

/* Biome d'un point : zone qui le contient, avec des bords « froissés » par le bruit pour un tracé organique */
function biomeEn(ile, x, y, N) {
  const dx = (N(x / 60, y / 60) - .5) * 60, dy = (N(x / 60 + 40, y / 60 + 40) - .5) * 60;
  for (const z of (ile.zones || [])) if (pointInPoly([x + dx, y + dy], z.poly)) return z.type;
  return "terre";
}

export function imagePaysage(pays, viewBox) {
  if (cache.has(pays.id)) return cache.get(pays.id);
  const vx = viewBox[0] - MARGE, vy = viewBox[1] - MARGE, vw = viewBox[2] + 2 * MARGE, vh = viewBox[3] + 2 * MARGE, K = ECHELLE;
  const cv = document.createElement("canvas");
  cv.width = Math.round(vw * K); cv.height = Math.round(vh * K);
  const c = cv.getContext("2d");
  c.setTransform(K, 0, 0, K, -vx * K, -vy * K);
  const N = bruit(7), R = rng(1234);
  const iles = pays.iles || [];
  const chemins = iles.map(cheminIle);
  const surTerre = (x, y) => iles.some(i => pointInPoly([x, y], i.forme));

  /* 1. Mer : dégradé + marbrure */
  const gm = c.createLinearGradient(vx, vy, vx, vy + vh);
  gm.addColorStop(0, PALETTE.merMoyenne); gm.addColorStop(1, PALETTE.merProfonde);
  c.fillStyle = gm; c.fillRect(vx, vy, vw, vh);
  for (let i = 0; i < 2200; i++) {
    const x = vx + R() * vw, y = vy + R() * vh, n = N(x / 140, y / 140);
    c.fillStyle = `rgba(${n > .5 ? "120,190,200" : "20,60,75"},${.05 + .05 * R()})`;
    c.beginPath(); c.ellipse(x, y, 30 + 50 * R(), 12 + 20 * R(), R() * .6 - .3, 0, 7); c.fill();
  }

  /* 2. Hauts-fonds : halo clair et flou autour des côtes */
  c.save(); c.filter = `blur(${10 * K}px)`;
  c.strokeStyle = PALETTE.hautFond; c.lineJoin = "round";
  for (const [larg, a] of [[70, .35], [38, .5], [16, .7]]) { c.globalAlpha = a; c.lineWidth = larg; chemins.forEach(p => c.stroke(p)); }
  c.restore();

  /* 3. Écume : lignes de vagues parallèles à la côte */
  c.save(); c.strokeStyle = PALETTE.ecume; c.lineJoin = "round";
  for (const [larg, a] of [[26, .18], [14, .25]]) { c.globalAlpha = a; c.lineWidth = 1.2; c.setLineDash([12, 9]);
    iles.forEach(ile => { const pts = wobble(ile.forme, ile.seed + larg, ile.type === "ilot" ? 4 : 10, 3).map(p => p); const g = centre(ile.forme);
      c.stroke(new Path2D(catmullPath(pts.map(([x, y]) => { const v = [x - g[0], y - g[1]], n = Math.hypot(...v) || 1; return [x + v[0] / n * larg * .7, y + v[1] / n * larg * .7]; }), true))); }); }
  c.restore();

  /* 4. Terre : sable de rivage puis sol de base */
  iles.forEach((ile, i) => {
    c.save(); c.clip(chemins[i]);
    c.fillStyle = PALETTE.sable; c.fill(chemins[i]);
    c.filter = `blur(${4 * K}px)`; c.strokeStyle = PALETTE.terre; c.lineWidth = 0;
    c.fillStyle = PALETTE.terre; c.globalAlpha = 1;
    const g = centre(ile.forme);
    c.translate(g[0], g[1]); c.scale(.94, .96); c.translate(-g[0], -g[1]); c.fill(chemins[i]);
    c.restore();
  });

  /* 5. Biomes : taches floues (aquarelle) cellule par cellule */
  const PAS = 9;
  const cellules = [];
  iles.forEach((ile, i) => {
    if (!(ile.zones || []).length) return;
    const xs = ile.forme.map(p => p[0]), ys = ile.forme.map(p => p[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += PAS)
      for (let y = Math.min(...ys); y < Math.max(...ys); y += PAS) {
        const jx = x + (R() - .5) * PAS, jy = y + (R() - .5) * PAS;
        if (!pointInPoly([jx, jy], ile.forme)) continue;
        cellules.push({ x: jx, y: jy, b: biomeEn(ile, jx, jy, N), ile: i });
      }
  });
  /* Les taches sont peintes sur une toile basse résolution puis agrandies en une fois :
     l'agrandissement donne le flou « aquarelle » sans des milliers de filtres (qui saturent la carte graphique). */
  const terres = new Path2D(); chemins.forEach(p => terres.addPath(p));
  const aquarelle = dessin => {
    const B = .22, low = document.createElement("canvas");
    low.width = Math.round(vw * B); low.height = Math.round(vh * B);
    const lc = low.getContext("2d"); lc.setTransform(B, 0, 0, B, -vx * B, -vy * B); dessin(lc);
    c.save(); c.clip(terres); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    c.setTransform(1, 0, 0, 1, 0, 0); c.filter = `blur(${3 * K}px)`; c.drawImage(low, 0, 0, cv.width, cv.height);
    c.restore();
  };
  aquarelle(lc => {
    for (const ce of cellules) {
      if (ce.b === "terre") continue;
      lc.globalAlpha = .8; lc.fillStyle = PALETTE[ce.b] || PALETTE.terre;
      lc.beginPath(); lc.arc(ce.x, ce.y, PAS * .95, 0, 7); lc.fill();
    }
  });

  /* 5 bis. Modelé : ombres et lumières douces (relief général), pour casser les aplats */
  aquarelle(lc => {
    for (const ce of cellules) {
      const n = N(ce.x / 110, ce.y / 110, 3) - .5;
      lc.fillStyle = n > 0 ? `rgba(255,250,215,${Math.min(.35, n * .9)})` : `rgba(70,80,40,${Math.min(.3, -n * .8)})`;
      lc.beginPath(); lc.arc(ce.x, ce.y, PAS * 1.2, 0, 7); lc.fill();
    }
  });

  /* 6. Champs : mosaïque autour des villes et villages (hors forêts, montagnes, marais) */
  const habitats = (pays.lieux || []).filter(l => ["capitale", "ville", "village"].includes(l.type));
  for (const l of habitats) {
    const ray = l.type === "capitale" ? 85 : l.type === "ville" ? 60 : 42;
    for (let k = 0; k < (l.type === "village" ? 34 : l.type === "capitale" ? 90 : 60); k++) {
      const a = R() * 6.283, r = ray * (.35 + .65 * Math.sqrt(R()));
      const x = l.pos[0] + Math.cos(a) * r, y = l.pos[1] + Math.sin(a) * r;
      const ile = iles.find(i => pointInPoly([x, y], i.forme)); if (!ile) continue;
      const b = biomeEn(ile, x, y, N); if (["foret", "foret-neige", "montagne-neige", "marais"].includes(b)) continue;
      c.save(); c.translate(x, y); c.rotate(a + (R() - .5) * .6);
      c.globalAlpha = .75; c.fillStyle = PALETTE.champs[Math.floor(R() * PALETTE.champs.length)];
      const w = 14 + R() * 14, h = 8 + R() * 9; c.fillRect(-w / 2, -h / 2, w, h);
      c.globalAlpha = .25; c.strokeStyle = "#8a7a40"; c.lineWidth = .4;
      for (let s2 = -h / 2 + 2; s2 < h / 2; s2 += 2.2) { c.beginPath(); c.moveTo(-w / 2, s2); c.lineTo(w / 2, s2); c.stroke(); }
      c.globalAlpha = .35; c.strokeStyle = "#7d8a4e"; c.lineWidth = .6; c.strokeRect(-w / 2, -h / 2, w, h);
      c.restore();
    }
  }

  /* 7. Collines et herbes */
  for (const ce of cellules) {
    if (ce.b === "colline" && R() < .16) colline(c, ce.x, ce.y, 8 + R() * 7);
    else if ((ce.b === "prairie" || ce.b === "terre") && R() < .05) herbe(c, ce.x, ce.y);
    else if (ce.b === "marais" && R() < .25) roseaux(c, ce.x, ce.y);
  }

  /* 8. Forêts : arbres serrés, tri du haut vers le bas pour que ceux de devant recouvrent */
  const arbres = [];
  for (const ce of cellules) {
    // bosquets épars dans les plaines (décor, pas des lieux) : là où le bruit est élevé
    if ((ce.b === "terre" || ce.b === "prairie" || ce.b === "colline") && N(ce.x / 70 + 9, ce.y / 70 + 9, 3) > .66 && R() < .55)
      for (let k = 0; k < 2; k++) arbres.push({ x: ce.x + (R() - .5) * PAS * 1.4, y: ce.y + (R() - .5) * PAS * 1.4, t: "feuillu", s: 3.8 + R() * 2.5 });
    if (ce.b === "foret") for (let k = 0; k < 3; k++) arbres.push({ x: ce.x + (R() - .5) * PAS * 1.4, y: ce.y + (R() - .5) * PAS * 1.4, t: "feuillu", s: 4.5 + R() * 3 });
    if (ce.b === "foret-neige") for (let k = 0; k < 2; k++) arbres.push({ x: ce.x + (R() - .5) * PAS * 1.4, y: ce.y + (R() - .5) * PAS * 1.4, t: "sapin", s: 5 + R() * 3.5 });
  }
  arbres.filter(a => surTerre(a.x, a.y)).sort((a, b) => a.y - b.y).forEach(a => a.t === "sapin" ? sapin(c, a.x, a.y, a.s) : feuillu(c, a.x, a.y, a.s, R));

  /* 9. Montagnes : pics ombrés, éclairés du nord-ouest */
  const pics = cellules.filter(ce => ce.b === "montagne-neige" && R() < .3).map(ce => ({ x: ce.x, y: ce.y, s: 11 + R() * 12 }));
  pics.sort((a, b) => a.y - b.y).forEach(p => montagne(c, p.x, p.y, p.s, R));

  /* 10. Rivières : effilées de la source à l'embouchure */
  for (const ile of iles) for (const f of (ile.fleuves || [])) {
    const pts = wobble(f.points, ile.seed + 5, 5, 4, false);
    for (let i = 1; i < pts.length; i++) {
      const t = i / pts.length;
      c.strokeStyle = "#4f8fa0"; c.lineCap = "round"; c.lineWidth = 1.2 + 4 * t;
      c.beginPath(); c.moveTo(...pts[i - 1]); c.lineTo(...pts[i]); c.stroke();
      c.strokeStyle = "#a9d6dc"; c.lineWidth = .5 + 1.6 * t;
      c.beginPath(); c.moveTo(...pts[i - 1]); c.lineTo(...pts[i]); c.stroke();
    }
  }

  /* 11. Trait de côte encre + ombre portée douce */
  c.save(); c.strokeStyle = PALETTE.coteTrait; c.lineJoin = "round";
  c.globalAlpha = .25; c.lineWidth = 6; c.filter = `blur(${2 * K}px)`; chemins.forEach(p => { c.save(); c.translate(2, 3); c.stroke(p); c.restore(); });
  c.filter = "none"; c.globalAlpha = .9; c.lineWidth = 1.6; chemins.forEach(p => c.stroke(p));
  c.restore();

  /* 12. Papier : grain et vignettage */
  c.setTransform(1, 0, 0, 1, 0, 0);
  const grain = c.createImageData(cv.width, cv.height), Rg = rng(99);
  for (let i = 0; i < grain.data.length; i += 4) { const v = 128 + (Rg() - .5) * 46; grain.data[i] = grain.data[i + 1] = grain.data[i + 2] = v; grain.data[i + 3] = 14; }
  const tmp = document.createElement("canvas"); tmp.width = cv.width; tmp.height = cv.height; tmp.getContext("2d").putImageData(grain, 0, 0);
  c.globalCompositeOperation = "overlay"; c.drawImage(tmp, 0, 0); c.globalCompositeOperation = "source-over";
  const vg = c.createRadialGradient(cv.width / 2, cv.height / 2, cv.height * .45, cv.width / 2, cv.height / 2, cv.height * .95);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(20,30,35,.28)");
  c.fillStyle = vg; c.fillRect(0, 0, cv.width, cv.height);

  const url = cv.toDataURL("image/jpeg", .9);
  cache.set(pays.id, url);
  return url;
}

function centre(poly) { let x = 0, y = 0; for (const p of poly) { x += p[0]; y += p[1]; } return [x / poly.length, y / poly.length]; }

function feuillu(c, x, y, s, R) {
  c.fillStyle = "rgba(40,55,30,.35)"; c.beginPath(); c.ellipse(x + s * .35, y + s * .15, s * .9, s * .45, 0, 0, 7); c.fill();
  c.fillStyle = "#5b3f26"; c.fillRect(x - .5, y - s * .3, 1, s * .5);
  const v = 70 + Math.floor(R() * 30);
  c.fillStyle = `rgb(${v - 20},${v + 50},${v - 25})`; c.beginPath(); c.arc(x, y - s * .7, s * .75, 0, 7); c.fill();
  c.fillStyle = `rgba(190,215,130,.55)`; c.beginPath(); c.arc(x - s * .25, y - s * .95, s * .35, 0, 7); c.fill();
  c.strokeStyle = "rgba(35,50,25,.6)"; c.lineWidth = .5; c.beginPath(); c.arc(x, y - s * .7, s * .75, 0, 7); c.stroke();
}
function sapin(c, x, y, s) {
  c.fillStyle = "rgba(40,50,45,.3)"; c.beginPath(); c.ellipse(x + s * .3, y + s * .1, s * .6, s * .3, 0, 0, 7); c.fill();
  c.fillStyle = "#35553f"; c.beginPath(); c.moveTo(x, y - s * 1.9); c.lineTo(x + s * .6, y); c.lineTo(x - s * .6, y); c.closePath(); c.fill();
  c.fillStyle = "#4f7559"; c.beginPath(); c.moveTo(x, y - s * 1.9); c.lineTo(x - s * .6, y); c.lineTo(x - s * .05, y); c.closePath(); c.fill();
  c.fillStyle = "rgba(245,248,246,.9)"; c.beginPath(); c.moveTo(x, y - s * 1.9); c.lineTo(x + s * .25, y - s * 1.2); c.lineTo(x - s * .25, y - s * 1.2); c.closePath(); c.fill();
}
function montagne(c, x, y, s, R) {
  const h = s * (1.3 + R() * .5), l = s * (1 + R() * .3);
  c.fillStyle = "rgba(60,55,50,.25)"; c.beginPath(); c.ellipse(x + s * .4, y + 2, l * 1.1, s * .3, 0, 0, 7); c.fill();
  c.fillStyle = "#e9e6dc"; c.beginPath(); c.moveTo(x - l, y); c.lineTo(x, y - h); c.lineTo(x + l * .15, y); c.closePath(); c.fill();
  c.fillStyle = "#9a958a"; c.beginPath(); c.moveTo(x, y - h); c.lineTo(x + l, y); c.lineTo(x + l * .1, y); c.closePath(); c.fill();
  c.fillStyle = "#ffffff"; c.beginPath(); c.moveTo(x, y - h); c.lineTo(x - l * .32, y - h * .62); c.lineTo(x - l * .08, y - h * .7); c.lineTo(x + l * .1, y - h * .58); c.lineTo(x + l * .28, y - h * .7); c.closePath(); c.fill();
  c.strokeStyle = "rgba(60,50,40,.7)"; c.lineWidth = .7; c.lineJoin = "round";
  c.beginPath(); c.moveTo(x - l, y); c.lineTo(x, y - h); c.lineTo(x + l, y); c.stroke();
}
function colline(c, x, y, s) {
  c.fillStyle = "rgba(255,248,210,.45)"; c.beginPath(); c.ellipse(x - s * .15, y, s, s * .5, 0, Math.PI, 0); c.fill();
  c.fillStyle = "rgba(120,110,60,.28)"; c.beginPath(); c.ellipse(x + s * .35, y, s * .65, s * .38, 0, Math.PI, 0); c.fill();
  c.strokeStyle = "rgba(95,85,50,.45)"; c.lineWidth = .7; c.beginPath(); c.ellipse(x, y, s, s * .5, 0, Math.PI * 1.08, -.08); c.stroke();
}
function herbe(c, x, y) {
  c.strokeStyle = "rgba(80,105,55,.45)"; c.lineWidth = .7; c.beginPath();
  c.moveTo(x, y); c.lineTo(x - 2, y - 4); c.moveTo(x, y); c.lineTo(x, y - 5); c.moveTo(x, y); c.lineTo(x + 2, y - 4); c.stroke();
}
function roseaux(c, x, y) {
  c.strokeStyle = "rgba(70,95,80,.6)"; c.lineWidth = .7; c.beginPath();
  c.moveTo(x - 3, y); c.lineTo(x + 3, y); for (const d of [-2, 0, 2]) { c.moveTo(x + d, y); c.lineTo(x + d, y - 4 - Math.abs(d)); } c.stroke();
}
