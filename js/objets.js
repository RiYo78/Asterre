/* ASTERRE — objets.js · Objets trouvés : qui les a, les donner à quelqu'un ou à un lieu, et l'argent des bourses.
   Un don s'écrit dans la fiche de celui qui donne (ou dans l'objet, si c'est le MJ). Chaque appareil refait le compte, dans l'ordre des dons. */
import { D, PJS, composer, ecrirePrive, peutEditer } from "./direct.js?v=49";
import { boutonModifier, fenetre } from "./edition.js?v=49";
import { S } from "./etat.js?v=49";
import { ficheJ, renderSousJoueur, sauveFiches } from "./joueur.js?v=49";
import { ouvrirLieu, ouvrirPnj, ouvrirSousLieu, pnj } from "./panneaux.js?v=49";
import { PIECES } from "./regles.js?v=49";
import { $, esc, toast } from "./utils.js?v=49";
import { cocheMJ, detailsHTML, visib } from "./visibilite.js?v=49";

/* ── Argent ── */
export const euros = n => n.toLocaleString("fr-FR") + " €";
export const nbPieces = b => PIECES.reduce((s, [k]) => s + (+(b || {})[k] || 0), 0);
export const valeurDe = b => PIECES.reduce((s, [k, , v]) => s + (+(b || {})[k] || 0) * v, 0);
const texteDe = b => PIECES.filter(([k]) => +(b || {})[k]).map(([k, nom]) => `${(+b[k]).toLocaleString("fr-FR")} pièce${+b[k] > 1 ? "s" : ""} ${nom}`).join(", ");
const argentHTML = (o, n) => !nbPieces(o.pieces) ? "" : `<p class="obj-argent">${n > 1 ? "Dans chacune : " : "Dedans : "}${texteDe(o.pieces)}, soit ${euros(valeurDe(o.pieces))}.${n > 1 ? ` <b>Les ${n} : ${euros(valeurDe(o.pieces) * n)}.</b>` : ""}</p>`;

/* ── Qui a quoi ── */
const donsDe = o => [...(o.dons || []).map(d => ({ ...d, qui: "" })),
  ...Object.keys(PJS).flatMap(pj => ((S.fichesJoueur[pj] || {}).dons || []).filter(d => d.o === o.id && (d.de === pj || d.de === "groupe")).map(d => ({ ...d, qui: pj })))]
  .filter(d => d.t > (o.depuis || 0)).sort((a, b) => a.t - b.t || (a.qui < b.qui ? -1 : 1));
/* { porteur: quantité }. On ne donne jamais plus que ce que le porteur a au moment du don. */
export function stock(o) {
  const r = { [o.porteur || ""]: Math.max(1, +o.quantite || 1) };
  for (const d of donsDe(o)) { const n = Math.min(Math.max(0, Math.trunc(+d.n) || 0), r[d.de] || 0); if (n && d.vers !== d.de) { r[d.de] -= n; r[d.vers] = (r[d.vers] || 0) + n; } }
  return Object.fromEntries(Object.entries(r).filter(x => x[1] > 0));
}
/* L'heure d'un don passe toujours après la dernière connue : deux téléphones mal réglés ne se contredisent pas. */
export const instantApres = o => Math.max(Date.now(), (o.depuis || 0) + 1, ...donsDe(o).map(d => d.t + 1));
const lieuxTous = () => Object.values(S.paysData || {}).flatMap(p => (p.lieux || []).flatMap(l => [{ cle: "lieu:" + l.id, nom: l.nom, vu: visib("lieu-" + l.id, true) },
  ...(l.lieuxNotables || []).map(s => ({ cle: "sl:" + s.id, nom: s.nom, ville: l.nom, vu: visib("lieu-" + l.id, true) && visib("sl-" + s.id, true) && (!s.dans || s.dans === s.id || visib("sl-" + s.dans, true)) }))]));
export function nomPorteur(k) {
  if (!k) return "Personne"; if (k === "groupe") return "Le groupe"; if (PJS[k]) return PJS[k];
  if (k.startsWith("pnj:")) { const p = pnj(k.slice(4)); return p ? (S.mj && (p.joueurs || {}).nom) || p.nom : "Quelqu'un"; }
  return (lieuxTous().find(l => l.cle === k) || {}).nom || "Un lieu";
}
const alaTable = k => !k || k === "groupe" || !!PJS[k];
const peutDonner = de => S.mj ? D.mjPret : !!D.pj && (de === D.pj || de === "groupe") && peutEditer(D.pj);
const boutonDonner = (o, de) => peutDonner(de) ? `<button class="chip" data-donner="${esc(o.id)}|${esc(de)}">🎁 Donner</button>` : "";

