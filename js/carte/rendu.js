/* ASTERRE — carte/rendu.js · Dessin SVG de la carte : mer, îles, régions, voisins, routes, portails, marqueurs, rose des vents, échelle, légende. */
import { catmullPath, pointInPoly, scatterInPoly, wobble } from "./geometrie.js?v=48";
import { appliquerVB } from "./vue.js?v=48";
import { MARGE, imagePaysage } from "./peinture.js?v=48";
import { S } from "../etat.js?v=48";
import { $, el, estPiece, rng } from "../utils.js?v=48";
import { visib } from "../visibilite.js?v=48";
import { clicLieu } from "../voyage/ui.js?v=48";
import { ouvrirSousLieu } from "../panneaux.js?v=48";

/* ─────────────── Rendu de la carte ─────────────── */
export const COULEURS = {
  ileFill: "#cfc190", ileTrait: "#3f331f",
  prairie: "#a3ba74", foret: "#7d955e", "foret-neige": "#dde5df",
  "montagne-neige": "#e7e9e4", marais: "#8f9c6d", colline: "#c4b684", ville: "#c9b78d"
};

export function renderCarte() {
  const svg = $("#carte");
  svg.innerHTML = "";
  appliquerVB();

  // ── defs
  const defs = el("defs", {}, svg);
  const grad = el("radialGradient", { id: "mer-grad", cx: "50%", cy: "38%", r: "85%" }, defs);
  el("stop", { offset: "0%", "stop-color": "#4b7d88" }, grad);
  el("stop", { offset: "70%", "stop-color": "#396a75" }, grad);
  el("stop", { offset: "100%", "stop-color": "#2c545e" }, grad);
  const gradIle = el("linearGradient", { id: "ile-grad", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
  el("stop", { offset: "0%", "stop-color": "#d6c99b" }, gradIle);
  el("stop", { offset: "100%", "stop-color": "#c8b783" }, gradIle);

  const M = S.monde.vueMonde.viewBox;
  // Rendu « illustré » : le paysage est peint dans une image (carte/peinture.js) ; sinon rendu vectoriel classique
  const illustre = !!(S.pays.reglages && S.pays.reglages.rendu === "illustre");
  el("rect", { x: M[0] - 400, y: M[1] - 400, width: M[2] + 800, height: M[3] + 800, fill: illustre ? "#2f6b7c" : "url(#mer-grad)" }, svg);
  if (illustre) el("image", { href: imagePaysage(S.pays, M), x: M[0] - MARGE, y: M[1] - MARGE, width: M[2] + 2 * MARGE, height: M[3] + 2 * MARGE, preserveAspectRatio: "none" }, svg);

  // vaguelettes éparses
  const gV = el("g", { opacity: .28, stroke: "#bcd7db", "stroke-width": 1.6, fill: "none", "stroke-linecap": "round" }, svg);
  const RV = rng(777);
  for (let i = 0; i < (illustre ? 0 : 90); i++) {
    const x = M[0] + RV() * M[2], y = M[1] + RV() * M[3];
    if ((S.pays.iles || []).some(il => pointInPoly([x, y], il.forme))) continue;
    el("path", { d: `M${x},${y} q6,-4 12,0 q6,4 12,0` }, gV);
  }

  const gCotes = el("g", {}, svg);
  const gIles = el("g", {}, svg);
  const gRegions = el("g", { id: "g-regions" }, svg);
  const gRegTextes = el("g", { id: "g-reg-textes" }, svg);
  const gZones = el("g", {}, svg);
  const gFleuves = el("g", {}, svg);
  const gVoies = el("g", {}, svg);
  // En rendu illustré, les lignes maritimes ne s'affichent que sur la mer (masque des terres)
  const gMer = el("g", illustre ? { mask: "url(#masque-mer)" } : {}, gVoies);
  if (illustre) {
    const mk = el("mask", { id: "masque-mer", maskUnits: "userSpaceOnUse", x: M[0] - 400, y: M[1] - 400, width: M[2] + 800, height: M[3] + 800 }, defs);
    el("rect", { x: M[0] - 400, y: M[1] - 400, width: M[2] + 800, height: M[3] + 800, fill: "white" }, mk);
    for (const ile of (S.pays.iles || [])) el("path", { d: catmullPath(wobble(ile.forme, ile.seed, ile.type === "ilot" ? 4 : 10, 3), true), fill: "black" }, mk);
  }
  const gTrajet = el("g", { id: "g-trajet" }, svg);
  const gMarqueurs = el("g", { id: "g-marqueurs" }, svg);
  const gNotables = el("g", { class: "couche-notables" }, svg);
  const gTextes = el("g", {}, svg);

  // ── îles + anneaux côtiers
  for (const ile of (S.pays.iles || [])) {
    if (illustre) {
      if (ile.nom && ile.labelPos)
        el("text", { x: ile.labelPos[0], y: ile.labelPos[1], "text-anchor": "middle", "font-size": ile.id === "limehahu" ? 40 : 30, class: "label-ile label-ile-illustre" }, gTextes).textContent = ile.nom;
      continue;
    }
    const w = wobble(ile.forme, ile.seed, ile.type === "ilot" ? 4 : 10, 3);
    const d = catmullPath(w, true);
    for (const [larg, op] of [[30, .12], [18, .18], [9, .3]])
      el("path", { d, fill: "none", stroke: "#cfe4e6", "stroke-width": larg, opacity: op, "stroke-linejoin": "round" }, gCotes);
    el("path", { d, fill: "url(#ile-grad)", stroke: COULEURS.ileTrait, "stroke-width": 2.4, "stroke-linejoin": "round" }, gIles);
    // hachures d'ombre côté sud-est (style carte ancienne)
    el("path", { d, fill: "none", stroke: "#7a6a45", "stroke-width": 5, opacity: .18, transform: "translate(3,4)" }, gIles);

    for (const z of (ile.zones || [])) dessinerZone(gZones, z, ile.seed);
    for (const f of (ile.fleuves || [])) {
      const fp = wobble(f.points, ile.seed + 5, 5, 4, false);
      el("path", { d: catmullPath(fp, false), fill: "none", stroke: "#4f8794", "stroke-width": 4.5, "stroke-linecap": "round", opacity: .9 }, gFleuves);
      el("path", { d: catmullPath(fp, false), fill: "none", stroke: "#9cc4cb", "stroke-width": 1.6, "stroke-linecap": "round" }, gFleuves);
    }
    if (ile.nom && ile.labelPos)
      el("text", { x: ile.labelPos[0], y: ile.labelPos[1], "text-anchor": "middle", "font-size": ile.id === "limehahu" ? 40 : 30, class: "label-ile" }, gTextes).textContent = ile.nom;
  }

  // ── voisins hors-cadre (le pays n'est pas une île perdue)
  for (const v of (S.pays.voisins || [])) {
    const g = el("g", { class: "voisin" }, gRegions);
    const d = catmullPath(wobble(v.poly, 41, 8, 2), true);
    if (!illustre) { // en rendu illustré, les voisins sont peints (voile pâle + frontière)
      el("path", { d, fill: v.couleur, opacity: .3, stroke: "none" }, g);
      el("path", { d, fill: "none", stroke: "#5c4b34", "stroke-width": 2.4, "stroke-dasharray": "3 9",
        "stroke-linecap": "round", opacity: .6 }, g);
    }
    if (v.label) {
      const la = { x: v.label[0], y: v.label[1], "text-anchor": "middle", "font-size": v.taille || 16, class: "label-voisin" };
      if (v.angle) la.transform = `rotate(${v.angle} ${v.label[0]} ${v.label[1]})`;
      el("text", la, gRegTextes).textContent = v.nom;
      if (v.sous) {
        const sa = { x: v.label[0], y: v.label[1] + (v.taille || 16) * 0.85, "text-anchor": "middle",
          "font-size": Math.max(9, (v.taille || 16) * 0.5), class: "label-voisin-sous" };
        if (v.angle) sa.transform = `rotate(${v.angle} ${v.label[0]} ${v.label[1]})`;
        el("text", sa, gRegTextes).textContent = v.sous;
      }
    }
  }

  // ── régions (zones colorées lisibles)
  const REGS = S.pays.regions_carte || (S.pays.estMonde ? S.pays.regions : null);
  if (REGS) {
    for (const rg of REGS) {
      const cliq = rg.pays && S.paysData && S.paysData[rg.pays] && rg.pays !== S.paysActifId;
      const attrs = { class: "region" + (cliq ? " region-cliq" : ""), "data-region": rg.id };
      if (cliq) attrs["data-allerpays"] = rg.pays;
      const g = el("g", attrs, gRegions);
      const polys = rg.polys || (rg.poly ? [rg.poly] : []);
      for (const poly of (illustre ? [] : polys)) { // en rendu illustré, seuls les noms de régions restent
        const w = wobble(poly, (rg.id.length * 7) + 3, 7, 2);
        const d = catmullPath(w, true);
        el("path", { d, fill: rg.couleur, opacity: .5, stroke: "none" }, g);
        el("path", { d, fill: "none", stroke: rg.bord || "#5c4b34", "stroke-width": 3.2, opacity: .55, "stroke-linejoin": "round" }, g);
        el("path", { d, fill: "none", stroke: rg.bord || "#5c4b34", "stroke-width": 1.4, "stroke-dasharray": "10 6", opacity: .9, "stroke-linejoin": "round" }, g);
      }
      if (rg.label) {
        const la = { x: rg.label[0], y: rg.label[1], "text-anchor": "middle", "font-size": rg.taille || 22, class: "label-region" };
        if (rg.angle) la.transform = `rotate(${rg.angle} ${rg.label[0]} ${rg.label[1]})`;
        const t = el("text", la, gRegTextes);
        t.textContent = rg.nom;
        if (rg.note) el("title", {}, t).textContent = rg.note;
        if (rg.race) {
          const sa = { x: rg.label[0], y: rg.label[1] + (rg.taille || 22) * 0.78, "text-anchor": "middle",
            "font-size": Math.max(10, (rg.taille || 22) * 0.46), class: "label-region-sous" };
          if (rg.angle) sa.transform = `rotate(${rg.angle} ${rg.label[0]} ${rg.label[1]})`;
          el("text", sa, gRegTextes).textContent = rg.race;
        }
      }
    }
  }

  // ── routes & voies maritimes
  for (const r of (S.pays.routes || [])) {
    const d = catmullPath(r.points, false);
    let attrs;
    const fin = illustre ? .6 : 1; // routes plus fines sur la carte peinte
    if (r.type === "route") attrs = { stroke: "#5a4326", "stroke-width": 3.2 * fin, "stroke-dasharray": illustre ? "7 4" : "12 7" };
    else if (r.type === "piste") attrs = { stroke: "#6b5638", "stroke-width": 2.4 * fin, "stroke-dasharray": "3 7" };
    else if (r.type === "montagne") attrs = { stroke: "#4c3a22", "stroke-width": 2.4 * fin, "stroke-dasharray": "2 8" };
    else if (r.type === "cotier") attrs = { stroke: "#dceef0", "stroke-width": 2, "stroke-dasharray": "2 9", opacity: .8 };
    else attrs = { stroke: r.danger ? "#a9c4c8" : "#cfe4e6", "stroke-width": 2.2, "stroke-dasharray": "10 12", opacity: r.danger ? .5 : .75 };
    el("path", { d, fill: "none", "stroke-linecap": "round", ...attrs }, (r.type === "maritime" || r.type === "cotier") ? gMer : gVoies);
  }

  // ── vers le continent (uniquement sur la carte du pays d'où part la distance — les Îles Saintes)
  const cont = S.monde.pays.find(p => p.id === "continent");
  if (cont && cont.distanceDepuis && S.lieux[cont.distanceDepuis.lieu]) {
    const g = el("g", { opacity: .85 }, gTextes);
    el("path", { d: "M1880,640 h82 m-14,-11 l14,11 l-14,11", fill: "none", stroke: "#e8dcb8", "stroke-width": 3, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);
    const t1 = el("text", { x: 1918, y: 618, "text-anchor": "middle", "font-size": 20, class: "label-ile", fill: "#e8dcb8" }, g);
    t1.textContent = "Vers le Continent";
    const t2 = el("text", { x: 1918, y: 676, "text-anchor": "middle", "font-size": 14, class: "label-ile", fill: "#cfe0e2" }, g);
    t2.textContent = `${cont.distanceDepuis.km} km — 3 j de navire`;
  }

  // ── portails vers d'autres mondes (ex. Babel) — masqués aux joueurs si mjOnly
  for (const po of (S.pays.portails || [])) {
    if (po.mjOnly && !S.mj) continue;
    const [x, y] = po.pos;
    const g = el("g", { class: "portail" + (po.mjOnly ? " portail-mj" : ""), "data-portail": po.id }, gTextes);
    for (const [r, op] of [[34, .18], [24, .3], [14, .55]])
      el("ellipse", { cx: x, cy: y, rx: r, ry: r * .62, fill: "none", stroke: "#6b2f3a", "stroke-width": 2.2, opacity: op }, g);
    el("ellipse", { cx: x, cy: y, rx: 6, ry: 3.7, fill: "#3a1820", opacity: .8 }, g);
    el("text", { x, y: y + 44, "text-anchor": "middle", "font-size": 20, class: "label-region" }, g).textContent = (po.mjOnly ? "🔒 " : "") + po.nom;
    if (po.sous) el("text", { x, y: y + 60, "text-anchor": "middle", "font-size": 11, class: "label-region-sous" }, g).textContent = po.sous;
    if (po.note) el("title", {}, g).textContent = po.note;
  }

  for (const lb of (S.pays.labels || [])) {
    const t = el("text", { x: lb.pos[0], y: lb.pos[1], "text-anchor": "middle", "font-size": lb.taille || 15, class: "label-ile",
      transform: lb.angle ? `rotate(${lb.angle} ${lb.pos[0]} ${lb.pos[1]})` : "" }, gTextes);
    t.textContent = lb.texte;
  }
  dessinerRose(gTextes, 1000, 218, 62);
  dessinerEchelle(gTextes, 830, 1442);

  // ── marqueurs & noms de lieux
  for (const l of (S.pays.lieux || [])) {
    if (!S.mj && !visib("lieu-" + l.id, true)) continue;
    const g = el("g", { class: "marqueur", "data-id": l.id, tabindex: 0, role: "button", "aria-label": l.nom }, gMarqueurs);
    if (illustre) dessinerVignette(g, l); else dessinerMarqueur(g, l);
    const ty = l.pos[1] + (illustre ? ({ capitale: 30, ville: 24, academie: 26, "ville-detruite": 22 }[l.type] || 17) : (l.type === "capitale" ? 40 : 32));
    // « etiquette » (optionnel, dans les données) décale le nom quand deux lieux sont collés
    const E = l.etiquette;
    el("text", { x: l.pos[0] + (E ? E.dx : 0), y: E ? l.pos[1] + E.dy : ty, "text-anchor": E && E.ancre ? E.ancre : "middle", "font-size": tailleLabel(l.type), style: `--t:${tailleLabel(l.type)}`, class: "label-lieu" }, g).textContent = l.nom;
    g.addEventListener("click", ev => { ev.stopPropagation(); clicLieu(l.id); });
    g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); clicLieu(l.id); } });
  }
  dessinerNotables(gNotables);
}
export function tailleLabel(type) { return { capitale: 22, ville: 18, "ville-detruite": 18, academie: 17, village: 14, "lieu-dit": 13, danger: 15 }[type] || 14; }

