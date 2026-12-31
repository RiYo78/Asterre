/* ASTERRE — panneaux.js · Panneau latéral : fiches de lieu, lieu notable, personnage, famille. */
import { zoomVers } from "./carte/vue.js?v=47";
import { boutonAjouter, boutonModifier } from "./edition.js?v=47";
import { bioLue } from "./dossier.js?v=47";
import { S } from "./etat.js?v=47";
import { allerGroupe, groupesDe } from "./groupes.js?v=47";
import { deposesHTML } from "./objets.js?v=47";
import { boutonPlateau, boutonsForme, imagesDe } from "./seance.js?v=47";
import { montrerVue } from "./ui.js?v=47";
import { $, esc, estPiece, imgHTML } from "./utils.js?v=47";
import { blocMJ, cocheMJ, detailsHTML, secretsHTML, visib } from "./visibilite.js?v=47";

/* Réservé au MJ : sa note, et ce que lisent les joueurs quand leur texte diffère. */
function noteHTML(o) {
  if (!S.mj) return "";
  const j = o.joueurs;
  return (j ? `<div class="secret revele"><span class="sceau-secret">👁 Ce que lisent les joueurs</span><b class="t">${esc(j.nom || o.nom)}${j.race ? " · " + esc(j.race) : ""}</b><p>${esc(bioLue(o))}</p></div>` : "")
    + (o.noteMJ ? `<div class="secret"><span class="sceau-secret">🔒 Note du MJ</span><p>${esc(o.noteMJ)}</p></div>` : "");
}

/* ─────────────── Fiches de lieux (panneau) ─────────────── */
export const NOMS_TYPES = { continent: "Continent", forteresse: "Forteresse", temple: "Lieu de prière", pouvoir: "Siège du pouvoir", residence: "Résidence", banque: "Banque", forge: "Forge", bibliotheque: "Bibliothèque", capitale: "Capitale", ville: "Ville", "ville-detruite": "Ville détruite", village: "Village", academie: "Académie", "lieu-dit": "Lieu-dit", danger: "Zone mortelle", "lieu-saint": "Lieu saint", prison: "Prison", palais: "Palais", port: "Port", caserne: "Caserne", auberge: "Auberge", taverne: "Taverne", commerce: "Commerce", illegal: "Activité illégale", mystere: "Mystère", monument: "Monument" };

export function ouvrirLieu(id) {
  const l = S.lieux[id]; if (!l) return;
  S._panneau = ["lieu", id];
  const p = $("#panneau");
  let html = `<button class="fermer" aria-label="Fermer">✕</button>
    <span class="badge-type ${l.type === "danger" ? "danger" : ""}">${NOMS_TYPES[l.type] || l.type}</span>
    <h2>${esc(l.nom)}</h2>
    <div class="accroche">${esc(l.accroche)}</div>
    ${imgHTML((l.images || [])[0] || `images/lieux/${l.id}/principale.jpg`, l.nom)}
    <table class="meta">
      <tr><td>Population</td><td>${esc(l.population)}</td></tr>
      <tr><td>Climat</td><td>${esc(l.climat)}</td></tr>
      <tr><td>Dirigeant</td><td>${esc(l.dirigeant)}</td></tr>
    </table>`;
  if (S.mj) html += `<div class="secret ${visib("lieu-" + l.id, true) ? "revele" : ""}"><span class="sceau-secret">${visib("lieu-" + l.id, true) ? "👁 Lieu visible des joueurs" : "🔒 Lieu caché aux joueurs"}</span>
    ${cocheMJ("lieu-" + l.id, true, "Lieu visible sur la carte des joueurs")} ${boutonPlateau("lieu", l.id)}</div>`;
  html += blocMJ("desc-lieu-" + l.id, true, `<p>${esc(l.description)}</p>`, "Description visible");
  if (l.histoire) html += blocMJ("hist-lieu-" + l.id, true, `<h3>Histoire</h3><p>${esc(l.histoire)}</p>`, "Histoire visible");
  if ((l.images || []).length > 1) html += `<h3>Galerie</h3>` + l.images.slice(1).map(src => imgHTML(src, l.nom)).join("");
  if (l.lieuxNotables && l.lieuxNotables.length) {
    const lis = listeLieux(l.lieuxNotables.filter(sl => !estPiece(l, sl)));
    if (lis) html += `<h3>Lieux notables</h3><ul class="liste-lieux">${lis}</ul>`;
  }
  html += boutonAjouter("sl", "Ajouter un lieu ici", { parent: l.id });
  if (l.familles && l.familles.length) {
    html += `<h3>Familles présentes</h3><div class="chips">` +
      l.familles.map(f => { const fam = famille(f); return fam ? `<span class="chip" data-fam="${f}">🛡 ${esc(fam.nom)}</span>` : ""; }).join("") + `</div>`;
  }
  if (l.personnages && l.personnages.length) {
    html += `<h3>Personnages liés</h3><div class="chips">` +
      l.personnages.map(id2 => { const pn = pnj(id2); return pn ? `<span class="chip" data-pnj="${id2}">${esc(pn.nom)}</span>` : ""; }).join("") + `</div>`;
  }
  if (l.tensions && l.tensions.length) { const th = detailsHTML(l.tensions, "ten-" + l.id); if (th) html += `<h3>⚡ En jeu</h3>` + th; }
  html += deposesHTML("lieu:" + id, "Déposé ici");
  html += secretsHTML(l.secrets);
  p.innerHTML = html; p.classList.add("ouvert"); p.scrollTop = 0;
  p.querySelector(".fermer").addEventListener("click", fermerPanneau);
  p.querySelectorAll("[data-sl]").forEach(li => li.addEventListener("click", () => ouvrirSousLieu(li.dataset.sl)));
  brancherChips(p, id);
}
const listeLieux = l => l.filter(sl => S.mj || visib("sl-" + sl.id, true))
  .map(sl => `<li data-sl="${sl.id}" class="${visib("sl-" + sl.id, true) ? "" : "pt-cache"}"><b>${visib("sl-" + sl.id, true) ? "" : "🔒 "}${esc(sl.nom)}</b><small>${esc(NOMS_TYPES[sl.type] || "")}${sl.utilite ? " · " + esc(sl.utilite) : ""}</small></li>`).join("");
