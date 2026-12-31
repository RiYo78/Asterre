/* ASTERRE — bibliotheque.js · Onglet Bibliothèque : les livres trouvés en jeu, ouverts un par un par le MJ, et leur page de lecture. */
import { S } from "./etat.js?v=49";
import { $, esc } from "./utils.js?v=49";
import { arreterIci, ecouterIci, joueIci } from "./musique.js?v=49";
import { vendre } from "./vente.js?v=49";
import { blocMJ, cocheMJ, visib } from "./visibilite.js?v=49";

const livres = () => S.pays.codex.livres || [];
let ouvert = null; // id du livre en cours de lecture

export function renderBibliotheque() {
  const c = $("#bibliotheque-contenu"), l = livres().find(x => x.id === ouvert);
  if (!l || !(l.parties || []).some(p => p.piste)) arreterIci();
  if (!l) ouvert = null; // livre refermé par le MJ pendant la lecture
  c.innerHTML = l ? lecture(l) : etagere();
  const aller = id => { ouvert = id; renderBibliotheque(); c.scrollTop = 0; };
  c.querySelectorAll("[data-livre]").forEach(b => b.addEventListener("click", () => aller(b.dataset.livre)));
  c.querySelectorAll("[data-chanson]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); ecouterIci(b.dataset.chanson); }));
  c.querySelectorAll("[data-vendre]").forEach(b => b.addEventListener("click", () => vendre(l)));
  c.querySelectorAll("[data-etagere]").forEach(b => b.addEventListener("click", () => aller(null)));
}
function etagere() {
  return `<h2>Bibliothèque</h2><div class="filet"></div>
    <div class="etagere">${livres().map(l => blocMJ("livre-" + l.id, false,
      `<button class="livre livre-${esc(l.theme)}" data-livre="${esc(l.id)}"><b>${esc(l.nom)}</b><small>${esc(l.auteur)}</small></button>`, "Livre trouvé par les joueurs")).join("") || `<p class="fell">Aucun livre pour l'instant.</p>`}</div>`;
}
function lecture(l) {
  const retour = `<button class="btn" data-etagere>‹ Bibliothèque</button>`;
  return `${retour}
    ${S.mj ? `<div class="livre-mj">${l.noteMJ ? `<p><b>Note MJ :</b> ${esc(l.noteMJ)}</p>` : ""}${cocheMJ("livre-" + l.id, false, "Livre trouvé par les joueurs")}${l.vente ? `<button class="btn" data-vendre>Faire une vente</button>` : ""}</div>` : ""}
    <article class="lecture culte-${esc(l.theme)}"><h2>${esc(l.nom)}</h2><p class="lecture-sous">${esc(l.sousTitre)}</p>
    ${l.parties.map(p => `<section><h3>${esc(p.titre)}</h3>${p.piste ? `<button class="btn" data-chanson="${esc(p.piste)}">${joueIci(p.piste) ? "⏹ Arrêter la chanson" : "🎵 Écouter la chanson"}</button>` : ""}${(p.texte || []).map(t => `<p>${esc(t)}</p>`).join("")}
      ${p.table ? `<div class="lecture-table"><table><thead><tr>${p.table.tete.map(x => `<th scope="col">${esc(x)}</th>`).join("")}</tr></thead><tbody>${p.table.lignes.map(l => `<tr>${l.map((x, i) => i ? `<td>${esc(x)}</td>` : `<th scope="row">${esc(x)}</th>`).join("")}</tr>`).join("")}</tbody></table></div>` : ""}
      ${(p.vers || []).map(s => `<p class="lecture-vers">${s.map(esc).join("<br>")}</p>`).join("")}
      ${p.loi ? `<blockquote><b>${esc(p.loi)}</b><em>${esc(p.devise)}</em></blockquote>` : ""}</section>`).join("")}</article>${retour}`;
}
/* L'onglet n'existe chez les joueurs que si un livre au moins est ouvert. */
export const livresOuverts = () => livres().filter(l => visib("livre-" + l.id, false));