export function dessinerZone(g, z, seed) {
  const c = COULEURS[z.type];
  const wp = wobble(z.poly, seed + 91, 12, 2);
  el("path", { d: catmullPath(wp, true), fill: c, opacity: z.type.includes("neige") ? .85 : .55, stroke: "none" }, g);
  const pts = scatterInPoly(z.poly, z.densite || 12, seed + 13);
  const R = rng(seed + 29);
  for (const p of pts) glyphe(g, z.type, p[0], p[1], R);
}
export function glyphe(g, type, x, y, R) {
  const s = 8 + R() * 7;
  if (type === "montagne-neige") {
    el("path", { d: `M${x - s},${y} L${x},${y - s * 1.7} L${x + s},${y} Z`, fill: "#d9d6cb", stroke: "#40331e", "stroke-width": 1.5, "stroke-linejoin": "round" }, g);
    el("path", { d: `M${x},${y - s * 1.7} L${x + s},${y} L${x + s * .25},${y} Z`, fill: "#a99e87", opacity: .5 }, g);
    el("path", { d: `M${x - s * .34},${y - s * 1.12} L${x},${y - s * 1.7} L${x + s * .34},${y - s * 1.12} L${x + s * .15},${y - s * .95} L${x - s * .15},${y - s * .95} Z`, fill: "#fff" }, g);
  } else if (type === "foret" ) {
    el("line", { x1: x, y1: y, x2: x, y2: y - s * .55, stroke: "#4d3a22", "stroke-width": 1.8 }, g);
    el("circle", { cx: x, cy: y - s * .85, r: s * .55, fill: "#5f7d49", stroke: "#33431f", "stroke-width": 1.4 }, g);
    el("circle", { cx: x - s * .3, cy: y - s * .62, r: s * .34, fill: "#6c8a54", stroke: "none" }, g);
  } else if (type === "foret-neige") {
    el("line", { x1: x, y1: y, x2: x, y2: y - s * .5, stroke: "#4d3a22", "stroke-width": 1.6 }, g);
    el("path", { d: `M${x - s * .5},${y - s * .4} L${x},${y - s * 1.6} L${x + s * .5},${y - s * .4} Z`, fill: "#41603c", stroke: "#27391f", "stroke-width": 1.2 }, g);
    el("path", { d: `M${x - s * .26},${y - s * 1.0} L${x},${y - s * 1.6} L${x + s * .26},${y - s * 1.0} Z`, fill: "#eef2ec" }, g);
  } else if (type === "prairie") {
    el("path", { d: `M${x},${y} q-2,-6 -4,-7 M${x},${y} q1,-6 4,-7`, fill: "none", stroke: "#5c7340", "stroke-width": 1.4, "stroke-linecap": "round" }, g);
  } else if (type === "marais") {
    el("path", { d: `M${x - 6},${y} h12 M${x - 3},${y + 4} h9`, stroke: "#54614a", "stroke-width": 1.4, opacity: .8 }, g);
    el("path", { d: `M${x},${y} v-7 M${x - 3},${y} v-5 M${x + 3},${y} v-5`, stroke: "#4a5a3c", "stroke-width": 1.5, "stroke-linecap": "round" }, g);
  } else if (type === "colline") {
    el("path", { d: `M${x - s},${y} q${s},-${s * 1.1} ${s * 2},0`, fill: "none", stroke: "#6d5c39", "stroke-width": 1.7 }, g);
  } else if (type === "ville") {
    const w = 5 + R() * 4;
    el("rect", { x: x - w / 2, y: y - w, width: w, height: w, fill: "#b39b6d", stroke: "#40331e", "stroke-width": 1 }, g);
    el("path", { d: `M${x - w / 2 - 1},${y - w} L${x},${y - w * 1.7} L${x + w / 2 + 1},${y - w} Z`, fill: "#7e4c33", stroke: "#40331e", "stroke-width": 1 }, g);
  }
}