export function ouvrirSousLieu(sid) {
  const sl = S.sousLieux[sid]; if (!sl) return;
  if (!S.mj && !visib("sl-" + sid, true)) return;
  S._panneau = ["sl", sid];
  const parent = S.lieux[sl.parent], p = $("#panneau"), lieu = estPiece(parent, sl) ? S.sousLieux[sl.dans] : null;
  if (lieu && !S.mj && !visib("sl-" + lieu.id, true)) return;
  let html = `<button class="fermer" aria-label="Fermer">✕</button>
    <button class="retour" aria-label="Retour à ${esc((lieu || parent).nom)}">←</button>
    <span class="badge-type">${lieu ? "Pièce" : NOMS_TYPES[sl.type] || sl.type}</span>
    <h2>${esc(sl.nom)}</h2>
    <div class="accroche">${lieu ? esc(lieu.nom) + " · " : ""}${esc(parent.nom)}</div>
    ${imgHTML(sl.image || `images/lieux/${parent.id}/${sl.id}.jpg`, sl.nom)}`;
  if (S.mj) html += `<div class="secret ${visib("sl-" + sid, true) ? "revele" : ""}"><span class="sceau-secret">${visib("sl-" + sid, true) ? "👁 Visible des joueurs" : "🔒 Caché aux joueurs"}</span>
    ${cocheMJ("sl-" + sid, true, lieu ? "Pièce visible pour les joueurs" : "Lieu notable visible pour les joueurs")} ${boutonPlateau("lieu", sid)}</div>`;
  if (sl.description) html += blocMJ("desc-sl-" + sid, true, `<p>${esc(sl.description)}</p>`, "Description visible");
  if (sl.utilite && !sl.details) html += `<h3>Que peut-on y faire ?</h3><p>${esc(sl.utilite)}</p>`;
  if (sl.details) html += detailsHTML(sl.details, "sld-" + sid) + noteHTML(sl);
  if (!lieu) {
    const pieces = (parent.lieuxNotables || []).filter(x => x.dans === sid && x.id !== sid);
    const lis = pieces.filter(x => S.mj || visib("sl-" + x.id, true)).map(x => { const v = visib("sl-" + x.id, true);
      return `<li data-sl="${x.id}" class="interieur ${v ? "" : "pt-cache"}"><img src="${esc(x.image || `images/lieux/${parent.id}/${x.id}.jpg`)}" alt="" loading="lazy" onerror="this.remove()"><b>${v ? "" : "🔒 "}${esc(x.nom)}</b></li>`; }).join("");
    if (lis) html += `<h3>À l'intérieur</h3><ul class="liste-lieux">${lis}</ul>`;
    html += boutonAjouter("sl", "Ajouter une pièce", { parent: parent.id, dans: sid, type: sl.type });
  }
  if (sl.ajout) html += boutonModifier("sl", sid);
  if (sl.pnj && sl.pnj.length) html += `<h3>PNJ présents</h3><div class="chips">` +
    sl.pnj.map(id2 => { const pn = pnj(id2); return pn ? `<span class="chip" data-pnj="${id2}">${esc(pn.nom)}</span>` : ""; }).join("") + `</div>`;
  html += deposesHTML("sl:" + sid, "Déposé ici");
  html += secretsHTML(sl.secrets);
  p.innerHTML = html; p.classList.add("ouvert"); p.scrollTop = 0; // ouvrable aussi depuis la carte
  p.querySelector(".fermer").addEventListener("click", fermerPanneau);
  p.querySelector(".retour").addEventListener("click", () => lieu ? ouvrirSousLieu(lieu.id) : ouvrirLieu(parent.id));
  p.querySelectorAll("[data-sl]").forEach(li => li.addEventListener("click", () => ouvrirSousLieu(li.dataset.sl)));
  brancherChips(p, parent.id);
}
export const texteOu = p => p.ou ? [p.ou.pays, p.ou.region].filter(Boolean).join(" — ") || "Sans lieu précis" : "";
export function ouvrirPnj(id, retourVers) {
  const pn = pnj(id); if (!pn) return;
  const ficheVisible = visib("pnj-" + pn.id, !pn.mjOnly);
  if (!ficheVisible && !S.mj) return;
  S._panneau = ["pnj", id, retourVers];
  const p = $("#panneau");
  let html = `<button class="fermer" aria-label="Fermer">✕</button>` +
    (retourVers ? `<button class="retour" aria-label="Retour">←</button>` : "") +
    `<span class="badge-type ${pn.mjOnly ? "danger" : ""}">${pn.mjOnly ? "Personnage · fiche MJ" : "Personnage"}</span>
    <h2>${esc(pn.nom)}</h2>
    <div class="accroche">${esc(pn.titre || "")}</div>
    ${imgHTML(pn.portrait || `images/pnj/${pn.id}.jpg`, pn.nom)}`;
  const meta = [["Origine", pn.origine], ["Se trouve", texteOu(pn)], ["Race", pn.race], ["Statut", pn.statut], ["Naissance", pn.naissance], ["Religion", pn.religion]]
    .filter(x => x[1]);
  if (meta.length) html += `<table class="meta">` + meta.map(m => `<tr><td>${m[0]}</td><td>${esc(m[1])}</td></tr>`).join("") + `</table>`;
  if (S.mj && pn.raceVraie) html += `<div class="secret"><span class="sceau-secret">🔒 Vraie race</span> <b class="t">${esc(pn.raceVraie)}</b>${cocheMJ("race-vraie-" + pn.id, false, "Révéler aux joueurs")}</div>`;
  if (S.mj) html += `<div class="secret ${ficheVisible ? "revele" : ""}"><span class="sceau-secret">${ficheVisible ? "👁 Fiche visible des joueurs" : "🔒 Fiche cachée aux joueurs"}</span>
    ${cocheMJ("pnj-" + pn.id, !pn.mjOnly, "Fiche visible pour les joueurs")} ${boutonPlateau("pnj", pn.id)} ${boutonModifier("fiche", pn.id)} <button class="chip" data-deplacer="${esc(pn.id)}">📍 Déplacer</button>${pn.ou ? cocheMJ("ou-" + pn.id, false, "Les joueurs connaissent ce lieu") : ""}</div>${noteHTML(pn)}`;
  if (S.mj && pn.forme) html += `<div class="secret"><span class="sceau-secret">🔒 Forme garou</span>${pn.forme.image ? imgHTML(pn.forme.image, pn.nom + ", forme garou") : ""}${pn.forme.imageLibre ? imgHTML(pn.forme.imageLibre, pn.nom + ", hors de contrôle") : ""}${boutonsForme(pn)}</div>`;
  html += blocMJ("desc-pnj-" + pn.id, true, `<p>${esc(pn.description)}</p>`, "Description visible");
  const car = detailsHTML(pn.caractere, "car-" + pn.id); if (car) html += `<h3>Caractère</h3>` + car;
  if (pn.details && pn.details.length) { html += `<h3>À savoir</h3>` + detailsHTML(pn.details, "det-" + pn.id); }
  const toutes = imagesDe(pn);
  if (toutes.length > 1) {
    const items = toutes.slice(1).map((src, k) => {
      const i = k + 1, v = visib(`img-${pn.id}-${i}`, true);
      if (!v && !S.mj) return "";
      return `<div class="${v ? "" : "pt-cache"}" data-bloc="img-${pn.id}-${i}">${imgHTML(src, pn.nom)}${cocheMJ(`img-${pn.id}-${i}`, true, "Image visible")}</div>`;
    }).join("");
    if (items) html += `<h3>Galerie</h3>` + items;
  }
  const grps = groupesDe(pn.id), fams = (S.pays.codex.lignees || []).filter(f => JSON.stringify(f.racines).includes(`"ref":"${pn.id}"`));
  if (grps.length) html += `<h3>Groupes</h3><div class="chips">` + grps.map(({ g, m, cache }) => `<span class="chip chip-grp" data-grp="${esc(g.id)}">${cache ? "🔒 " : ""}${esc(g.nom)}${m.rang ? ` · <i>${esc(m.rang)}</i>` : ""}</span>`).join("") + `</div>`;
  if (fams.length) html += `<h3>Famille</h3><div class="chips">` + fams.map(f => `<span class="chip" data-arbre="${esc(f.id)}">🌳 ${esc(f.nom)}</span>`).join("") + `</div>`;
  html += deposesHTML("pnj:" + pn.id, "Objets reçus");
  html += secretsHTML(pn.secrets);
  if (pn.lieux && pn.lieux.length) html += `<h3>Lié aux lieux</h3><div class="chips">` +
    pn.lieux.map(lid => S.lieux[lid] ? `<span class="chip" data-lieu="${lid}">📍 ${esc(S.lieux[lid].nom)}</span>` : "").join("") + `</div>`;
  p.innerHTML = html; p.classList.add("ouvert"); p.scrollTop = 0;
  p.querySelector(".fermer").addEventListener("click", fermerPanneau);
  if (retourVers) p.querySelector(".retour").addEventListener("click", () => ouvrirLieu(retourVers));
  p.querySelectorAll("[data-lieu]").forEach(c => c.addEventListener("click", () => {
    montrerVue("carte"); ouvrirLieu(c.dataset.lieu); zoomVers(S.lieux[c.dataset.lieu].pos, 620);
  }));
  p.querySelectorAll("[data-grp]").forEach(c => c.addEventListener("click", () => allerGroupe(c.dataset.grp)));
  p.querySelectorAll("[data-arbre]").forEach(c => c.addEventListener("click", () => { S.lignees.ouvert = c.dataset.arbre; montrerVue("lignees"); }));
}
export function ouvrirFamille(fid, retourVers) {
  const f = famille(fid); if (!f) return;
  S._panneau = null;
  const p = $("#panneau");
  let html = `<button class="fermer" aria-label="Fermer">✕</button>` +
    (retourVers ? `<button class="retour" aria-label="Retour">←</button>` : "") +
    `<span class="badge-type">Famille fondatrice</span>
    <h2>${esc(f.nom)}</h2>
    <div class="accroche">« ${esc(f.devise)} » — ${esc(f.pilier)}</div>
    ${imgHTML(f.blason, "Blason " + f.nom)}
    <table class="meta">
      <tr><td>Couleurs</td><td>${esc(f.couleurs)}</td></tr>
      <tr><td>Symbole</td><td>${esc(f.symbole)}</td></tr>
      <tr><td>Demeure</td><td>${esc(f.demeure)}</td></tr>
    </table>
    <p>${esc(f.description)}</p>` +
    (f.membres ? `<h3>Membres notables</h3><p>${esc(f.membres)}</p>` : "");
  p.innerHTML = html; p.classList.add("ouvert"); p.scrollTop = 0;
  p.querySelector(".fermer").addEventListener("click", fermerPanneau);
  if (retourVers) p.querySelector(".retour").addEventListener("click", () => ouvrirLieu(retourVers));
}
export function brancherChips(p, retourVers) {
  p.querySelectorAll("[data-pnj]").forEach(c => c.addEventListener("click", () => ouvrirPnj(c.dataset.pnj, retourVers)));
  p.querySelectorAll("[data-fam]").forEach(c => c.addEventListener("click", () => ouvrirFamille(c.dataset.fam, retourVers)));
}
export function fermerPanneau() { $("#panneau").classList.remove("ouvert"); }
export function pnj(id) { return S.pays.codex.personnages.find(p => p.id === id); }
export function famille(id) { return (S.pays.familles || []).find(f => f.id === id); }
