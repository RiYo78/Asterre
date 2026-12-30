/* ASTERRE — carte/peinture.js · Peinture procédurale du paysage (style illustré, palette douce « Frieren »).
   Le paysage est peint UNE fois dans un canvas (mer, hauts-fonds, côtes, biomes, relief, forêts, champs,
   rivières, texture de papier), puis posé comme image sous la couche vectorielle (routes, lieux, noms).
   Tout est déterministe : même pays → même image. Activé par reglages.rendu = "illustre" dans le fichier pays. */
import { catmullPath, pointInPoly, wobble } from "./geometrie.js?v=35";
import { rng } from "../utils.js?v=35";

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
  "montagne-neige": "#c9c6bd", ville: "#d8c79c", desert: "#e3cf96", brume: "#6f7d72", "montagne-voisine": "#c9c6bd", volcan: "#7d6a5c", champs: ["#d9cf86", "#c9d27d", "#e3d79a", "#b9c873", "#d5c27a"]
};

function cheminIle(ile) {
  const pts = wobble(ile.forme, ile.seed, ile.type === "ilot" ? 4 : 10, 3);
  return new Path2D(catmullPath(pts, true));
}

/* Biome d'un point : zone qui le contient, avec des bords « froissés » par le bruit pour un tracé organique */
function biomeEn(ile, x, y, N, P) {
  const dx = (N(x / 60, y / 60) - .5) * 60, dy = (N(x / 60 + 40, y / 60 + 40) - .5) * 60;
  for (const z of (ile.zones || [])) if (pointInPoly([x + dx, y + dy], z.poly)) return z.type;
  // Pays sans zones dessinées : on lit le terrain des régions (biomesRegions) et des pays voisins
  if (P && P.biomesRegions) {
    for (const v of (P.voisins || [])) if (v.biome && pointInPoly([x + dx * 1.4, y + dy * 1.4], v.poly)) return v.biome === "montagne-neige" ? "montagne-voisine" : v.biome;
    let best = null, bd = 1e9;
    for (const l of (P.terrains || P.lieux || [])) { const d2 = (l.pos[0] - x - dx) ** 2 + (l.pos[1] - y - dy) ** 2; if (d2 < bd) { bd = d2; best = l; } }
    // le terrain d'une région s'étend autour de ses lieux, avec un bord irrégulier (bruit), pas sur tout le pays
    const portee = 70 + 75 * N(x / 90 + 5, y / 90 + 5);
    if (best && bd < portee * portee) return best.biome || P.biomesRegions[best.region] || "terre";
  }
  return "terre";
}