export function dessinerMarqueur(g, l) {
  const [x, y] = l.pos, t = l.type;
  el("ellipse", { cx: x, cy: y + 9, rx: 15, ry: 5, fill: "rgba(40,28,10,.3)" }, g);
  el("circle", { cx: x, cy: y, r: t === "capitale" ? 17 : 14, class: "socle", fill: "#f0e6c6", stroke: "#3f331f", "stroke-width": 2 }, g);
  const enc = "#3f331f", or = "#b8892c";
  if (t === "capitale") {
    el("path", { d: `M${x - 9},${y + 8} v-9 h3 v3 h3 v-3 h2 v-9 l2,-5 l2,5 v9 h2 v3 h3 v-3 h3 v9 Z`, fill: or, stroke: enc, "stroke-width": 1.4, "stroke-linejoin": "round" }, g);
  } else if (t === "ville") {
    el("path", { d: `M${x - 8},${y + 8} v-10 h2 v-3 h3 v3 h2 v-4 h2 v4 h2 v-3 h3 v3 h2 v10 Z`, fill: "#d8c48f", stroke: enc, "stroke-width": 1.4, "stroke-linejoin": "round" }, g);
    el("rect", { x: x - 1.6, y: y + 2, width: 3.2, height: 6, fill: enc }, g);
  } else if (t === "ville-detruite") {
    el("path", { d: `M${x - 8},${y + 8} v-9 h3 v-3 h3 l2,4 l3,-6 l2,3 v11 Z`, fill: "#c9b183", stroke: enc, "stroke-width": 1.4, "stroke-linejoin": "round" }, g);
    el("path", { d: `M${x + 1},${y - 8} l6,-4 M${x + 4},${y - 3} l6,-3`, stroke: "#7e5b3a", "stroke-width": 1.3 }, g);
  } else if (t === "academie") {
    el("path", { d: `M${x - 4},${y + 8} v-14 l4,-4 l4,4 v14 Z`, fill: "#d8c48f", stroke: enc, "stroke-width": 1.4, "stroke-linejoin": "round" }, g);
    el("path", { d: `M${x},${y - 10} v-6 l7,2 l-7,3`, fill: or, stroke: enc, "stroke-width": 1.1 }, g);
  } else if (t === "village" || t === "lieu-dit") {
    el("path", { d: `M${x - 6},${y + 7} v-7 l6,-6 l6,6 v7 Z`, fill: "#d8c48f", stroke: enc, "stroke-width": 1.4, "stroke-linejoin": "round" }, g);
    el("rect", { x: x - 1.5, y: y + 2, width: 3, height: 5, fill: enc }, g);
  } else if (t === "danger") {
    el("circle", { cx: x, cy: y - 2, r: 6.5, fill: "#efe9dc", stroke: enc, "stroke-width": 1.5 }, g);
    el("circle", { cx: x - 2.4, cy: y - 3, r: 1.5, fill: enc }, g);
    el("circle", { cx: x + 2.4, cy: y - 3, r: 1.5, fill: enc }, g);
    el("path", { d: `M${x - 3},${y + 5} h6 M${x - 2},${y + 7.5} h4`, stroke: enc, "stroke-width": 1.5, "stroke-linecap": "round" }, g);
  }
}

