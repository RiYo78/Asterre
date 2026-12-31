/* ASTERRE — edition.js · Fenêtres du MJ : direct (connexion, liens, ouvertures), textes joueurs, personnages, lieux et objets ajoutés. */
import { D, PJS, ecrirePrive, ouvrirMJ, composer, publierBientot, rafraichir, retirerPrive, sauverEtat } from "./direct.js?v=49";
import { S } from "./etat.js?v=49";
import { instantApres, nbPieces, nomPorteur, stock } from "./objets.js?v=49";
import { MAX_BOURSE, PIECES } from "./regles.js?v=49";
import { fermerPanneau, NOMS_TYPES, pnj } from "./panneaux.js?v=49";
import { $, esc, toast } from "./utils.js?v=49";
import { cocheMJ, visib } from "./visibilite.js?v=49";

let dlg = null;
export function fenetre(html) {
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "fenetre"; document.body.append(dlg); dlg.addEventListener("click", e => { if (e.target.closest("[data-fermer]")) dlg.close(); }); }
  dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; return dlg;
}
export const champ = (n, l, v, a = "") => `<label class="champ">${l}<input name="${n}" value="${esc(v)}" ${a}></label>`;
export const zone = (n, l, v) => `<label class="champ">${l}<textarea name="${n}" rows="4">${esc(v)}</textarea></label>`;
const fermer = `<button type="button" class="btn" data-fermer>Fermer</button>`;

