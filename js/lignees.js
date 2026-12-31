/* ASTERRE — lignees.js · Onglet Familles : arbres généalogiques dessinés (médaillons, unions, branches). */
import { S } from "./etat.js?v=50";
import { ouvrirPnj, pnj } from "./panneaux.js?v=50";
import { imagesDe } from "./seance.js?v=50";
import { $, el, esc } from "./utils.js?v=50";
import { cocheMJ, visib } from "./visibilite.js?v=50";

/* ─────────────── Qui voit quoi ───────────────
   Une famille est fermée tant que le MJ ne l'a pas ouverte. Dedans, une personne paraît si sa fiche est ouverte,
   et son lien avec ses parents (ou son union) si ce lien n'est pas un secret. Sans fiche : le MJ coche. */
export const cleLien = (f, n) => `lien-${f.id}-${n.id}`;
const parDefaut = n => (!!n.ref || !!n.inconnu) && !n.secret;
const fiche = n => n.ref ? pnj(n.ref) : null;
const connu = n => { const p = fiche(n); return n.ref ? !!p && visib("pnj-" + p.id, !p.mjOnly) : false; };
/* Ce que reçoivent les joueurs. Une personne cachée ne laisse aucune trace : ses descendants connus forment un arbre à part.
   Un lien secret retire toute la branche de la page : y figurer sans explication suffirait à le deviner. */
export function projFamille(f, ouverte) {
  const lie = n => visib(cleLien(f, n), parDefaut(n)), vu = n => n.ref ? connu(n) : lie(n), morceaux = [], n0 = n => !!n.ref; // une racine sans fiche garde ses descendants, même cachée
  const net = n => { const p = fiche(n); return { id: n.id, ref: n.ref, nom: p ? (p.joueurs || {}).nom || p.nom : n.nom, note: n.note, adopte: n.adopte, lointain: n.lointain, inconnu: n.inconnu, suite: n.suite && ouverte(n.suite) ? n.suite : undefined }; };
  const voir = n => {
    const paires = (n.conjoints || []).map((c, i) => ({ c, i })).filter(x => vu(x.c) && lie(x.c));
    const visible = !n.inconnu && vu(n), enfants = [];
    for (const e of n.enfants || []) {
      const r = voir(e); if (!r) continue;
      if (!lie(e) && !e.inconnu) continue;
      if ((visible || n.inconnu) && lie(e)) { const u = paires.findIndex(x => x.i === (e.union || 0)); if (u > 0) r.union = u; if (u < 0) r.union = -1; enfants.push(r); } else morceaux.push(r);
    }
    if (n.inconnu && enfants.length < 2) { morceaux.push(...enfants); return null; }
    if (!visible && !n.inconnu) return null;
    return { ...net(n), conjoints: paires.map(x => net(x.c)), enfants };
  };
  for (const r of f.racines) { const x = lie(r) || !n0(r) ? voir(r) : null; if (x) morceaux.push(x); }
  const racines = morceaux.filter(r => r.enfants.length || r.conjoints.length);
  return racines.length ? { id: f.id, nom: f.nom, icone: f.icone, resume: f.resume, racines } : null;
}