export function dessinerRose(g, x, y, r) {
  const gr = el("g", { opacity: .8 }, g);
  el("circle", { cx: x, cy: y, r: r * .62, fill: "none", stroke: "#e8dcb8", "stroke-width": 1.6 }, gr);
  el("circle", { cx: x, cy: y, r: r * .3, fill: "none", stroke: "#e8dcb8", "stroke-width": 1 }, gr);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, L = i % 2 ? r * .45 : r;
    const px = x + Math.sin(a) * L, py = y - Math.cos(a) * L;
    const s = i % 2 ? r * .09 : r * .16;
    const bx1 = x + Math.sin(a + Math.PI / 2) * s, by1 = y - Math.cos(a + Math.PI / 2) * s;
    const bx2 = x + Math.sin(a - Math.PI / 2) * s, by2 = y - Math.cos(a - Math.PI / 2) * s;
    el("path", { d: `M${bx1},${by1} L${px},${py} L${bx2},${by2} Z`, fill: i === 0 ? "#d9b45c" : "#e8dcb8", stroke: "#2c545e", "stroke-width": 1 }, gr);
    el("path", { d: `M${bx1},${by1} L${px},${py} L${x},${y} Z`, fill: "#2c545e", opacity: .35 }, gr);
  }
  el("text", { x, y: y - r - 10, "text-anchor": "middle", "font-size": 20, class: "label-ile", fill: "#e8dcb8" }, gr).textContent = "N";
}
export function dessinerEchelle(g, x, y) {
  const u = 100 / S.kmParUnite; // 100 km en unités carte
  const gr = el("g", { opacity: .9 }, g);
  el("rect", { x, y, width: u, height: 8, fill: "#e8dcb8", stroke: "#2c545e", "stroke-width": 1.4 }, gr);
  el("rect", { x: x + u / 2, y, width: u / 2, height: 8, fill: "#2c545e" }, gr);
  const t = el("text", { x: x + u / 2, y: y - 8, "text-anchor": "middle", "font-size": 15, class: "label-ile", fill: "#e8dcb8" }, gr);
  t.textContent = "≈ 100 km";
}