/* ── Affichage ── */
export function objetsHTML(pid, ajouter) {
  const l = D.objets.flatMap(o => Object.entries(stock(o)).filter(([k]) => k === pid || k === "groupe" || (S.mj && !k)).map(([k, n]) => ({ o, k, n })));
  const ailleurs = D.objets.flatMap(o => Object.entries(stock(o)).filter(([k]) => !alaTable(k)).map(([k, n]) => ({ o, k, n })));
  return `<div class="carte-outil"><h4>🗝 Objets trouvés</h4>${ajouter}
    ${l.length ? `<div class="grille-objets">${l.map(({ o, k, n }) => { const v = visib("obj-" + o.id, false); return `
      <article class="carte-objet ${v ? "" : "bete-mj"}">
        ${o.image ? `<img src="${esc(o.image)}" alt="${esc(o.nom)}" loading="lazy">` : ""}
        <div><b>${v ? "" : "🔒 "}${esc(o.nom)}${n > 1 ? ` × ${n}` : ""}</b>
        <small class="fell">${esc(o.titre || "")}${k === "groupe" ? " · au groupe" : ""}${!k ? " · à donner" : ""}</small>
        <p>${esc(o.description)}</p>${argentHTML(o, n)}${detailsHTML(o.infos, "oi-" + o.id)}
        ${S.mj && o.noteMJ ? `<p class="pt-cache">🔒 ${esc(o.noteMJ)}</p>` : ""}${cocheMJ("obj-" + o.id, false)}<div class="add-row">${boutonDonner(o, k)}${boutonModifier("objet", o.id)}</div></div>
      </article>`; }).join("")}</div>` : `<p class="fell">Rien pour l'instant.</p>`}</div>
    ${ailleurs.length ? `<div class="carte-outil"><h4>📦 Donnés ou déposés</h4><ul class="liste-dons">${ailleurs.map(({ o, k, n }) => `<li><span><b>${visib("obj-" + o.id, false) ? "" : "🔒 "}${esc(o.nom)}${n > 1 ? ` × ${n}` : ""}</b><small>${esc(nomPorteur(k))}${nbPieces(o.pieces) ? `, ${euros(valeurDe(o.pieces) * n)}` : ""}</small></span>${boutonDonner(o, k)}</li>`).join("")}</ul></div>` : ""}`;
}
/* Dans la fiche d'un lieu ou d'une personne : ce qu'on y a laissé. */
export function deposesHTML(cle, titre) {
  const l = D.objets.map(o => ({ o, n: stock(o)[cle] })).filter(x => x.n); if (!l.length) return "";
  const total = l.reduce((s, { o, n }) => s + valeurDe(o.pieces) * n, 0);
  return `<h3>${titre}</h3>${total ? `<p class="obj-argent"><b>💰 Argent en tout : ${euros(total)}</b></p>` : ""}${l.map(({ o, n }) => `<div class="depose ${visib("obj-" + o.id, false) ? "" : "pt-cache"}"><b>${esc(o.nom)}${n > 1 ? ` × ${n}` : ""}</b>${o.description ? `<p>${esc(o.description)}</p>` : ""}${argentHTML(o, n)}${boutonDonner(o, cle)}</div>`).join("")}`;
}

/* ── Donner ── */
function rafraichirIci() {
  if (S.vue === "joueur" && S.joueur.perso && $("#j-corps")) renderSousJoueur();
  if (S._panneau && $("#panneau").classList.contains("ouvert")) { const [g, id, r] = S._panneau; if (g === "sl") ouvrirSousLieu(id); else if (g === "lieu") ouvrirLieu(id); else if (g === "pnj") ouvrirPnj(id, r); }
}
function donner(oid, de) {
  const o = D.objets.find(x => x.id === oid), max = o && stock(o)[de]; if (!max || !peutDonner(de)) return;
  const opt = (k, n) => k === de ? "" : `<option value="${esc(k)}">${esc(n)}</option>`, tri = l => l.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const groupe = (t, h) => h ? `<optgroup label="${t}">${h}</optgroup>` : "";
  /* Seulement ce que les joueurs connaissent déjà : le nom choisi leur est montré. */
  const gens = tri(S.pays.codex.personnages.filter(p => !PJS[p.id] && visib("pnj-" + p.id, !p.mjOnly)).map(p => ({ cle: "pnj:" + p.id, nom: nomPorteur("pnj:" + p.id) }))), lieux = tri(lieuxTous().filter(l => l.vu));
  const w = fenetre(`<form><h2>Donner : ${esc(o.nom)}</h2>
    <label class="champ">À qui, ou à quel lieu ?<select name="vers" required><option value="">Choisir…</option>${groupe("À la table", Object.entries(PJS).map(([k, n]) => opt(k, n)).join("") + opt("groupe", "Le groupe"))}${groupe("Lieux", lieux.map(l => opt(l.cle, l.nom + (l.ville ? `, ${l.ville}` : ""))).join(""))}${groupe("Personnes", gens.map(p => opt(p.cle, p.nom)).join(""))}</select></label>
    ${max > 1 ? `<label class="champ">Combien, sur ${max} ?<input type="number" name="n" min="1" max="${max}" step="1" value="${max}" required></label>` : ""}
    ${S.mj ? "" : `<p class="fell">Une fois l'objet donné à une personne ou à un lieu, seul le Maître du Jeu peut le rendre.</p>`}
    <div class="add-row"><button class="btn">🎁 Donner</button><button type="button" class="btn" data-fermer>Annuler</button></div></form>`);
  w.querySelector("form").addEventListener("submit", async e => {
    e.preventDefault(); const v = new FormData(e.target), vers = v.get("vers"), ici = D.objets.find(x => x.id === oid), reste = ici && stock(ici)[de];
    if (!reste) { w.close(); rafraichirIci(); return toast("Cet objet n'est plus là."); }
    const n = max > 1 ? Math.trunc(+v.get("n")) : 1; if (!vers || !(n >= 1)) return; if (n > reste) return toast(`Il n'en reste que ${reste}.`);
    const don = { o: oid, de, vers, n, t: instantApres(ici) };
    if (S.mj) { const { id, ...doc } = { ...D.prive.get("objet:" + oid) }; if (!await ecrirePrive("objet:" + oid, { ...doc, dons: [...(doc.dons || []), don] })) return; composer(); }
    else { const f = ficheJ(D.pj); f.dons = [...(f.dons || []), don].slice(-200); sauveFiches(D.pj); }
    w.close(); rafraichirIci(); toast(`${ici.nom}${n > 1 ? ` × ${n}` : ""} → ${nomPorteur(vers)}`);
  });
}
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-donner]"); if (!b) return; const [o, de] = b.dataset.donner.split("|"); donner(o, de); });