/* ─────────────── Page ─────────────── */
const tous = f => { const l = [], w = n => { l.push(n); [...(n.conjoints || []), ...(n.enfants || [])].forEach(w); }; f.racines.forEach(w); return l.filter(n => !n.inconnu); };
const visage = n => { const p = fiche(n); return p ? (p.joueurs || {}).image || imagesDe(p)[0] : ""; };
const pastille = n => { const v = visage(n); return `<span class="fam-visage">${esc(n.nom.replace(/^(Le|La|Les|Son|Dame) /, "")[0])}${v ? `<img src="${esc(v)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>`; };
export function renderLignees() {
  const c = $("#lignees-contenu"), L = S.lignees, l = S.pays.codex.lignees || [], f = l.find(x => x.id === L.ouvert) || l[0];
  if (!f) { c.innerHTML = `<h2>Familles</h2><div class="filet"></div><p class="fell">Aucune famille n'est encore connue.</p>`; return; }
  L.ouvert = f.id;
  const n = tous(f).length, ch = c.querySelector(".fam-choix"), haut = ch ? [ch.scrollLeft, ch.scrollTop] : [0, 0];
  c.innerHTML = `<h2>Familles</h2><div class="filet"></div><div class="fam-corps">
    <div class="fam-choix" role="tablist">${l.map(x => { const ouvert = visib("fam-" + x.id, false), p = tous(x);
      return `<button role="tab" aria-selected="${x === f}" class="fam-onglet ${x === f ? "actif" : ""}" data-famille="${esc(x.id)}"><span class="fam-visages">${[...p.filter(visage), ...p.filter(y => !visage(y))].slice(0, 3).map(pastille).join("")}</span><span><b>${S.mj && !ouvert ? "🔒 " : ""}${esc(x.nom)}</b><small>${p.length} personnes</small></span></button>`; }).join("")}</div>
    <section class="fam-page"><div class="fam-tete"><div><h3>${f.icone || ""} ${esc(f.nom)}</h3><p>${esc(f.resumeMJ || f.resume)}</p></div>
      <div class="fam-outils"><button class="btn" data-zoom="-1" aria-label="Réduire">−</button><button class="btn" data-zoom="0">Tout voir</button><button class="btn" data-zoom="1" aria-label="Agrandir">+</button></div></div>
      ${S.mj ? `<div class="fam-mj">${cocheMJ("fam-" + f.id, false, "Famille ouverte aux joueurs")}<small>Les joueurs n'y voient que les personnes dont la fiche est ouverte. Les liens secrets restent cachés tant que tu ne les coches pas.</small></div>` : ""}
      <div class="fam-cadre" tabindex="0" aria-label="Arbre : ${esc(f.nom)}, ${n} personnes"><div class="fam-zone"><div class="fam-arbre"></div></div></div>
      <div class="fam-legende"><span><i class="l-sang"></i>Filiation</span><span><i class="l-coeur"></i>Adoption</span><span><i class="l-loin"></i>Lien à préciser</span>${S.mj ? `<span><i class="l-secret"></i>Caché aux joueurs</span>` : ""}</div>
      ${S.mj && f.aPlacer ? `<p class="fam-placer">🔒 Place inconnue dans l'arbre : ${f.aPlacer.map(esc).join(", ")}</p>` : ""}</section></div>`;
  const nc = c.querySelector(".fam-choix"); [nc.scrollLeft, nc.scrollTop] = haut; const act = nc.querySelector(".actif"); if (act.offsetLeft + act.offsetWidth > nc.scrollLeft + nc.offsetLeft + nc.clientWidth || act.offsetLeft < nc.scrollLeft + nc.offsetLeft) nc.scrollLeft = act.offsetLeft - nc.offsetLeft - 8;
  c.querySelectorAll("[data-famille]").forEach(b => b.addEventListener("click", () => { L.ouvert = b.dataset.famille; renderLignees(); }));
  dessiner(c, f);
}
export function ouvrirFamilleArbre(id) { S.lignees.ouvert = id; renderLignees(); }

/* ─────────────── Dessin ─────────────── */
const L_CASE = 148, ECART = 22, V_ECART = 58, R = 46; // case d'une personne, espace entre branches, entre générations, rayon du médaillon
function carte(f, n, role) {
  if (n.inconnu) return `<div class="fam-p inconnu"><div class="fam-med"><span>?</span></div><b>${esc(n.nom)}</b>${S.mj && n.secret ? cocheMJ(cleLien(f, n), false, "lien visible") : ""}</div>`;
  const p = fiche(n), img = visage(n), cache = S.mj && !(n.ref ? connu(n) && visib(cleLien(f, n), parDefaut(n)) : visib(cleLien(f, n), false));
  return `<div class="fam-p ${role} ${cache ? "cache" : ""} ${p ? "cliq" : ""}" ${p ? `data-ref="${esc(n.ref)}" tabindex="0" role="button"` : ""}>
    <div class="fam-med"><span>${esc(n.nom[0])}</span>${img ? `<img src="${esc(img)}" alt="" onerror="this.remove()">` : ""}</div>
    <b>${cache ? `<i title="Caché aux joueurs">🔒</i> ` : ""}${esc(n.nom)}</b>${n.note ? `<small>${esc(n.note)}</small>` : ""}${S.mj && n.noteMJ ? `<small class="n-mj">${esc(n.noteMJ)}</small>` : ""}
    ${n.suite && (S.pays.codex.lignees || []).some(x => x.id === n.suite) ? `<button class="fam-suite" data-suite="${esc(n.suite)}">Sa descendance</button>` : ""}
    ${S.mj ? cocheMJ(cleLien(f, n), parDefaut(n), n.ref ? "lien visible" : "visible") : ""}</div>`;
}
function dessiner(c, f) {
  const z = c.querySelector(".fam-arbre"), cadre = c.querySelector(".fam-cadre"), zone = c.querySelector(".fam-zone"), blocs = [];
  // Une génération par ligne ; chaque bloc tient une personne et ses unions, au-dessus de ses enfants.
  const mesurer = (n, prof) => {
    const b = { n, prof, gens: [n, ...(n.conjoints || [])], enfants: (n.enfants || []).map(e => mesurer(e, prof + 1)) };
    b.propre = b.gens.length * L_CASE;
    b.sous = b.enfants.reduce((s, e) => s + e.large, 0) + Math.max(0, b.enfants.length - 1) * ECART;
    b.large = Math.max(b.propre, b.sous); blocs.push(b); return b;
  };
  const poser = (b, x) => {
    let cx = x + (b.large - b.sous) / 2;
    for (const e of b.enfants) { poser(e, cx); cx += e.large + ECART; }
    const l = b.enfants, milieu = l.length ? (l[0].x + L_CASE / 2 + l[l.length - 1].x + L_CASE / 2) / 2 : x + b.large / 2;
    b.x = Math.min(Math.max(milieu - b.propre / 2, x), x + b.large - b.propre);
  };
  let large = 0; for (const r of f.racines) { const b = mesurer(r, 0); poser(b, large); large += b.large + ECART * 2.5; } large -= ECART * 2.5;
  for (const b of blocs) b.cartes = b.gens.map((g, i) => { z.insertAdjacentHTML("beforeend", carte(f, g, i ? "conjoint" : "")); const e = z.lastElementChild; e.style.left = b.x + i * L_CASE + "px"; e.style.width = L_CASE + "px"; return e; });
  const h = []; for (const b of blocs) h[b.prof] = Math.max(h[b.prof] || 0, ...b.cartes.map(e => e.offsetHeight));
  const y = []; h.reduce((s, v, i) => (y[i] = s, s + v + V_ECART), 0); const haut = y[y.length - 1] + h[h.length - 1];
  const svg = el("svg", { width: large, height: haut, viewBox: `0 0 ${large} ${haut}`, "aria-hidden": "true" }); z.prepend(svg); z.style.width = large + "px"; z.style.height = haut + "px";
  const trait = (d, cls) => el("path", { d, class: cls }, svg);
  for (const b of blocs) {
    const Y = y[b.prof]; b.cartes.forEach(e => { e.style.top = Y + "px"; });
    const centre = i => b.x + (i + .5) * L_CASE, medY = Y + R + 4;
    for (let i = 1; i < b.gens.length; i++) { trait(`M${centre(i - 1) + R} ${medY}H${centre(i) - R}`, "union"); el("circle", { cx: centre(i) - L_CASE / 2, cy: medY, r: 6, class: "noeud" }, svg); }
    b.enfants.forEach(e => {
      const u = Math.min(e.n.union === undefined ? 0 : e.n.union, b.gens.length - 2), seul = u < 0 || b.gens.length < 2;
      const x0 = seul ? centre(0) : centre(u + 1) - L_CASE / 2, y0 = seul ? Y + b.cartes[0].offsetHeight + 4 : medY + 6, bas = Y + h[b.prof], x1 = e.x + L_CASE / 2, y1 = y[e.prof] + 2;
      const cache = S.mj && !e.n.inconnu && !visib(cleLien(f, e.n), parDefaut(e.n));
      trait(`M${x0} ${y0}V${bas}C${x0} ${bas + V_ECART * .62} ${x1} ${bas + V_ECART * .3} ${x1} ${y1}`, `branche ${e.n.adopte ? "coeur" : ""} ${e.n.lointain ? "loin" : ""} ${cache ? "secret" : ""}`);
    });
  }
  /* Échelle : l'arbre remplit le cadre sans devenir illisible ; on glisse pour se déplacer. */
  const entier = () => Math.min(1.15, (cadre.clientWidth - 48) / large);
  let k = Math.max(entier(), .72);
  const echelle = centrer => {
    const m = [(cadre.scrollLeft + cadre.clientWidth / 2) / (zone.offsetWidth || 1), cadre.scrollTop / (zone.offsetHeight || 1)];
    z.style.transform = `scale(${k})`; zone.style.width = large * k + "px"; zone.style.height = haut * k + "px";
    if (centrer) { const r = blocs.find(b => b.n === f.racines[0]); cadre.scrollLeft = (r.x + r.propre / 2) * k - cadre.clientWidth / 2 + 24; } else { cadre.scrollLeft = m[0] * zone.offsetWidth - cadre.clientWidth / 2; cadre.scrollTop = m[1] * zone.offsetHeight; }
  };
  echelle(true);
  c.querySelectorAll("[data-zoom]").forEach(b => b.addEventListener("click", () => { const s = +b.dataset.zoom; k = s ? Math.min(1.6, Math.max(.2, k * (s > 0 ? 1.25 : .8))) : entier(); echelle(); }));
  let d = null, glisse = false;
  cadre.addEventListener("pointerdown", e => { glisse = false; if (e.pointerType === "mouse" && !e.target.closest("label, button")) d = { x: e.clientX, y: e.clientY, l: cadre.scrollLeft, t: cadre.scrollTop }; });
  cadre.addEventListener("pointermove", e => { if (!d) return; if (!e.buttons) { d = null; return; } const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 5) glisse = true; cadre.scrollLeft = d.l - dx; cadre.scrollTop = d.t - dy; });
  addEventListener("pointerup", () => { d = null; }, { once: false, signal: (dessiner.fin && dessiner.fin.abort(), dessiner.fin = new AbortController()).signal });
  z.querySelectorAll("[data-suite]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); ouvrirFamilleArbre(b.dataset.suite); }));
  z.querySelectorAll("[data-ref]").forEach(n => { const go = e => { if (!glisse && !e.target.closest("label, button")) ouvrirPnj(n.dataset.ref); }; n.addEventListener("click", go); n.addEventListener("keydown", e => { if (e.key === "Enter" && e.target === n) go(e); }); });
}