export function renderLegende() {
  $("#legende").innerHTML = `
    <b>LÉGENDE</b>
    <div class="l"><svg width="34" height="8"><path d="M2,4 h30" stroke="#5a4326" stroke-width="3" stroke-dasharray="9 5"/></svg> Route</div>
    <div class="l"><svg width="34" height="8"><path d="M2,4 h30" stroke="#6b5638" stroke-width="2.4" stroke-dasharray="2.5 6"/></svg> Piste · col de montagne</div>
    <div class="l"><svg width="34" height="8"><path d="M2,4 h30" stroke="#7fa7ad" stroke-width="2" stroke-dasharray="2 7"/></svg> Voie côtière</div>
    <div class="l"><svg width="34" height="8"><path d="M2,4 h30" stroke="#8fb5ba" stroke-width="2.2" stroke-dasharray="8 9"/></svg> Voie maritime</div>`;
}

/* ── Vignettes illustrées (rendu « illustré ») : petites gravures colorées selon le type de lieu.
   Dessinées en vecteur au-dessus du paysage peint ; restent nettes à tous les zooms et cliquables. */
const ENCRE = "#3b2c1a", PIERRE = "#efe6cf", PIERRE_OMBRE = "#c9b98f", TOIT = "#b4543c", TOIT_OMBRE = "#8a3a2a", BOIS = "#8c6a42";
function maison(g, x, y, w, h, toit = TOIT) {
  el("rect", { x: x - w / 2, y: y - h, width: w, height: h, fill: PIERRE, stroke: ENCRE, "stroke-width": .9 }, g);
  el("path", { d: `M${x - w / 2 - 1.2},${y - h} L${x},${y - h - w * .7} L${x + w / 2 + 1.2},${y - h} Z`, fill: toit, stroke: ENCRE, "stroke-width": .9, "stroke-linejoin": "round" }, g);
  el("path", { d: `M${x},${y - h - w * .7} L${x + w / 2 + 1.2},${y - h} L${x + w * .05},${y - h} Z`, fill: TOIT_OMBRE, opacity: .55 }, g);
  el("rect", { x: x - w * .12, y: y - h * .55, width: w * .24, height: h * .55, fill: BOIS }, g);
}
function tour(g, x, y, w, h, drapeau) {
  el("rect", { x: x - w / 2, y: y - h, width: w, height: h, fill: PIERRE, stroke: ENCRE, "stroke-width": 1 }, g);
  el("rect", { x: x + w * .1, y: y - h, width: w * .4, height: h, fill: PIERRE_OMBRE, opacity: .6 }, g);
  for (let i = 0; i < 3; i++) el("rect", { x: x - w / 2 + i * w / 2.5, y: y - h - 2.4, width: w / 4.2, height: 2.4, fill: PIERRE, stroke: ENCRE, "stroke-width": .8 }, g);
  el("path", { d: `M${x - w / 2 - 1},${y - h - 2.4} L${x},${y - h - w * 1.1} L${x + w / 2 + 1},${y - h - 2.4} Z`, fill: "#4d6a8a", stroke: ENCRE, "stroke-width": .9 }, g);
  if (drapeau) {
    el("line", { x1: x, y1: y - h - w * 1.1, x2: x, y2: y - h - w * 1.1 - 7, stroke: ENCRE, "stroke-width": .8 }, g);
    el("path", { d: `M${x},${y - h - w * 1.1 - 7} l6,1.8 l-6,1.8 Z`, fill: "#d9b45c", stroke: ENCRE, "stroke-width": .5 }, g);
  }
}
export function dessinerVignette(g, l) {
  const [x, y] = l.pos, t = l.type;
  el("ellipse", { cx: x + 2, cy: y + 1.5, rx: t === "capitale" ? 22 : t === "ville" ? 17 : 11, ry: t === "capitale" ? 6 : 4.5, fill: "rgba(40,30,15,.28)", class: "socle" }, g);
  if (t === "capitale") {
    el("path", { d: `M${x - 18},${y} v-10 h36 v10 Z`, fill: PIERRE, stroke: ENCRE, "stroke-width": 1 }, g);
    for (let i = -18; i < 18; i += 4.5) el("rect", { x: x + i, y: y - 12, width: 2.6, height: 2.2, fill: PIERRE, stroke: ENCRE, "stroke-width": .6 }, g);
    maison(g, x - 9, y - 10, 7, 5); maison(g, x + 9, y - 10, 7, 5);
    tour(g, x - 15, y, 6, 15); tour(g, x + 15, y, 6, 15);
    tour(g, x, y - 6, 8.5, 18, true);
    el("path", { d: `M${x - 3},${y} v-5 a3,3 0 0 1 6,0 v5 Z`, fill: BOIS, stroke: ENCRE, "stroke-width": .7 }, g);
  } else if (t === "ville") {
    el("path", { d: `M${x - 14},${y} v-6 h28 v6 Z`, fill: PIERRE, stroke: ENCRE, "stroke-width": .9 }, g);
    maison(g, x - 8, y - 6, 6.5, 5); maison(g, x + 7, y - 6, 7, 6); maison(g, x - 1, y - 9, 6, 5, "#c06a45");
    tour(g, x + 13, y, 5, 12);
  } else if ((t === "village" || t === "lieu-dit") && l.hameaux > 1) {
    // plusieurs hameaux (ex. les Trois Sœurs) : petits groupes de maisons disposés en triangle
    for (let h = 0; h < l.hameaux; h++) {
      const an = -Math.PI / 2 + h * 2 * Math.PI / l.hameaux, hx = x + Math.cos(an) * 8, hy = y + Math.sin(an) * 6;
      maison(g, hx - 2.5, hy, 4.5, 3.4); maison(g, hx + 2.5, hy + .8, 4, 3, "#c06a45");
    }
  } else if (t === "village" || t === "lieu-dit") {
    maison(g, x - 5, y, 6, 4.5); maison(g, x + 4, y + 1, 5.5, 4, "#c06a45");
    if (t === "village") maison(g, x, y - 4, 5, 4);
  } else if (t === "academie") {
    el("path", { d: `M${x - 10},${y} v-7 h20 v7 Z`, fill: PIERRE, stroke: ENCRE, "stroke-width": .9 }, g);
    tour(g, x, y - 5, 7, 22, true);
    el("circle", { cx: x, cy: y - 18, r: 1.6, fill: "#8fd0e0", stroke: ENCRE, "stroke-width": .5 }, g);
  } else if (t === "ville-detruite") {
    el("path", { d: `M${x - 13},${y} v-7 l3,-3 l2,4 l3,-6 v12 Z M${x + 1},${y} v-10 l4,3 l2,-5 l3,4 v8 Z`, fill: "#d8cdb4", stroke: ENCRE, "stroke-width": .9, "stroke-linejoin": "round" }, g);
    el("path", { d: `M${x - 6},${y - 14} q-4,-6 1,-10 q5,-4 2,-10`, fill: "none", stroke: "rgba(90,80,70,.55)", "stroke-width": 2.2, "stroke-linecap": "round" }, g);
  } else if (t === "danger") {
    el("circle", { cx: x, cy: y - 7, r: 7, fill: "#f2ede0", stroke: ENCRE, "stroke-width": 1.1 }, g);
    el("circle", { cx: x - 2.6, cy: y - 8, r: 1.6, fill: ENCRE }, g); el("circle", { cx: x + 2.6, cy: y - 8, r: 1.6, fill: ENCRE }, g);
    el("path", { d: `M${x - 3},${y - 2} h6`, stroke: ENCRE, "stroke-width": 1.2 }, g);
  } else {
    el("circle", { cx: x, cy: y - 4, r: 4, fill: PIERRE, stroke: ENCRE, "stroke-width": 1 }, g);
  }
  // zone de clic généreuse et invisible
  el("circle", { cx: x, cy: y - 6, r: t === "capitale" ? 24 : 16, fill: "transparent" }, g);
}