/* ── Le direct ── */
export async function fenetreDirect() {
  if (D.mode === "ferme") return void fenetre(`<h2>Le direct</h2><p>Le direct n'est pas encore branché sur ce site.</p>${fermer}`);
  if (!D.mjPret) {
    const f = fenetre(`<form><h2>Connecter le direct</h2><p>${D.mode === "essai" ? "Essai sur cet ordinateur : aucun mot de passe." : "Ton compte MJ Supabase. À faire une seule fois par appareil."}</p>
      ${D.mode === "essai" ? "" : champ("email", "Adresse e-mail", "", 'type="email" autocomplete="username" required') + champ("mdp", "Mot de passe", "", 'type="password" autocomplete="current-password" required')}
      <div class="add-row"><button class="btn">Se connecter</button><button type="button" class="btn" data-fermer>Plus tard</button></div></form>`);
    f.querySelector("form").addEventListener("submit", async e => {
      e.preventDefault(); const v = new FormData(e.target);
      try {
        await D.B.entrer(v.get("email"), v.get("mdp"));
        if (!(await ouvrirMJ())) throw new Error("ce compte n'est pas celui du MJ");
        rafraichir(true); fenetreDirect(); toast("● Le direct est ouvert.");
      } catch (err) { toast("⚠ " + err.message); }
    });
    return;
  }
  const pays = Object.entries(S.paysData);
  const f = fenetre(`<h2>● Le direct est ouvert</h2><p>Chaque coche « Visible pour les joueurs » agit tout de suite chez eux.</p>
    <h3>Liens des joueurs</h3><p class="fell">À envoyer une seule fois. La page se met ensuite à jour toute seule.</p>
    ${D.codes.map(c => champ("l-" + c.pj, PJS[c.pj] || c.pj, `${location.origin}${location.pathname}#joueur=${c.pj}&code=${c.code}`, 'readonly onfocus="this.select()"')).join("")}
    <h3>Ouvert aux joueurs</h3>
    ${pays.map(([id, d]) => cocheMJ("pays-" + id, false, `Carte : ${esc(d.nom)}`) + cocheMJ("noms-" + id, false, `Noms de régions, mers et îles : ${esc(d.nom)}`)).join("")}
    ${cocheMJ("onglet-meca", false, "Onglet Mécaniques")}
    <p class="fell">Les chapitres du Codex, les familles et les groupes s'ouvrent depuis leur propre page.</p>
    <div class="add-row"><button class="btn" id="imp-b">Importer un contenu de départ</button><input type="file" id="imp-f" accept="application/json" hidden><button class="btn" id="dir-sortir">Déconnecter</button>${fermer}</div>`);
  f.querySelector("#imp-b").addEventListener("click", () => f.querySelector("#imp-f").click());
  f.querySelector("#imp-f").addEventListener("change", e => importer(e.target.files[0]).catch(err => toast("⚠ " + err.message)));
  f.querySelector("#dir-sortir").addEventListener("click", async () => { await D.B.sortir(); D.mjPret = false; f.close(); rafraichir(); });
}
/* N'écrase jamais ce qui existe ; envoie les images au passage. */
async function importer(fichier) {
  const l = JSON.parse(await fichier.text()); let n = 0;
  for (const r of l) {
    toast(`Import : ${++n} sur ${l.length}`);
    if (r.id === "etat" && D.prive.has("etat")) { // on ajoute aux coches déjà faites, sans en défaire
      const e = D.prive.get("etat"), u = k => [...new Set([...(e[k] || []), ...(r.doc[k] || [])])];
      await D.B.ecrire("prive", [{ id: "etat", doc: { reveals: u("reveals").filter(x => !(e.masques || []).includes(x)), masques: u("masques").filter(x => !(e.reveals || []).includes(x)) } }]); continue;
    }
    if (D.prive.has(r.id)) continue;
    if (r.doc.image && r.doc.image.startsWith("data:")) r.doc.image = await D.B.envoyerImage(await (await fetch(r.doc.image)).blob());
    await D.B.ecrire("prive", [r]);
  }
  await ouvrirMJ(); rafraichir(true); dlg.close(); toast("Contenu de départ importé.");
}

/* Réduit la photo avant l'envoi : rapide à afficher, et sans ses données cachées (lieu, appareil). */
async function reduire(f, max = 1400) {
  const i = await createImageBitmap(f), k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement("canvas");
  c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, "image/jpeg", .86));
}
export const jeton = () => crypto.randomUUID().slice(0, 8);
const ligneInfo = (i, vu) => `<div class="ligne-info" data-iid="${esc(i.id)}"><input type="checkbox" aria-label="Visible pour les joueurs" ${vu ? "checked" : ""}><textarea rows="2" aria-label="Information">${esc(i.texte)}</textarea></div>`;

/* genre : "fiche" (personnage), "sl" (lieu dans une ville) ou "objet". */
export function editer(genre, cle, defauts = {}) {
  if (!D.mjPret) return fenetreDirect();
  const neuf = !cle; cle = cle || jeton();
  const id = `${genre}:${cle}`, p = genre === "fiche" && !neuf ? pnj(cle) : null, j = (p && p.joueurs) || {};
  const canon = p && !p.ajout, vVis = { fiche: "pnj-", sl: "sl-", objet: "obj-" }[genre] + cle, vInfo = { fiche: "det-", sl: "sld-", objet: "oi-" }[genre] + cle;
  const d = D.prive.get(id) || (canon ? { nom: p.nom, titre: p.titre, race: p.race, description: p.description } : { origine: "Drémora — Valmorne", ...defauts });
  const image = d.image || (canon ? j.image || p.portrait : "");
  // Une pièce se range dans un lieu de la même ville ; un lieu qui a déjà des pièces n'en devient pas une.
  const voisins = genre === "sl" ? (S.lieux[d.parent] || {}).lieuxNotables || [] : [], accueil = voisins.some(x => x.dans === cle) ? [] : voisins.filter(x => x.id !== cle && !x.dans);
  const titre = { fiche: "un personnage", sl: "un lieu", objet: "un objet" }[genre];
  const f = fenetre(`<form><h2>${neuf ? "Ajouter " + titre : "Modifier " + esc(d.nom)}</h2>
    ${canon ? `<p class="fell">Ceci est ce que lisent les joueurs. Ta fiche complète ne change pas.</p>` : ""}
    ${champ("nom", "Nom", d.nom, "required")}${champ("titre", "Sous-titre", d.titre)}
    ${genre === "fiche" ? champ("race", "Race (vide : rien d'affiché)", d.race) + champ("statut", "Statut (Vivant, Morte, Disparu…)", d.statut || (p && p.statut) || "") + (canon ? "" : champ("origine", "Origine", d.origine)) : ""}
    ${genre === "sl" ? `<label class="champ">Type<select name="type">${Object.entries(NOMS_TYPES).map(([k, n]) => `<option value="${k}" ${(d.type || "lieu-dit") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>` : ""}
    ${genre === "sl" && accueil.length ? `<label class="champ">Où se trouve-t-il ?<select name="dans"><option value="">Directement dans ${esc((S.lieux[d.parent] || {}).nom || "la ville")} (visible sur la carte)</option>${accueil.map(x => `<option value="${esc(x.id)}" ${d.dans === x.id ? "selected" : ""}>Une pièce de : ${esc(x.nom)}</option>`).join("")}</select></label>` : ""}
    ${genre === "objet" ? `<label class="champ">Qui le porte ?<select name="porteur">${neuf ? "" : `<option value="=" selected>Ne pas changer : ${esc(Object.entries(stock({ ...d, id: cle })).map(([k, n]) => nomPorteur(k) + (n > 1 ? ` × ${n}` : "")).join(", "))}</option>`}${[...Object.entries(PJS), ["groupe", "Le groupe"], ["", "Personne"]].map(([k, n]) => `<option value="${k}" ${neuf && (d.porteur || "") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>${champ("quantite", "Quantité", d.quantite || 1, 'type="number" min="1"')}
      <details class="ed-forme" ${nbPieces(d.pieces) ? "open" : ""}><summary>C'est une bourse</summary><p class="fell">Pièces dans chaque bourse, ${MAX_BOURSE} au plus en tout.</p>${PIECES.map(([k, n, v]) => champ("p-" + k, `Pièces ${n} (${v} €)`, (d.pieces || {})[k] || 0, `type="number" min="0" max="${MAX_BOURSE}" step="1"`)).join("")}</details>` : ""}
    ${zone("description", "Description lue par les joueurs", d.description)}
    ${image ? `<img class="ed-image" src="${esc(image)}" alt="" onerror="this.remove()">` : ""}
    <label class="champ">Image<input type="file" name="fichier" accept="image/*"></label>
    ${genre === "fiche" ? `<details class="ed-forme" ${d.forme ? "open" : ""}><summary>Forme garou</summary><p class="fell">Laisse vide si le personnage ne se transforme pas. Les joueurs ne voient cette image qu'une fois transformé.</p>
      ${champ("esprit", "Esprit, pour son jet de contrôle (sur 100)", (d.forme || {}).esprit || "", 'type="number" min="5" max="95"')}${d.forme && d.forme.image ? `<img class="ed-image" src="${esc(d.forme.image)}" alt="" onerror="this.remove()">` : ""}
      <label class="champ">Image de la forme garou<input type="file" name="fichierForme" accept="image/*"></label>
      <label class="champ">Image hors de contrôle (facultatif)<input type="file" name="fichierLibre" accept="image/*"></label></details>` : ""}
    ${genre === "fiche" ? `<h3>Caractère</h3><p class="fell">Un trait par ligne. Coché : les joueurs le lisent.</p>
    <div id="ed-car">${(d.caractere || (p && p.caractere) || []).map(i => ligneInfo(i, visib(`car-${cle}-${i.id}`, true))).join("")}</div><button type="button" class="btn" id="ed-plus-car">+ Trait de caractère</button>` : ""}
    <h3>Informations à révéler</h3><p class="fell">Coché : les joueurs la lisent. Décoché : toi seul.</p>
    <div id="ed-infos">${(d.infos || []).map(i => ligneInfo(i, visib(`${vInfo}-${i.id}`, false))).join("")}</div>
    <button type="button" class="btn" id="ed-plus">+ Information</button>
    ${zone("noteMJ", "Note du MJ, jamais montrée", d.noteMJ)}
    <label class="coche-mj"><input type="checkbox" name="visible" ${!neuf && visib(vVis, genre === "sl") ? "checked" : ""}> Visible pour les joueurs</label>
    <div class="add-row"><button class="btn" id="ed-ok">Enregistrer</button>${neuf || canon ? "" : `<button type="button" class="btn sceau-texte" id="ed-suppr">Supprimer</button>`}<button type="button" class="btn" data-fermer>Annuler</button></div></form>`);
  for (const [bt, zn] of [["#ed-plus", "#ed-infos"], ["#ed-plus-car", "#ed-car"]]) { const b = f.querySelector(bt), z = f.querySelector(zn); if (b) b.addEventListener("click", () => { z.insertAdjacentHTML("beforeend", ligneInfo({ id: jeton(), texte: "" }, false)); z.lastElementChild.querySelector("textarea").focus(); }); }
  const suppr = f.querySelector("#ed-suppr");
  if (suppr) suppr.addEventListener("click", async () => { if (confirm(`Supprimer « ${d.nom} » définitivement ?`) && await retirerPrive(id)) { f.close(); fermerPanneau(); composer(); rafraichir(genre === "sl"); } });
  f.querySelector("form").addEventListener("submit", async e => {
    e.preventDefault(); const v = new FormData(e.target), b = f.querySelector("#ed-ok"); b.disabled = true; b.textContent = "Enregistrement…";
    try {
      const doc = { ...d };
      if (genre === "objet") {
        const pieces = Object.fromEntries(PIECES.map(([k]) => [k, Math.max(0, Math.trunc(+v.get("p-" + k)) || 0)]).filter(x => x[1]));
        if (nbPieces(pieces) > MAX_BOURSE) throw new Error(`une bourse tient ${MAX_BOURSE} pièces au plus`);
        if (nbPieces(pieces)) doc.pieces = pieces; else delete doc.pieces;
        if (v.get("porteur") === "=") v.delete("porteur"); else if (!neuf) { doc.depuis = instantApres({ ...d, id: cle }); delete doc.dons; } // le MJ redonne tout : les dons d'avant ne comptent plus
      }
      for (const k of ["nom", "titre", "race", "statut", "origine", "type", "dans", "porteur", "description", "noteMJ"]) if (v.has(k)) doc[k] = v.get(k).trim();
      if (v.has("quantite")) doc.quantite = Math.max(1, +v.get("quantite") || 1);
      if (v.get("fichier") && v.get("fichier").size) doc.image = await D.B.envoyerImage(await reduire(v.get("fichier")));
      if (genre === "fiche") {
        const ff = v.get("fichierForme"), forme = { ...(d.forme || {}), esprit: +v.get("esprit") || 0 };
        if (ff && ff.size) forme.image = await D.B.envoyerImage(await reduire(ff));
        const fl = v.get("fichierLibre"); if (fl && fl.size) forme.imageLibre = await D.B.envoyerImage(await reduire(fl));
        if (forme.image || forme.imageLibre || forme.esprit) doc.forme = forme; else delete doc.forme;
      }
      const lire = zn => { const l = [], vus = {}; f.querySelectorAll(`${zn} .ligne-info`).forEach(z => { const t = z.querySelector("textarea").value.trim(); if (t) { l.push({ id: z.dataset.iid, texte: t }); vus[z.dataset.iid] = z.querySelector("input").checked; } }); return [l, vus]; };
      const [infos, vus] = lire("#ed-infos"), [traits, vusCar] = lire("#ed-car"); doc.infos = infos; if (genre === "fiche") doc.caractere = traits;
      // Les coches d'abord en mémoire : rien ne part chez les joueurs avant l'enregistrement complet.
      const regle = (k, vu, def) => { S.reveals.delete(k); S.masques.delete(k); if (vu && !def) S.reveals.add(k); if (!vu && def) S.masques.add(k); };
      if (!(await ecrirePrive(id, doc))) throw new Error("rien n'a été changé");
      regle(vVis, !!v.get("visible"), genre === "sl"); for (const i in vus) regle(`${vInfo}-${i}`, vus[i], false); for (const i in vusCar) regle(`car-${cle}-${i}`, vusCar[i], true);
      if (!(await sauverEtat())) throw new Error("la visibilité n'est pas enregistrée");
      composer(); publierBientot(); f.close(); rafraichir(genre === "sl"); toast("Enregistré.");
    } catch (err) { toast("⚠ " + err.message); b.disabled = false; b.textContent = "Enregistrer"; }
  });
}
export function boutonModifier(genre, cle) { return S.mj ? `<button class="chip chip-edit" data-editer="${genre}|${esc(cle)}">✎ Modifier</button>` : ""; }
export function boutonAjouter(genre, texte, defauts) { return S.mj ? `<button class="btn btn-ajout" data-editer="${genre}|" data-defauts="${esc(JSON.stringify(defauts || {}))}">+ ${texte}</button>` : ""; }
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("[data-editer]"); if (!b || !S.mj) return;
  const [g, c] = b.dataset.editer.split("|"); editer(g, c, b.dataset.defauts ? JSON.parse(b.dataset.defauts) : {});
});
