/* ASTERRE — seance.js · Table de Séance : scène partageable, cartes personnage, dés. */
import { D, PJS, lancerEnLigne, peutEditer, peutLancer, sauverScene } from "./direct.js?v=50";
import { COULEUR_DEFAUT, brancherCouleurDe, couleurValide, htmlCouleurDe, roulerDes } from "./des3d.js?v=50";
import { S } from "./etat.js?v=50";
import { boutonsInvocationMJ, choisirJet, dureeHTML, poserInvocation } from "./fiche.js?v=50";
import { ficheJ, sauveFiches } from "./joueur.js?v=50";
import { espritForme, imageForme, pleineLune } from "./lune.js?v=50";
import { majPistesUI } from "./musique.js?v=50";
import { borner, verdict } from "./regles.js?v=50";
import { NOMS_TYPES, ouvrirLieu, ouvrirPnj, ouvrirSousLieu, pnj } from "./panneaux.js?v=50";
import { chargerPays } from "./donnees.js?v=50";
import { montrerVue } from "./ui.js?v=50";
import { $, esc, estPiece, imgHTML, toast } from "./utils.js?v=50";
import { cleDetail, cocheMJ, visib } from "./visibilite.js?v=50";

/* ── Table de Séance ── */
/* Les personnages des joueurs ont leur place à eux : ils restent à table et ne comptent pas parmi les six. */
export function rangerScene(s) {
  const pjs = s.pjs || Object.keys(PJS), venus = (s.pnj || []).filter(id => PJS[id] && !pjs.includes(id));
  return { ...s, pnj: (s.pnj || []).filter(id => !PJS[id]), pjs: [...pjs, ...venus] };
}
export function chargerSeanceHash() {
  const h = location.hash.match(/pj=([^&]*)/), l = location.hash.match(/lieu=([^&]*)/);
  if (h) S.seance.pnj = decodeURIComponent(h[1]).split(",").filter(id => pnj(id) && !PJS[id]).slice(0, 6);
  if (l) { const id = decodeURIComponent(l[1]); if (lieuDe(id)) S.seance.lieu = id; }
  if (h || l) montrerVue("seance");
}
/* Chaque changement du MJ part aussitôt chez les joueurs. */
export function majSeance() { if (S.mj) sauverScene(); renderSeance(); }
/* Raccourci du Codex et des fiches : poser ou retirer sans passer par la Séance. */
const pose = (genre, id) => genre === "lieu" ? S.seance.lieu === id : (PJS[id] ? S.seance.pjs || [] : S.seance.pnj).includes(id);
export function boutonPlateau(genre, id) { if (!S.mj || !D.mjPret) return ""; const o = pose(genre, id); return `<button class="chip chip-plateau ${o ? "pose" : ""}" data-plateau="${genre}|${esc(id)}">${o ? "✓ Sur le plateau" : "🎲 Afficher sur le plateau"}</button>`; }
document.addEventListener("click", async e => {
  const b = e.target.closest && e.target.closest("[data-plateau]"); if (!b || !S.mj) return;
  e.stopPropagation(); e.preventDefault();
  const [genre, id] = b.dataset.plateau.split("|"), s = S.seance, o = pose(genre, id), q = genre === "lieu" ? lieuDe(id) : pnj(id);
  if (genre === "lieu") s.lieu = o ? null : id;
  else if (PJS[id]) s.pjs = o ? s.pjs.filter(x => x !== id) : [...(s.pjs || []), id];
  else if (o) { s.pnj = s.pnj.filter(x => x !== id); delete (s.formes || {})[id]; }
  else if (s.pnj.length >= 6) return toast("Six personnages maximum. Retires-en un d'abord.");
  else s.pnj.push(id);
  if (!(await sauverScene())) return;
  const cache = !o && (genre === "pnj" ? !visib("pnj-" + id, !q.mjOnly) : !visib("lieu-" + q.parent, true) || (q.parent !== id && !visib("sl-" + id, true)));
  toast(o ? `${q.nom} n'est plus sur le plateau.` : cache ? (genre === "pnj" ? `${q.nom} est sur le plateau. Les joueurs voient une personne inconnue.` : `${q.nom} est sur le plateau, mais caché aux joueurs.`) : `${q.nom} est sur le plateau.`);
  document.querySelectorAll(`[data-plateau="${CSS.escape(genre + "|" + id)}"], [data-plateau^="lieu|"]`).forEach(x => { const [g, i] = x.dataset.plateau.split("|"); x.outerHTML = boutonPlateau(g, i); });
  if (S.vue === "seance") renderSeance();
}, true);
/* Un lieu, ou un lieu notable d'une ville, dans n'importe quel pays chargé. */
export function lieuDe(id) {
  for (const [pays, d] of Object.entries(S.paysData || {})) for (const l of d.lieux || []) {
    if (l.id === id) return { ...l, parent: l.id, pays, image: (l.images || [])[0] || `images/lieux/${l.id}/principale.jpg` };
    const sl = (l.lieuxNotables || []).find(x => x.id === id);
    if (sl) return { ...sl, parent: l.id, pays, accroche: estPiece(l, sl) ? `${l.lieuxNotables.find(x => x.id === sl.dans).nom} · ${l.nom}` : l.nom, image: sl.image || `images/lieux/${l.id}/${sl.id}.jpg` };
  }
  return null;
}
/* ── Dés ── */
/* Chaque joueur a sa couleur de dé, gardée dans sa fiche : toute la table la voit. Sans lien, elle reste sur l'appareil. */
export const monPJ = () => D.pj || (D.B ? null : S.joueur.perso);
export function couleurDe(pj) { let c = pj && (S.fichesJoueur[pj] || {}).couleurDe; if (!pj) try { c = localStorage.getItem("asterre-de"); } catch (e) {} return couleurValide(c); }
export function changerCouleurDe(c) { const pj = monPJ(); if (pj) { ficheJ(pj).couleurDe = c; sauveFiches(pj); } else try { localStorage.setItem("asterre-de", c); } catch (e) {} }
const idDe = nom => Object.keys(PJS).find(k => PJS[k] === nom);
const couleurJet = j => j.qui === "MJ" || (!j.qui && S.mj) ? COULEUR_DEFAUT : couleurDe(j.qui ? idDe(j.qui) : monPJ());
export function tirage(faces) {
  const u = new Uint32Array(1); crypto.getRandomValues(u);
  return 1 + (u[0] % faces);
}
export function lancerDes(n, faces, mod) {
  n = Math.max(1, Math.min(20, n | 0)); mod = mod | 0;
  if (peutLancer()) return void lancerEnLigne(n, faces, mod); // tiré par la table, vu par tous
  const rolls = Array.from({ length: n }, () => tirage(faces));
  const total = rolls.reduce((s, x) => s + x, 0) + mod;
  S.des.historique.unshift(unJet(n, faces, mod, rolls, total));
  S.des.historique = S.des.historique.slice(0, 8);
  majDesUI(true);
}
/* Le résultat d'un jet de fiche, rangé dans la fiche du personnage avec le numéro du dé : toute la table lit s'il est réussi. */
let idMien = null;
export function noterVerdict(pj, v) { if (idMien == null || (D.B && !peutEditer(pj))) return; const f = ficheJ(pj); f.jets = [{ id: idMien, ...v }, ...(f.jets || [])].slice(0, 8); sauveFiches(pj); majVerdict(); }
function verdictDe(j) { if (j.id != null) for (const pj of Object.keys(S.fichesJoueur)) { const v = ((S.fichesJoueur[pj] || {}).jets || []).find(x => x.id === j.id); if (v) return { ...v, pj }; } return null; }
/* Un d100 de la table pour la fiche : le même dé, vu par tous ; rend la valeur tirée. */
export async function jetD100() {
  if (peutLancer()) {
    if (!await lancerEnLigne(1, 100, 0)) return null;
    const qui = S.mj ? "MJ" : PJS[D.pj], j = S.des.historique.find(x => x.qui === qui && x.txt === "1d100"); idMien = j && j.id; return j ? j.rolls[0] : null;
  }
  const v = tirage(100); idMien = "l" + Date.now(); S.des.historique.unshift({ ...unJet(1, 100, 0, [v], v), id: idMien }); S.des.historique = S.des.historique.slice(0, 8); majDesUI(true); return v;
}
function unJet(n, faces, mod, rolls, total, qui) {
  const v = rolls[0];
  const palier = faces === 100 && n === 1 ? (v === 1 ? "un" : (v <= 5 ? "reussite" : (v === 100 ? "cent" : (v >= 96 ? "echec" : "")))) : "";
  return { faces, txt: `${n}d${faces}${mod ? (mod > 0 ? "+" + mod : mod) : ""}`, rolls, mod, total, palier, qui };
}
/* Jets de la table, tirés par le serveur et partagés par tous. */
export function appliquerDes(jets, muet) {
  const l = jets.map(d => ({ ...unJet(d.n, d.faces, d.modif, d.jets, d.total, d.qui === "mj" ? "MJ" : PJS[d.qui] || d.qui), id: d.id }));
  const neuf = jets[0] && jets[0].id !== S.des.dernier, premier = S.des.dernier === undefined; S.des.dernier = jets[0] ? jets[0].id : 0;
  S.des.historique = l.slice(0, 8); if (neuf || !jets.length) majDesUI(!premier);
  if (neuf && !muet && S.vue !== "seance") toast(`🎲 ${l[0].qui} : ${l[0].total}`);
}
let roule = 0, relireDe = null; // relireDe : réécrit le dernier résultat, une fois les dés posés
export const majVerdict = () => { if (relireDe) relireDe(); };
/* anime : les dés roulent d'abord, le résultat s'écrit quand ils sont posés. */
export function majDesUI(anime) {
  const z = document.querySelector("#zone-des"); if (!z) return;
  const h = S.des.historique;
  const P = { un: ["crit-un", "✨ UN — Critique doré !"], reussite: ["crit-reussite", "⭐ Réussite critique !"],
              echec: ["crit-echec", "💀 Échec critique !"], cent: ["crit-cent", "☠️ CENT — Échec catastrophique !"] };
  const p0 = h.length ? P[h[0].palier] : null;
  const tour = ++roule; relireDe = null; z.innerHTML = h.length ? `<div class="de-tapis"></div><div class="de-lu" aria-live="polite"></div>` : `<div class="de-detail fell">Les dés attendent votre main…</div>`;
  if (!h.length) return;
  const ecrire = () => { const lu = z.querySelector(".de-lu"), v = verdictDe(h[0]); if (tour !== roule || !lu) return; relireDe = ecrire; lu.innerHTML = `
    <div class="de-resultat ${p0 ? p0[0] : ""}">${h[0].total}</div>
    <div class="de-detail">${h[0].qui ? `<b>${esc(h[0].qui)}</b> · ` : ""}${esc(h[0].txt)} → [${h[0].rolls.join(" · ")}]${h[0].mod ? (h[0].mod > 0 ? " + " + h[0].mod : " − " + (-h[0].mod)) : ""}${p0 ? ` — <b class="${p0[0]}-t">${p0[1]}</b>` : ""}</div>
    ${v ? `<div class="de-verdict ${v.ok == null ? "" : v.ok ? "jet-oui" : "jet-non"}"><b>${esc(v.texte)}</b><small>${h[0].qui === "MJ" && PJS[v.pj] ? esc(PJS[v.pj]) + " · " : ""}${esc(v.nom)}${v.score == null ? "" : ` : il fallait ${+v.score} ou moins`}</small></div>` : ""}
    <div class="de-histo">${h.slice(1).map(x => { const w = verdictDe(x); return { ...x, w }; }).map(x => `<span class="${x.w && x.w.ok != null ? (x.w.ok ? "jet-oui" : "jet-non") : ""}">${x.w && x.w.ok != null ? (x.w.ok ? "✓ " : "✕ ") : ""}${x.qui ? esc(x.qui) + " " : ""}${esc(x.txt)}=${x.total}</span>`).join(" ")}</div>`; };
  const pose = roulerDes(z.querySelector(".de-tapis"), { faces: h[0].faces, jets: h[0].rolls, couleur: couleurJet(h[0]), anime });
  if (anime) pose.then(ecrire); else ecrire();
}
export function imagesDe(pn) {
  const base = [pn.portrait || `images/pnj/${pn.id}.jpg`, ...(pn.galerie || [])];
  return base.filter((v, i) => base.indexOf(v) === i);
}
/* La place des joueurs : une petite carte par personnage, à côté de l'ambiance. */
function placeJoueurs() {
  const l = (S.seance.pjs || []).map(pnj).filter(Boolean), absents = S.mj ? Object.keys(PJS).filter(id => !(S.seance.pjs || []).includes(id) && pnj(id)) : [];
  if (!l.length && !absents.length) return "";
  return `<div class="carte-outil place-pj"><h4>🧒 Joueurs</h4>${l.map(p => {
    const imgs = imagesDe(p).filter((src, i) => S.mj || visib(`img-${p.id}-${i}`, true)), choisie = S.seance.images[p.id];
    return `<div class="carte-seance" data-grand="${esc(p.id)}">
      ${S.mj ? `<button class="cs-retirer" data-ret-pj="${esc(p.id)}" title="Retirer de la table" aria-label="Retirer ${esc(p.nom)} de la table">✕</button>` : ""}
      <div class="cs-portrait-zone"><div class="cs-portrait"><img src="${esc(imgs.includes(choisie) ? choisie : imgs[0])}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'Portrait à venir',className:'cs-vide'}))"></div></div>
      <div class="cs-infos"><h4>${esc(p.nom)}</h4><small class="fell">${esc(p.titre || "")}</small>
        <div class="pj-actions"><button class="chip" data-fiche="${esc(p.id)}">Fiche complète →</button>${S.mj && D.mjPret ? `<button class="chip" data-choix-jet="${esc(p.id)}">🎲 Jet de compétence</button>` : ""}</div></div></div>`; }).join("")}
    ${absents.map(id => `<button class="chip" data-aj-pj="${esc(id)}">＋ ${esc(PJS[id])} à table</button>`).join(" ")}</div>`;
}
export function carteSeance(id) {
  const pn = pnj(id), vue = (S.seance.inconnus || {})[id]; if (!pn) return S.mj ? "" : `<div class="carte-seance" data-grand="${esc(id)}"><div class="cs-portrait-zone"><div class="cs-portrait">${vue ? `<img src="${esc(vue)}" alt="Portrait d'une personne inconnue">` : `<span class="cs-vide">Visage inconnu</span>`}</div></div>
    <div class="cs-infos"><h4>❔ Une personne inconnue</h4><p class="fell">Vous ne connaissez pas encore cette personne.</p></div></div>`;
  const vFiche = visib("pnj-" + pn.id, !pn.mjOnly);
  const vDesc = visib("desc-pnj-" + pn.id, true);
  const meta = [["Origine", pn.origine], ["Race", pn.race], ["Statut", pn.statut]].filter(x => x[1]);
  const points = (l, pre) => (l || []).map((d, i) => typeof d === "string" ? { texte: d, i } : { ...d, i }).map(d => ({ d, k: cleDetail(pre + pn.id, d, d.i) }));
  const dets = [...points(pn.caractere, "car-"), ...points(pn.details, "det-")].filter(x => S.mj || visib(x.k, !x.d.mj));
  const imgs = imagesDe(pn).filter((src, i) => S.mj || visib(`img-${pn.id}-${i}`, true));
  const imgSel = S.seance.images[pn.id] && imgs.includes(S.seance.images[pn.id]) ? S.seance.images[pn.id] : imgs[0];
  return `<div class="carte-seance ${vFiche ? "" : "bete-mj"}" data-grand="${esc(pn.id)}">
    ${S.mj ? `<button class="cs-retirer" data-ret="${esc(pn.id)}" title="Retirer" aria-label="Retirer ${esc(pn.nom)}">✕</button>` : ""}
    <div class="cs-portrait-zone">
      <div class="cs-portrait"><img src="${esc(imgSel)}" alt="" loading="lazy"
        onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'Portrait à venir',className:'cs-vide'}))"></div>
      ${imgs.length > 1 ? `<div class="cs-vignettes">${imgs.map((src, i) => `<button class="cs-vig ${src === imgSel ? "actif" : ""}" data-img="${esc(pn.id)}|${i}" title="Image ${i + 1}"><img src="${esc(src)}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}
    </div>
    <div class="cs-infos">
      <h4>${vFiche ? "" : "🔒 "}${esc(pn.nom)}</h4>
      <small class="fell">${esc(pn.titre || "")}</small>
      ${vFiche || !S.mj ? "" : `<div class="cs-inconnu"><p class="fell">Les joueurs voient « Une personne inconnue ».</p>${cocheMJ("inc-" + pn.id, true, "Son portrait leur est montré")}</div>`}
      ${meta.length ? `<div class="cs-meta">${meta.map(m => `<span><b>${m[0]}</b> ${esc(m[1])}</span>`).join("")}</div>` : ""}
      ${(vDesc || S.mj) ? `<p class="${vDesc ? "" : "pt-cache"}">${esc(pn.description)}</p>` : ""}
      ${dets.length ? `<ul class="tensions">${dets.map(x => `<li class="${visib(x.k, !x.d.mj) ? "" : "pt-cache"}">${esc(x.d.texte)}</li>`).join("")}</ul>` : ""}
      ${(S.seance.formes || {})[pn.id] ? "" : boutonsForme(pn)}
      <button class="chip" data-fiche="${esc(pn.id)}">Fiche complète →</button>${S.mj && D.mjPret && PJS[pn.id] ? ` <button class="chip" data-choix-jet="${esc(pn.id)}">🎲 Jet de compétence</button>` : ""}
    </div></div>`;
}
/* ── Toucher une photo : elle remplit la carte, sans le texte ; la toucher encore remet tout. Chacun chez soi. ── */
const enGrand = new Set();
function majGrand() {
  document.querySelectorAll("#seance [data-grand]").forEach(c => { const g = enGrand.has(c.dataset.grand); c.classList.toggle("en-grand", g);
    c.querySelectorAll(".cs-portrait img, .inv-images img").forEach(i => { i.tabIndex = 0; i.setAttribute("role", "button"); i.setAttribute("aria-pressed", g); i.title = g ? "Remettre le texte" : "Voir en grand"; }); });
}
const basculerGrand = e => { const i = e.target.closest && e.target.closest("#seance [data-grand] .cs-portrait img, #seance [data-grand] .inv-images img"); if (!i) return;
  if (e.type === "keydown") { if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); }
  const k = i.closest("[data-grand]").dataset.grand; if (!enGrand.delete(k)) enGrand.add(k); majGrand(); };
document.addEventListener("click", basculerGrand); document.addEventListener("keydown", basculerGrand);
/* ── Sur le terrain : ce que les joueurs ont invoqué, vu par toute la table ── */
let presents = null; // déjà montrés : l'animation et l'annonce ne jouent que pour une arrivée
const surTerrain = () => Object.keys(PJS).flatMap(pj => ((S.fichesJoueur[pj] || {}).terrain || []).map(t => ({ ...t, pj, cle: pj + "|" + t.id }))).concat(formes().map(t => ({ ...t, garou: true, cle: "forme|" + t.id })));
/* ── Formes garou : le MJ décide de l'issue, ou laisse le dé 100 contre l'Esprit du personnage ── */
const formes = () => S.mj ? Object.entries(S.seance.formes || {}).map(([id, e]) => ({ p: pnj(id), e })).filter(x => x.p && x.p.forme).map(({ p, e }) => ({ id: p.id, nom: p.nom, image: imageForme(p.forme, e), libre: e === "libre" })) : S.seance.formes || [];
export const boutonsForme = pn => { if (!S.mj || !D.mjPret || !pn || !pn.forme) return ""; const e = (S.seance.formes || {})[pn.id], b = (v, t) => `<button class="chip" data-forme="${esc(pn.id)}|${v}">${t}</button>`;
  return `<div class="forme-mj"><b>🐺 ${e ? (e === "libre" ? "En forme garou, hors de contrôle" : "En forme garou, sous contrôle") : "Se transformer"}</b><div class="add-row">${b("calme", "Garde le contrôle")}${b("libre", "Perd le contrôle")}${pn.forme.esprit ? b("jet", `🎲 Lancer le dé (Esprit ${espritForme(pn.forme)})`) : ""}${e ? b("", "Reprendre forme humaine") : ""}</div>${pn.forme.esprit && pleineLune() ? `<p class="fell">🌕 Pleine lune : Esprit ${espritForme(pn.forme)} au lieu de ${+pn.forme.esprit}.</p>` : ""}</div>`; };
async function changerForme(id, choix) {
  const pn = pnj(id); if (!pn || !pn.forme) return; let e = choix;
  if (choix === "jet") {
    const score = borner(espritForme(pn.forme)), de = await jetD100(); if (de == null) return;
    const v = verdict(de, score); e = v.ok ? "calme" : "libre"; toast(`${pn.nom} : ${de} contre ${score}${pleineLune() ? " (pleine lune)" : ""}. ${v.texte} ${v.ok ? "Garde le contrôle." : "Perd le contrôle."}`);
  }
  const f = { ...(S.seance.formes || {}) }; if (e) f[id] = e; else delete f[id];
  S.seance.formes = f; await sauverScene(); if (S.vue === "seance") renderSeance(); if (S._panneau && S._panneau[0] === "pnj" && S._panneau[1] === id) ouvrirPnj(id, S._panneau[2]);
}
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-forme]"); if (b && S.mj) { b.disabled = true; const [id, c] = b.dataset.forme.split("|"); changerForme(id, c).finally(() => { b.disabled = false; }); } });
export function majTerrain(muet) {
  const l = surTerrain(), neufs = presents ? l.filter(t => !presents.has(t.cle)) : [], z = $("#terrain"); presents = new Set(l.map(t => t.cle));
  if (neufs.length && !muet && S.vue !== "seance") { toast(`✨ Sur le terrain : ${neufs.map(t => t.nom).join(", ")}`); $("#ong-seance").classList.add("neuf"); }
  if (!z) return;
  z.innerHTML = l.length ? `<h3>Sur le terrain</h3><div class="grille-seance">${l.map(t => t.garou ? `<section class="carte-seance invocation ${t.libre ? "libre" : ""}" data-grand="${esc(t.cle)}">${S.mj ? `<button class="cs-retirer" data-ret="${esc(t.id)}" title="Retirer" aria-label="Retirer ${esc(t.nom)}">✕</button>` : ""}
    <div class="inv-images ${neufs.some(n => n.cle === t.cle) ? "arrive" : ""}">${t.image ? `<img src="${esc(t.image)}" alt="${esc(t.nom)}, forme garou">` : ""}</div>
    <div class="cs-infos"><h4>${esc(t.nom)}</h4><small class="fell">Forme garou</small>${S.mj ? boutonsForme(pnj(t.id)) : `<p class="${t.libre ? "inv-alerte" : ""}">${t.libre ? "Hors de contrôle." : "Sous contrôle."}</p>`}${pnj(t.id) ? `<button class="chip" data-fiche="${esc(t.id)}">Fiche complète →</button>` : ""}</div></section>` : `<section class="carte-seance invocation ${t.libre ? "libre" : ""} ${(t.images || []).length > 1 ? "duo" : ""}" data-grand="${esc(t.cle)}">
    <div class="inv-images ${neufs.some(n => n.cle === t.cle) ? "arrive" : ""}">${(t.images || []).map(s => `<img src="${esc(s)}" alt="${esc(t.nom)}">`).join("")}</div><div class="cs-infos"><h4>${esc(t.nom)}</h4><small class="fell">Avec ${esc(PJS[t.pj])}</small>${t.libre ? `<p class="inv-alerte">Hors de contrôle.</p>` : ""}${dureeHTML(t)}
    ${S.mj && D.mjPret ? `<div class="add-row mj-actions">${boutonsInvocationMJ(t.cle, t.libre ? "libre" : "calme", t.controle)}</div>` : ""}</div></section>`).join("")}</div>` : ""; majGrand();
  z.querySelectorAll("[data-fiche]").forEach(b => b.addEventListener("click", () => ouvrirPnj(b.dataset.fiche)));
  z.querySelectorAll("[data-ret]").forEach(b => b.addEventListener("click", () => { S.seance.pnj = S.seance.pnj.filter(x => x !== b.dataset.ret); delete (S.seance.formes || {})[b.dataset.ret]; majSeance(); }));
  z.querySelectorAll("[data-inv-mj]").forEach(b => b.addEventListener("click", () => {
    const [pj, id, e] = b.dataset.invMj.split("|"), t = l.find(x => x.pj === pj && x.id === id); poserInvocation(pj, { id, nom: t.nom, images: t.images, duree: t.duree, jet: t.controle }, e || null); majTerrain();
  }));
}
export function renderSeance() {
  const c = $("#seance-contenu"), sel = S.seance;
  const lieux = S.mj ? Object.values(S.paysData).flatMap(d => (d.lieux || []).flatMap(l => [l, ...(l.lieuxNotables || [])])) : [];
  let html = `<h2>Table de Séance</h2><div class="filet"></div>${S.mj ? `
    <div class="seance-outils">
      <input id="aj-pnj" list="pnj-datalist" placeholder="+ Ajouter un PNJ (max 6)…" autocomplete="off">
      <datalist id="pnj-datalist">${S.pays.codex.personnages.filter(p => S.mj || visib("pnj-" + p.id, !p.mjOnly)).map(p => `<option value="${esc(p.nom)}">`).join("")}</datalist>
      <input id="aj-lieu-s" list="lieux-seance" placeholder="📍 Lieu de la scène…" autocomplete="off">
      <datalist id="lieux-seance">${lieux.map(l => `<option value="${esc(l.nom)}">`).join("")}</datalist>
      <button class="btn" id="vider-scene">Vider</button>
      <textarea id="texte-scene" rows="2" placeholder="Texte lu par les joueurs…">${esc(sel.texte)}</textarea>
    </div>` : ""}`;
  const outils = `<div class="seance-outils2">
    <div class="carte-outil">
      <h4>🎲 Lancer de dés</h4>
      <div class="de-boutons"><button class="btn de principal" data-de="100">🎲 d100</button>${[4, 6, 8, 10, 12, 20].map(f => `<button class="btn de" data-de="${f}">d${f}</button>`).join("")}</div>
      <small class="de-regle">1 = doré · 2-5 réussite critique · 96-99 échec critique · 100 = catastrophe</small>
      <div class="de-options">
        <label>Nb <input type="number" id="de-nb" min="1" max="20" value="${S.des.nb || 1}"></label>
        <label>Mod <input type="number" id="de-mod" value="${S.des.mod || 0}"></label>
      </div>
      ${!S.mj && monPJ() ? `<button class="btn jet-fiche" data-choix-jet="${esc(monPJ())}">🎲 Jet de compétence</button>` : ""}
      ${!S.mj && !D.pj ? `<p class="fell">Ouvrez votre lien de joueur pour que la table voie vos jets.</p>` : ""}
      ${S.mj ? "" : `<div id="de-couleur"></div>`}<div id="zone-des"></div>
    </div>
    <div class="carte-outil">
      <h4>🎵 Ambiance</h4>
      <div id="zone-musique"></div>
    </div>
    ${S.mj ? placeJoueurs() : ""}
  </div>`;
  if (S.mj) html += outils;
  const l = sel.lieu && lieuDe(sel.lieu);
  if (l) {
    const v = l.parent === l.id ? visib("lieu-" + l.id, true) : visib("sl-" + l.id, true) && (!l.dans || visib("sl-" + l.dans, true)) && visib("lieu-" + l.parent, true);
    const vD = visib((l.parent === l.id ? "desc-lieu-" : "desc-sl-") + l.id, true);
    html += `<div class="scene-lieu ${v ? "" : "pt-cache"}">
      ${imgHTML(l.image, l.nom)}
      <div><span class="badge-type">${NOMS_TYPES[l.type] || l.type}</span>
      <h3 style="border:none;text-transform:none;font-size:22px;margin:4px 0">${v ? "" : "🔒 "}${esc(l.nom)}</h3>
      ${v ? "" : `<p class="fell">Lieu caché : les joueurs ne le voient pas.</p>`}
      <div class="accroche">${esc(l.accroche)}</div>
      ${(vD || S.mj) ? `<p class="${vD ? "" : "pt-cache"}">${esc(l.description)}</p>` : ""}
      <button class="chip" data-lieu-s="${esc(l.id)}">Fiche du lieu →</button></div>
    </div>`;
  }
  if (sel.texte && !S.mj) html += `<p class="scene-texte">${esc(sel.texte)}</p>`;
  if (!S.mj) html += placeJoueurs();
  html += `<div id="terrain"></div><div class="grille-seance">` + sel.pnj.filter(id => !formes().some(f => f.id === id)).map(carteSeance).join("") + `</div>`;
  if (!sel.pnj.length && !sel.lieu && !sel.texte) html += `<p class="fell" style="max-width:640px">${S.mj ? "Composez votre scène : choisissez jusqu'à six personnages et un lieu. Vos joueurs la voient aussitôt, avec seulement ce que vous avez rendu visible." : "Le Maître du Jeu prépare la scène…"}</p>`;
  if (!S.mj) html += outils;
  c.innerHTML = html;
  if (S.mj) c.querySelector("#aj-pnj").addEventListener("change", e => {
    const v = e.target.value.trim().toLowerCase();
    const p = S.pays.codex.personnages.find(x => x.nom.toLowerCase() === v) || S.pays.codex.personnages.find(x => x.nom.toLowerCase().includes(v));
    if (!p) return toast("Personnage introuvable.");
    if (PJS[p.id]) { if (S.seance.pjs.includes(p.id)) return toast("Déjà sur la table."); S.seance.pjs.push(p.id); return majSeance(); }
    if (S.seance.pnj.includes(p.id)) return toast("Déjà sur la table.");
    if (S.seance.pnj.length >= 6) return toast("Six personnages maximum — retirez-en un d'abord.");
    S.seance.pnj.push(p.id); majSeance();
  });
  if (S.mj) c.querySelector("#aj-lieu-s").addEventListener("change", e => {
    const v = e.target.value.trim().toLowerCase();
    if (!v) return;
    const l = lieux.find(x => x.nom.toLowerCase() === v) || lieux.find(x => x.nom.toLowerCase().includes(v));
    if (!l) return toast("Lieu introuvable.");
    S.seance.lieu = l.id; majSeance();
  });
  if (S.mj) c.querySelector("#vider-scene").addEventListener("click", () => { S.seance = { pnj: [], pjs: S.seance.pjs, lieu: null, images: {}, texte: "" }; majSeance(); });
  if (S.mj) c.querySelector("#texte-scene").addEventListener("change", e => { S.seance.texte = e.target.value.trim(); sauverScene(); });
  c.querySelectorAll("[data-ret-pj]").forEach(b => b.addEventListener("click", () => { S.seance.pjs = S.seance.pjs.filter(x => x !== b.dataset.retPj); majSeance(); }));
  c.querySelectorAll("[data-aj-pj]").forEach(b => b.addEventListener("click", () => { S.seance.pjs.push(b.dataset.ajPj); majSeance(); }));
  c.querySelectorAll("[data-ret]").forEach(b => b.addEventListener("click", () => {
    S.seance.pnj = S.seance.pnj.filter(x => x !== b.dataset.ret); majSeance();
  }));
  c.querySelectorAll("[data-fiche]").forEach(b => b.addEventListener("click", () => ouvrirPnj(b.dataset.fiche)));
  c.querySelectorAll("[data-choix-jet]").forEach(b => b.addEventListener("click", () => choisirJet(b.dataset.choixJet)));
  c.querySelectorAll("[data-img]").forEach(b => b.addEventListener("click", () => {
    const [pid, i] = b.dataset.img.split("|"); const pn2 = pnj(pid);
    S.seance.images[pid] = b.querySelector("img").getAttribute("src"); majSeance();
  }));
  c.querySelectorAll("[data-lieu-s]").forEach(b => b.addEventListener("click", () => {
    const l = lieuDe(b.dataset.lieuS); if (l.pays !== S.paysActifId) { chargerPays(l.pays); montrerVue("seance"); }
    l.parent === l.id ? ouvrirLieu(l.id) : ouvrirSousLieu(l.id);
  }));
  c.querySelectorAll(".de-boutons [data-de]").forEach(b => b.addEventListener("click", () => {
    S.des.nb = +c.querySelector("#de-nb").value; S.des.mod = +c.querySelector("#de-mod").value;
    lancerDes(S.des.nb, +b.dataset.de, S.des.mod);
  }));
  const zc = c.querySelector("#de-couleur"), palette = () => { zc.innerHTML = htmlCouleurDe(couleurDe(monPJ())); brancherCouleurDe(zc, x => { changerCouleurDe(x); palette(); majDesUI(); }); };
  if (zc) palette();
  majDesUI(); majPistesUI(); majTerrain(true);
}