/* ── Lieux notables : visibles seulement en zoomant (classe .zoom-proche sur la carte).
   Disposés en couronne autour de leur ville (position illustrative, pas géographique) ;
   un champ « pos » dans les données, s'il existe, prime sur ce placement automatique. */
/* Où un lieu notable doit-il se trouver ? (règles de bon sens, lues dans son type et son nom) */
function terrainVoulu(sl) {
  const t = `${sl.nom} ${sl.utilite || ""}`.toLowerCase();
  if (sl.type === "port" || /\b(port|phare|jetée|quai|marins?|pêcheurs?)\b/.test(t)) return "cote";
  if (/ligne grise|\b(bosquet|bois|forêt)\b/.test(t)) return "foret";
  return null;
}
function pointsCote(ile) {
  // contour tel qu'il est peint (même ondulation que la peinture), densifié
  const w = wobble(ile.forme, ile.seed, ile.type === "ilot" ? 4 : 10, 3), out = [];
  for (let i = 0; i < w.length; i++) {
    const a = w[i], b = w[(i + 1) % w.length];
    for (let k = 0; k < 4; k++) out.push([a[0] + (b[0] - a[0]) * k / 4, a[1] + (b[1] - a[1]) * k / 4]);
  }
  return out;
}
function placerNotables(l, liste) {
  const ile = (S.pays.iles || []).find(i => pointInPoly(l.pos, i.forme));
  const pos = new Array(liste.length), pris = [];
  const libre = (p, d = 13) => pris.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) >= d);
  // 1. côte : le point du rivage le plus proche de la ville, puis les suivants espacés le long de la côte
  if (ile) {
    const cote = pointsCote(ile).sort((a, b) => Math.hypot(a[0] - l.pos[0], a[1] - l.pos[1]) - Math.hypot(b[0] - l.pos[0], b[1] - l.pos[1]));
    liste.forEach((sl, i) => {
      if (sl.pos || terrainVoulu(sl) !== "cote") return;
      const p = cote.find(q => libre(q) && Math.hypot(q[0] - l.pos[0], q[1] - l.pos[1]) < 140);
      if (p) { pos[i] = p; pris.push(p); }
    });
  }
  // 2. forêt : on avance de la ville vers la forêt la plus proche jusqu'à y entrer
  const forets = ile ? (ile.zones || []).filter(z => z.type.startsWith("foret")) : [];
  liste.forEach((sl, i) => {
    if (sl.pos || pos[i] || terrainVoulu(sl) !== "foret" || !forets.length) return;
    const c = z => { let x = 0, y = 0; z.poly.forEach(p => { x += p[0]; y += p[1]; }); return [x / z.poly.length, y / z.poly.length]; };
    const z = forets.map(z => ({ z, c: c(z) })).sort((a, b) => Math.hypot(a.c[0] - l.pos[0], a.c[1] - l.pos[1]) - Math.hypot(b.c[0] - l.pos[0], b.c[1] - l.pos[1]))[0];
    const d = Math.hypot(z.c[0] - l.pos[0], z.c[1] - l.pos[1]) || 1, u = [(z.c[0] - l.pos[0]) / d, (z.c[1] - l.pos[1]) / d];
    for (let r = 14; r < Math.min(d, 160); r += 2) {
      const p = [l.pos[0] + u[0] * r, l.pos[1] + u[1] * r];
      if (pointInPoly(p, z.z.poly)) { const q = [p[0] + u[0] * 8, p[1] + u[1] * 8]; if (libre(q)) { pos[i] = q; pris.push(q); } break; }
    }
  });
  // 3. le reste : en couronne autour de la ville, sur la terre, en évitant ceux déjà placés
  const reste = liste.map((sl, i) => i).filter(i => !pos[i] && !liste[i].pos);
  // couronne d'autant plus large qu'il y a de lieux (≈ 16 unités d'arc par pictogramme)
  const r0 = Math.max({ capitale: 30, ville: 24, academie: 22, "ville-detruite": 22 }[l.type] || 18, reste.length * 16 / (2 * Math.PI) + 12);
  reste.forEach((i, rang) => {
    const n = reste.length;
    for (let essai = 0; essai < 14; essai++) {
      // on laisse libre un secteur de 80° sous la ville, où s'écrit son nom
      const a = Math.PI / 2 + .7 + (rang + .5 + essai * .37) * (2 * Math.PI - 1.4) / n;
      const r = r0 + (rang % 2) * 13 + essai * 3;
      const p = [l.pos[0] + Math.cos(a) * r, l.pos[1] + Math.sin(a) * r * .8];
      if ((!ile || pointInPoly(p, ile.forme)) && libre(p, 11)) { pos[i] = p; pris.push(p); return; }
    }
    pos[i] = [l.pos[0], l.pos[1] - r0];
  });
  return liste.map((sl, i) => sl.pos || pos[i]);
}
function dessinerNotables(couche) {
  for (const l of (S.pays.lieux || [])) {
    if (!S.mj && !visib("lieu-" + l.id, true)) continue;
    const liste = (l.lieuxNotables || []).filter(sl => !estPiece(l, sl) && (S.mj || visib("sl-" + sl.id, true))); // les pièces restent dans leur lieu
    if (!liste.length) continue;
    placerNotables(l, liste).forEach((p, i) => {
      const sl = liste[i];
      const g = el("g", { class: "notable" + (visib("sl-" + sl.id, true) ? "" : " notable-mj"), "data-sl": sl.id, tabindex: 0, role: "button", "aria-label": sl.nom }, couche);
      el("line", { x1: l.pos[0], y1: l.pos[1] - 4, x2: p[0], y2: p[1], class: "notable-lien" }, g);
      iconeNotable(g, sl.type, p[0], p[1]);
      el("text", { x: p[0], y: p[1] + 9, "text-anchor": "middle", class: "label-notable" }, g).textContent = sl.nom;
      el("title", {}, g).textContent = sl.nom + (sl.utilite ? " — " + sl.utilite : "");
      g.addEventListener("click", ev => { ev.stopPropagation(); ouvrirSousLieu(sl.id); });
      g.addEventListener("keydown", e => { if (e.key === "Enter") ouvrirSousLieu(sl.id); });
    });
  }
}
/* Pictogrammes : aucune iconographie religieuse (lieux de culte = colonnes et dôme, sans croix) */
function iconeNotable(g, type, x, y) {
  const E = "#3b2c1a", P = "#f4ecd6", T = "#b4543c", B = "#8c6a42", s = 1;
  el("circle", { cx: x, cy: y - 2, r: 6.2, fill: "rgba(250,244,225,.92)", stroke: E, "stroke-width": .6, class: "socle" }, g);
  const ch = (d, f = P) => el("path", { d, fill: f, stroke: E, "stroke-width": .55, "stroke-linejoin": "round" }, g);
  switch (type) {
    case "temple": case "lieu-saint":
      ch(`M${x - 3.5},${y + 1} v-4 h7 v4 Z`); ch(`M${x - 3.5},${y - 3} a3.5,3 0 0 1 7,0 Z`, "#d9c690");
      for (const dx of [-2.2, 0, 2.2]) el("line", { x1: x + dx, y1: y - 3, x2: x + dx, y2: y + 1, stroke: E, "stroke-width": .4 }, g); break;
    case "palais": case "residence": case "pouvoir":
      ch(`M${x - 4},${y + 1} v-4 h8 v4 Z`); ch(`M${x - 4.4},${y - 3} L${x},${y - 6} L${x + 4.4},${y - 3} Z`, T); ch(`M${x - .8},${y + 1} v-2 h1.6 v2 Z`, B); break;
    case "prison":
      ch(`M${x - 3},${y + 1} v-7 h6 v7 Z`, "#d8d0bd"); for (const dx of [-1.5, 0, 1.5]) el("line", { x1: x + dx, y1: y - 5, x2: x + dx, y2: y - 1, stroke: E, "stroke-width": .5 }, g); break;
    case "port":
      el("path", { d: `M${x},${y - 6} v6.5 M${x - 3.5},${y - 1.5} q3.5,4 7,0 M${x - 2},${y - 4.5} h4`, fill: "none", stroke: E, "stroke-width": .9, "stroke-linecap": "round" }, g); break;
    case "caserne": case "forteresse":
      ch(`M${x - 3.5},${y - 5} h7 v3 q0,3.5 -3.5,5 q-3.5,-1.5 -3.5,-5 Z`, "#8fa3c0"); el("line", { x1: x, y1: y - 5, x2: x, y2: y + 2.5, stroke: E, "stroke-width": .5 }, g); break;
    case "auberge": case "taverne":
      ch(`M${x - 3},${y - 5} h4.5 v5.5 q0,1 -1,1 h-2.5 q-1,0 -1,-1 Z`, "#e3b862"); el("path", { d: `M${x + 1.5},${y - 4} q2.5,0 2.5,2 q0,2 -2.5,2`, fill: "none", stroke: E, "stroke-width": .6 }, g);
      el("path", { d: `M${x - 3},${y - 5} q2.2,-1.6 4.5,0`, fill: P, stroke: E, "stroke-width": .5 }, g); break;
    case "commerce": case "banque":
      ch(`M${x - 4},${y - 3} h8 l-1,-2.5 h-6 Z`, T); ch(`M${x - 3.5},${y + 1} v-4 h7 v4 Z`); break;
    case "forge":
      ch(`M${x - 4},${y - 2} h6 q1.5,0 2,-1.2 h-1 v-1 h-7 Z`, "#6c6c70"); ch(`M${x - 1.5},${y - 2} v3 h3 v-3 Z`, "#6c6c70"); break;
    case "bibliotheque":
      ch(`M${x - 4},${y - 4} q2,-1 4,0 v5 q-2,-1 -4,0 Z`); ch(`M${x},${y - 4} q2,-1 4,0 v5 q-2,-1 -4,0 Z`); break;
    case "illegal":
      ch(`M${x - 3},${y + 1} q0,-6 3,-7 q3,1 3,7 Z`, "#4a4238"); el("circle", { cx: x - 1, cy: y - 3, r: .45, fill: "#e8d27a" }, g); el("circle", { cx: x + 1, cy: y - 3, r: .45, fill: "#e8d27a" }, g); break;
    case "mystere":
      el("path", { d: `M${x - 4},${y - 2} q4,-4.5 8,0 q-4,4.5 -8,0 Z`, fill: P, stroke: E, "stroke-width": .6 }, g); el("circle", { cx: x, cy: y - 2, r: 1.3, fill: "#5b3f7a" }, g); break;
    case "monument": // squelette de dragon dressé (cou, côtes, crâne)
      el("path", { d: `M${x - 3.5},${y + 1.5} h7 M${x - 2.5},${y + 1.5} q-1,-3 1,-4.5 q2,-1.5 1.5,-4 q-.5,-1.5 1.5,-2.2`, fill: "none", stroke: E, "stroke-width": .8, "stroke-linecap": "round" }, g);
      for (const k of [0, 1, 2]) el("path", { d: `M${x - 1.6 + k * .2},${y - 2 - k * 1.1} q2,.3 2.6,1.6`, fill: "none", stroke: "#a8452f", "stroke-width": .55 }, g);
      el("path", { d: `M${x + .5},${y - 8.7} l2.6,-.6 l-.4,1.4 Z`, fill: "#efe6cf", stroke: E, "stroke-width": .5 }, g);
      break;
    default:
      ch(`M${x - 1.6},${y + 1} l.6,-6 h2 l.6,6 Z`, "#cfc6b0");
  }
}