export function imagePaysage(pays, viewBox) {
  const cle = pays.id + ":" + (pays.lieux || []).map(l => l.id).join(); // un lieu révélé change la peinture
  if (cache.has(cle)) return cache.get(cle);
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
    if (!(ile.zones || []).length && !pays.biomesRegions) return;
    const xs = ile.forme.map(p => p[0]), ys = ile.forme.map(p => p[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += PAS)
      for (let y = Math.min(...ys); y < Math.max(...ys); y += PAS) {
        const jx = x + (R() - .5) * PAS, jy = y + (R() - .5) * PAS;
        if (!pointInPoly([jx, jy], ile.forme)) continue;
        cellules.push({ x: jx, y: jy, b: biomeEn(ile, jx, jy, N, pays), ile: i });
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
  const a = (l, mot) => (l.paysage || []).includes(mot);
  for (const l of habitats) {
    const agri = a(l, "agricole") ? 2 : 1; // villages agricoles : champs deux fois plus étendus
    const ray = (l.type === "capitale" ? 85 : l.type === "ville" ? 60 : 42) * (agri === 2 ? 1.5 : 1);
    for (let k = 0; k < (l.type === "village" ? 34 : l.type === "capitale" ? 90 : 60) * agri * agri; k++) {
      const a = R() * 6.283, r = ray * (.35 + .65 * Math.sqrt(R()));
      const x = l.pos[0] + Math.cos(a) * r, y = l.pos[1] + Math.sin(a) * r;
      const ile = iles.find(i => pointInPoly([x, y], i.forme)); if (!ile) continue;
      const b = biomeEn(ile, x, y, N, pays); if (["foret", "foret-neige", "montagne-neige", "marais"].includes(b)) continue;
      c.save(); c.translate(x, y); c.rotate(a + (R() - .5) * .6);
      c.globalAlpha = .75; c.fillStyle = PALETTE.champs[Math.floor(R() * PALETTE.champs.length)];
      const w = 14 + R() * 14, h = 8 + R() * 9; c.fillRect(-w / 2, -h / 2, w, h);
      c.globalAlpha = .25; c.strokeStyle = "#8a7a40"; c.lineWidth = .4;
      for (let s2 = -h / 2 + 2; s2 < h / 2; s2 += 2.2) { c.beginPath(); c.moveTo(-w / 2, s2); c.lineTo(w / 2, s2); c.stroke(); }
      c.globalAlpha = .35; c.strokeStyle = "#7d8a4e"; c.lineWidth = .6; c.strokeRect(-w / 2, -h / 2, w, h);
      c.restore();
    }
  }

  /* 6 bis. Ville dense (zones « ville ») : toits serrés, ruelles, rempart */
  for (const ce of cellules) {
    if (ce.b !== "ville") continue;
    const ang = (N(ce.x / 50, ce.y / 50) - .5) * 1.2;
    for (let k = 0; k < 4; k++) {
      const x = ce.x + (R() - .5) * PAS, y = ce.y + (R() - .5) * PAS;
      c.save(); c.translate(x, y); c.rotate(ang);
      const w = 2.6 + R() * 2.4, h = 2 + R() * 1.6;
      c.fillStyle = "rgba(40,30,20,.35)"; c.fillRect(-w / 2 + .6, -h / 2 + .6, w, h);
      c.fillStyle = ["#a2553f", "#8f4a3a", "#77706a", "#b46a4a", "#9a8a78"][Math.floor(R() * 5)]; c.fillRect(-w / 2, -h / 2, w, h);
      c.fillStyle = "rgba(255,240,220,.25)"; c.fillRect(-w / 2, -h / 2, w, h * .35);
      c.restore();
    }
  }
  iles.forEach(ile => (ile.zones || []).filter(z => z.type === "ville").forEach(z => {
    const pts = wobble(z.poly, ile.seed + 3, 4, 3);
    c.save(); c.strokeStyle = "#8d826e"; c.lineWidth = 2.2; c.lineJoin = "round"; c.stroke(new Path2D(catmullPath(pts, true)));
    c.strokeStyle = "#e7dfcb"; c.lineWidth = .8; c.stroke(new Path2D(catmullPath(pts, true)));
    for (const p of z.poly) { c.fillStyle = "#e7dfcb"; c.strokeStyle = "#5a4f3e"; c.lineWidth = .6; c.beginPath(); c.arc(p[0], p[1], 2.6, 0, 7); c.fill(); c.stroke(); }
    c.restore();
  }));

  /* 6 ter. Ville soufflée (type « ville-detruite ») : cendres, décombres, traînées d'explosion */
  for (const l of (pays.lieux || []).filter(l => l.type === "ville-detruite")) {
    const [x, y] = l.pos;
    const g = c.createRadialGradient(x, y, 4, x, y, 46);
    g.addColorStop(0, "rgba(70,60,52,.75)"); g.addColorStop(.6, "rgba(110,98,84,.45)"); g.addColorStop(1, "rgba(110,98,84,0)");
    c.fillStyle = g; c.beginPath(); c.arc(x, y, 46, 0, 7); c.fill();
    c.strokeStyle = "rgba(60,50,42,.35)"; c.lineWidth = .8;
    for (let k = 0; k < 18; k++) { const an = R() * 6.283, r1 = 12 + R() * 8, r2 = 32 + R() * 16; c.beginPath(); c.moveTo(x + Math.cos(an) * r1, y + Math.sin(an) * r1); c.lineTo(x + Math.cos(an) * r2, y + Math.sin(an) * r2); c.stroke(); }
    for (let k = 0; k < 70; k++) { const an = R() * 6.283, r = R() * 26; c.fillStyle = R() < .5 ? "#d9d0bf" : "#7d7266"; c.fillRect(x + Math.cos(an) * r, y + Math.sin(an) * r, 1.4 + R() * 1.8, 1 + R() * 1.2); }
  }

  /* 6 quater. Quais (lieux « port ») : appontements de bois perpendiculaires au rivage, barques */
  for (const l of (pays.lieux || []).filter(l => a(l, "port"))) {
    const ile = iles.find(i => pointInPoly(l.pos, i.forme)); if (!ile) continue;
    const cote = wobble(ile.forme, ile.seed, 10, 3);
    let best = null, bd = 1e9;
    for (let i = 0; i < cote.length; i++) { const p = cote[i], dd = Math.hypot(p[0] - l.pos[0], p[1] - l.pos[1]); if (dd < bd) { bd = dd; best = i; } }
    for (const di of [-2, -1, 0, 1, 2]) {
      const i = (best + di + cote.length) % cote.length, p = cote[i], q = cote[(i + 1) % cote.length];
      const tx = q[0] - p[0], ty = q[1] - p[1], tl = Math.hypot(tx, ty) || 1, nx = ty / tl, ny = -tx / tl;
      const g0 = centre(ile.forme), dehors = ((p[0] - g0[0]) * nx + (p[1] - g0[1]) * ny) > 0 ? 1 : -1;
      const L = 9 + R() * 5;
      c.strokeStyle = "#6b4f30"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[0] + nx * L * dehors, p[1] + ny * L * dehors); c.stroke();
      if (R() < .6) { const bx = p[0] + nx * (L + 3) * dehors + tx / tl * 3, by = p[1] + ny * (L + 3) * dehors + ty / tl * 3;
        c.fillStyle = "#7a5634"; c.beginPath(); c.ellipse(bx, by, 2.4, 1.1, Math.atan2(ty, tx), 0, 7); c.fill();
        c.fillStyle = "#efe6cf"; c.beginPath(); c.moveTo(bx, by - 1); c.lineTo(bx, by - 4.2); c.lineTo(bx + 2, by - 1); c.closePath(); c.fill(); }
    }
  }

  /* 7. Collines et herbes */
  for (const ce of cellules) {
    if (ce.b === "colline" && R() < .16) colline(c, ce.x, ce.y, 8 + R() * 7);
    else if (ce.b === "brume" && R() < .14) colline(c, ce.x, ce.y, 9 + R() * 8);
    else if (ce.b === "desert" && R() < .22) dune(c, ce.x, ce.y, 8 + R() * 10);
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
    if (ce.b === "brume" && R() < .55) arbres.push({ x: ce.x + (R() - .5) * PAS, y: ce.y + (R() - .5) * PAS, t: "sapin", s: 4 + R() * 3, sombre: true });
    if (ce.b === "foret-neige") for (let k = 0; k < 2; k++) arbres.push({ x: ce.x + (R() - .5) * PAS * 1.4, y: ce.y + (R() - .5) * PAS * 1.4, t: "sapin", s: 5 + R() * 3.5 });
  }
  // îlots sans zone : quelques arbres et rochers pour ne pas laisser d'aplat
  iles.filter(i => !(i.zones || []).length).forEach(ile => {
    const xs = ile.forme.map(p => p[0]), ys = ile.forme.map(p => p[1]);
    for (let k = 0; k < 40; k++) {
      const x = Math.min(...xs) + R() * (Math.max(...xs) - Math.min(...xs)), y = Math.min(...ys) + R() * (Math.max(...ys) - Math.min(...ys));
      if (!pointInPoly([x, y], ile.forme)) continue;
      if (R() < .55) arbres.push({ x, y, t: "feuillu", s: 3.2 + R() * 2 });
      else { c.fillStyle = "#a59f92"; c.strokeStyle = "rgba(60,50,40,.6)"; c.lineWidth = .5; c.beginPath(); c.ellipse(x, y, 2.2 + R() * 2, 1.4 + R(), R(), 0, 7); c.fill(); c.stroke(); }
    }
  });
  arbres.filter(a => surTerre(a.x, a.y)).sort((a, b) => a.y - b.y).forEach(a => a.t === "sapin" ? sapin(c, a.x, a.y, a.s, a.sombre) : feuillu(c, a.x, a.y, a.s, R));

  /* 9. Montagnes : pics ombrés, éclairés du nord-ouest */
  // volcans : un seul grand cône au centre des cellules « volcan » de chaque île
  iles.forEach((ile, i) => { const v = cellules.filter(ce => ce.ile === i && ce.b === "volcan"); if (v.length) volcan(c, centre(v.map(ce => [ce.x, ce.y])), 26); });
  const pics = cellules.filter(ce => (ce.b === "montagne-neige" && R() < .3) || (ce.b === "montagne-voisine" && R() < .09)).map(ce => ({ x: ce.x, y: ce.y, s: 11 + R() * 12 }));
  pics.sort((a, b) => a.y - b.y).forEach(p => montagne(c, p.x, p.y, p.s, R));

  /* 9 bis. Fumées des forges (lieux « forges ») */
  for (const l of (pays.lieux || []).filter(l => a(l, "forges"))) {
    for (let k = 0; k < 4; k++) {
      let x = l.pos[0] - 10 + k * 6, y = l.pos[1] - 10;
      for (let e = 0; e < 7; e++) { c.fillStyle = `rgba(90,85,80,${.22 - e * .025})`; c.beginPath(); c.arc(x, y, 2 + e * 1.1, 0, 7); c.fill(); x += 2.2 + e * .5; y -= 3.4; }
    }
  }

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

  /* 11 bis. Climats (ile.climat) : voile gris et brumes sur les îles pluvieuses, lumière chaude sur les îles ensoleillées */
  iles.forEach((ile, i) => {
    if (!ile.climat) return;
    c.save(); c.clip(chemins[i]);
    if (ile.climat === "pluvieux") {
      c.fillStyle = "rgba(120,130,140,.22)"; c.fill(chemins[i]);
      c.strokeStyle = "rgba(235,240,245,.35)"; c.lineCap = "round";
      const g0 = centre(ile.forme);
      for (let k = 0; k < 14; k++) { const x = g0[0] + (R() - .5) * 160, y = g0[1] + (R() - .5) * 180; c.lineWidth = 2 + R() * 3; c.beginPath(); c.moveTo(x - 20, y); c.quadraticCurveTo(x, y - 4, x + 22, y + 1); c.stroke(); }
    } else if (ile.climat === "ensoleille") {
      const g0 = centre(ile.forme), g = c.createRadialGradient(g0[0] - 30, g0[1] - 40, 10, g0[0], g0[1], 260);
      g.addColorStop(0, "rgba(255,230,160,.28)"); g.addColorStop(1, "rgba(255,210,140,.06)");
      c.fillStyle = g; c.fill(chemins[i]);
    }
    c.restore();
  });

  /* 11 ter. Brume des vallées (biome « brume ») */
  if (cellules.some(ce => ce.b === "brume")) aquarelle(lc => {
    for (const ce of cellules) if (ce.b === "brume" && N(ce.x / 45, ce.y / 45) > .6) { lc.fillStyle = "rgba(225,230,232,.12)"; lc.beginPath(); lc.arc(ce.x, ce.y, PAS * 1.4, 0, 7); lc.fill(); }
  });

  /* 11 quater. Pays voisins : voile pâle et frontière en pointillés (ce n'est plus le pays affiché) */
  for (const v of (pays.voisins || [])) {
    if (!v.biome) continue;
    const pv = new Path2D(catmullPath(wobble(v.poly, 41, 8, 2), true));
    c.save(); c.clip(terres); c.fillStyle = "rgba(246,240,224,.42)"; c.fill(pv);
    c.strokeStyle = "rgba(70,55,35,.75)"; c.lineWidth = 1.6; c.setLineDash([7, 5]); c.stroke(pv); c.restore();
  }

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
  cache.set(cle, url);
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
function sapin(c, x, y, s, sombre) {
  c.fillStyle = "rgba(40,50,45,.3)"; c.beginPath(); c.ellipse(x + s * .3, y + s * .1, s * .6, s * .3, 0, 0, 7); c.fill();
  c.fillStyle = sombre ? "#2c3b34" : "#35553f"; c.beginPath(); c.moveTo(x, y - s * 1.9); c.lineTo(x + s * .6, y); c.lineTo(x - s * .6, y); c.closePath(); c.fill();
  c.fillStyle = "#4f7559"; c.beginPath(); c.moveTo(x, y - s * 1.9); c.lineTo(x - s * .6, y); c.lineTo(x - s * .05, y); c.closePath(); c.fill();
  if (!sombre) { c.fillStyle = "rgba(245,248,246,.9)"; c.beginPath(); c.moveTo(x, y - s * 1.9); c.lineTo(x + s * .25, y - s * 1.2); c.lineTo(x - s * .25, y - s * 1.2); c.closePath(); c.fill(); }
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

function dune(c, x, y, s) {
  c.strokeStyle = "rgba(150,115,60,.45)"; c.lineWidth = .8; c.beginPath(); c.moveTo(x - s, y); c.quadraticCurveTo(x, y - s * .55, x + s, y); c.stroke();
  c.fillStyle = "rgba(255,245,210,.35)"; c.beginPath(); c.moveTo(x - s, y); c.quadraticCurveTo(x - s * .2, y - s * .5, x, y - s * .2); c.lineTo(x - s * .2, y); c.fill();
}
function volcan(c, [x, y], s) {
  c.fillStyle = "rgba(40,30,25,.3)"; c.beginPath(); c.ellipse(x + 6, y + 3, s * 1.4, s * .4, 0, 0, 7); c.fill();
  c.fillStyle = "#6e5a4c"; c.beginPath(); c.moveTo(x - s * 1.3, y); c.lineTo(x - s * .3, y - s * 1.2); c.lineTo(x + s * .3, y - s * 1.2); c.lineTo(x + s * 1.3, y); c.closePath(); c.fill();
  c.fillStyle = "#4b3d33"; c.beginPath(); c.moveTo(x, y - s * 1.2); c.lineTo(x + s * .3, y - s * 1.2); c.lineTo(x + s * 1.3, y); c.lineTo(x + s * .2, y); c.closePath(); c.fill();
  c.fillStyle = "#d9542c"; c.beginPath(); c.ellipse(x, y - s * 1.2, s * .3, s * .1, 0, 0, 7); c.fill();
  c.strokeStyle = "rgba(217,84,44,.7)"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x + s * .1, y - s * 1.15); c.quadraticCurveTo(x + s * .35, y - s * .6, x + s * .2, y - s * .1); c.stroke();
  for (let e = 0; e < 6; e++) { c.fillStyle = `rgba(90,85,80,${.25 - e * .035})`; c.beginPath(); c.arc(x + e * 3, y - s * 1.35 - e * 4.5, 3 + e * 1.6, 0, 7); c.fill(); }
}
