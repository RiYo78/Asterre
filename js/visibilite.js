/* ASTERRE — visibilite.js · Règles de visibilité joueur / MJ : révélations et masquages locaux, blocs MJ, secrets, détails, bouton de publication. */
import { IS_BROWSER, S } from "./etat.js?v=46";
import { D, sauverEtat } from "./direct.js?v=46";
import { fenetreDirect } from "./edition.js?v=46";
import { $, esc, toast } from "./utils.js?v=46";

/* Tout est fermé aux joueurs tant que le MJ ne l'a pas ouvert ; les points d'une fiche ouverte suivent leur réglage d'origine. */
const FERMES = /^(pnj|lieu|race|bete|art|esp|chr|chap|pays|noms|onglet|obj|livre|fam|grp)-/;
const defaut = (id, def) => FERMES.test(id) ? false : def;
/* Clé d'un point : son id s'il en a un, sinon son rang (anciennes données). */
export const cleDetail = (prefix, d, i) => `${prefix}-${d && d.id ? d.id : i}`;

// Un joueur ne reçoit que ce qui est révélé : chez lui, tout ce qui est arrivé est visible.
export function estRevele(id) { return !S.mj || S.reveals.has(id); }
export function visib(id, def) { if (!S.mj) return true; if (S.masques.has(id)) return false; if (S.reveals.has(id)) return true; return defaut(id, def); }
export function cocheMJ(id, def, label) {
  if (!S.mj) return "";
  const v = visib(id, def);
  return `<label class="coche-mj"><input type="checkbox" data-vis="${esc(id)}" data-def="${defaut(id, def) ? 1 : 0}" ${v ? "checked" : ""}> ${label || "Visible pour les joueurs"}</label>`;
}
export function blocMJ(id, def, contenu, label) {
  const v = visib(id, def);
  if (!v && !S.mj) return "";
  return `<div class="bloc-mj ${v ? "" : "pt-cache"}" data-bloc="${esc(id)}">${contenu}${cocheMJ(id, def, label)}</div>`;
}

export function secretsHTML(liste) {
  if (!liste || !liste.length) return "";
  const visibles = liste.filter(s => s.revele || estRevele(s.id) || S.mj);
  if (!visibles.length) return "";
  return `<h3>Secrets</h3>` + visibles.map(s => {
    const ouvert = s.revele || estRevele(s.id);
    const coche = S.mj && !s.revele ? `<label class="coche-mj"><input type="checkbox" data-rev="${esc(s.id)}" ${ouvert ? "checked" : ""}> Visible pour les joueurs</label>` : "";
    return `
    <div class="secret ${ouvert ? "revele" : ""}">
      <span class="sceau-secret">${ouvert ? "🔓 Révélé" : "🔒 Secret MJ"}</span>
      <b class="t">${esc(s.titre)}</b><p>${esc(s.texte)}</p>${coche}
    </div>`;
  }).join("");
}
export function detailsHTML(liste, prefix) {
  if (!liste || !liste.length) return "";
  const items = [];
  liste.forEach((d, i) => {
    const obj = typeof d === "string" ? { texte: d } : d;
    const id = cleDetail(prefix, obj, i);
    const defVisible = !obj.mj;
    const visible = S.masques.has(id) ? false : (S.reveals.has(id) ? true : defVisible);
    if (!visible && !S.mj) return;
    const coche = S.mj ? ` <label class="coche-mj coche-inline"><input type="checkbox" data-vis="${esc(id)}" data-def="${defVisible ? 1 : 0}" ${visible ? "checked" : ""}> joueurs</label>` : "";
    items.push(`<li class="${visible ? "" : "pt-cache"}">${esc(obj.texte)}${coche}</li>`);
  });
  if (!items.length) return "";
  return `<ul class="tensions">${items.join("")}</ul>`;
}
export function majBoutonMJ() {
  $("#btn-mj").classList.toggle("actif", S.mj);
  $("#btn-mj").title = S.mj ? "Mode MJ actif — cliquer pour quitter" : "Mode Maître du Jeu";
  let b = $("#btn-reveals");
  if (!b) {
    b = document.createElement("button"); b.id = "btn-reveals"; b.className = "btn";
    $("#btn-mj").before(b);
    b.addEventListener("click", () => { if (S.mj) fenetreDirect(); });
  }
  const ok = D.etat === "ok";
  b.classList.toggle("direct-ok", ok && (!S.mj || D.mjPret)); b.classList.toggle("lecture", !S.mj);
  b.textContent = S.mj && !D.mjPret ? "Connecter le direct" : ok ? (D.mode === "essai" ? "En direct (essai)" : "En direct") : "Reconnexion…";
  b.title = S.mj ? "Le direct : liens des joueurs, ce qui est ouvert" : "La page se met à jour toute seule";
}
async function enregistrer(t, cible) {
  const vu = t.checked;
  if (cible) cible.classList.toggle("pt-cache", !vu);
  if (await sauverEtat()) toast(vu ? "🔓 Visible chez les joueurs." : "🔒 Caché aux joueurs.");
}
if (IS_BROWSER) document.addEventListener("change", e => {
  const t = e.target;
  if (!t || !t.dataset || !S.mj || !(t.dataset.rev || t.dataset.vis)) return;
  if (!D.mjPret) { t.checked = !t.checked; return void fenetreDirect(); }
  if (t.dataset.rev) { t.checked ? S.reveals.add(t.dataset.rev) : S.reveals.delete(t.dataset.rev); return void enregistrer(t); }
  const id = t.dataset.vis, defVisible = t.dataset.def === "1";
  if (t.checked) { S.masques.delete(id); if (!defVisible) S.reveals.add(id); else S.reveals.delete(id); }
  else { S.reveals.delete(id); if (defVisible) S.masques.add(id); else S.masques.delete(id); }
  enregistrer(t, t.closest("[data-bloc]") || t.closest("li"));
});
