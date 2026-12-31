/* ASTERRE — vente.js · Conclure une adoption depuis le barème (MJ) : points, prix, l'argent va dans la réserve du lieu et l'enfant parmi les partis de son groupe. */
import { D, PJS, composer, ecrirePrive, publierBientot, rafraichir, retirerPrive } from "./direct.js?v=48";
import { champ, fenetre, fenetreDirect } from "./edition.js?v=48";
import { S } from "./etat.js?v=48";
import { pnj } from "./panneaux.js?v=48";
import { esc, toast } from "./utils.js?v=48";

const parti = m => !!(m.sortie || m.raison || m.ancien);
const ageEn = (ref, an) => { const n = parseInt((pnj(ref) || {}).naissance, 10); return isNaN(n) ? null : an - n; };
const trancheDe = (v, pts) => v.prix.find(p => pts <= p[0]);
const cleArgent = ref => "objet:vente-" + ref;
const fini = (f, texte) => { composer(); publierBientot(); f.close(); rafraichir(); toast(texte); };
/* Réécrit le groupe tel qu'il est maintenant, en ne changeant que ce membre. */
function ecrireMembre(gid, ref, change) {
  const { nom, type, icone, resume, cree = "", actif = null, fin = "", details = [], ajout = false, membres } = S.pays.codex.groupes.find(x => x.id === gid);
  return ecrirePrive("groupe:" + gid, { nom, type, icone, resume, cree, actif, fin, details, ajout, membres: membres.map(m => m.ref === ref ? change(m) : m) });
}

export function vendre(livre) {
  if (!D.mjPret) return void fenetreDirect();
  const v = livre.vente, g = (S.pays.codex.groupes || []).find(x => x.id === v.groupe);
  if (!g) return toast("Groupe introuvable : ouvre d'abord le bon pays.");
  const d = ((S.cal || {}).dates || {})[v.epoque], an = d ? d.an : +v.epoque, criteres = livre.parties[0].table.lignes;
  const mois = d && ((S.cal.mois || [])[d.m - 1] || [""])[0], jour = d ? `${d.j} ${mois} ${d.an}` : v.epoque;
  const enfants = (g.membres || []).filter(m => m.ref && !parti(m) && !v.sauf.includes(m.ref)).map(m => ({ m, a: ageEn(m.ref, an) })).filter(x => x.a === null || x.a < 15);
  const conclues = (g.membres || []).filter(m => m.ref && D.prive.has(cleArgent(m.ref)));
  const f = fenetre(`<h2>Faire une vente</h2>${enfants.length ? formulaire(enfants, criteres, jour) : `<p class="fell">Plus aucun enfant dans ce groupe.</p>`}
    ${conclues.length ? `<h3>Ventes conclues</h3><ul class="liste-dons">${conclues.map(m => `<li><span><b>${esc(m.nom)}</b><small>${esc([m.sortie, D.prive.get(cleArgent(m.ref)).description].filter(Boolean).join(", "))}</small></span><button type="button" class="chip" data-annuler="${esc(m.ref)}">Annuler la vente</button></li>`).join("")}</ul>` : ""}
    ${enfants.length ? "" : `<button type="button" class="btn" data-fermer>Fermer</button>`}`);
  f.querySelectorAll("[data-annuler]").forEach(b => b.addEventListener("click", async () => {
    const ref = b.dataset.annuler, nom = conclues.find(m => m.ref === ref).nom;
    if (!confirm(`Annuler la vente de ${nom} ? L'enfant revient dans le groupe et l'argent est retiré.`)) return;
    b.disabled = true;
    if (await ecrireMembre(v.groupe, ref, ({ sortie, raison, ...m }) => m) && await retirerPrive(cleArgent(ref))) fini(f, `Vente annulée : ${nom} revient dans le groupe.`); else b.disabled = false;
  }));
  if (enfants.length) brancher(f, v, enfants, criteres);
}
const formulaire = (enfants, criteres, jour) => `<form>
    <label class="champ">Enfant<select name="qui">${enfants.map(({ m, a }) => `<option value="${esc(m.ref)}">${esc(m.nom)}${a === null ? "" : `, ${a} ans`}${PJS[m.ref] ? " (personnage joueur)" : ""}</option>`).join("")}</select></label>
    ${criteres.map((l, i) => `<label class="champ">${esc(l[0])}<select name="c${i}" data-critere>${l.slice(1).map((t, p) => t ? `<option value="${p}">${esc(t)} (${p})</option>` : "").join("")}</select></label>`).join("")}
    <p class="vente-prix" aria-live="polite"></p>
    ${champ("sortie", "Date du départ", jour, "required")}${champ("raison", "Raison du départ", "Adoption", 'required maxlength="160"')}
    <p class="fell">La date et la raison se lisent sur la page du groupe, s'il est ouvert aux joueurs. Le prix leur reste caché.</p>
    <div class="add-row"><button class="btn" id="vente-ok">Conclure la vente</button><button type="button" class="btn" data-fermer>Annuler</button></div></form>`;
function brancher(f, v, enfants, criteres) {
  const form = f.querySelector("form"), c = n => form.elements[n];
  const total = () => criteres.reduce((s, _, i) => s + +c("c" + i).value, 0);
  const montrer = () => { f.querySelector(".vente-prix").innerHTML = `${total()} points : Orlenne reçoit <b>${esc(trancheDe(v, total())[1])}</b>`; };
  const ageAuto = () => { const x = enfants.find(e => e.m.ref === c("qui").value); if (x.a !== null) c("c0").value = x.a >= 13 ? 0 : x.a >= 9 ? 1 : x.a >= 5 ? 2 : 3; };
  c("qui").addEventListener("change", () => { ageAuto(); montrer(); });
  form.querySelectorAll("[data-critere]").forEach(s => s.addEventListener("change", montrer));
  ageAuto(); montrer();
  form.addEventListener("submit", async e => {
    e.preventDefault(); const b = f.querySelector("#vente-ok"); b.disabled = true;
    const ref = c("qui").value, nom = enfants.find(x => x.m.ref === ref).m.nom, [, prix, pieces] = trancheDe(v, total());
    /* L'argent d'abord, caché aux joueurs ; si le départ ne passe pas, on le retire. */
    const argent = { nom: `Adoption : ${nom}`, titre: "Reçu par Dame Orlenne", description: prix, noteMJ: "", infos: [], ordre: 900, pieces, porteur: v.caisse, quantite: 1 };
    if (!await ecrirePrive(cleArgent(ref), argent)) { b.disabled = false; return; }
    if (await ecrireMembre(v.groupe, ref, m => ({ ...m, sortie: c("sortie").value.trim(), raison: c("raison").value.trim() }))) fini(f, `${nom} quitte le groupe. Orlenne reçoit ${prix}.`);
    else { await retirerPrive(cleArgent(ref)); composer(); b.disabled = false; }
  });
}
