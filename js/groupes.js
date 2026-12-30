/* ASTERRE — groupes.js · Onglet Groupes : création, état, membres avec dates d'entrée et de sortie, édition par le MJ. */
import { D, composer, ecrirePrive, publierBientot, rafraichir, retirerPrive } from "./direct.js?v=40";
import { champ, fenetre, fenetreDirect, jeton, zone } from "./edition.js?v=40";
import { S } from "./etat.js?v=40";
import { ouvrirPnj, pnj } from "./panneaux.js?v=40";
import { imagesDe } from "./seance.js?v=40";
import { montrerVue } from "./ui.js?v=40";
import { $, esc, toast } from "./utils.js?v=40";
import { cocheMJ, detailsHTML, visib } from "./visibilite.js?v=40";

export const cleMembre = (g, m) => `mbr-${g.id}-${m.ref || m.id || m.nom}`;
export const membreOuvert = (g, m) => visib(cleMembre(g, m), !m.mj);
const ficheOuverte = m => { const p = m.ref && pnj(m.ref); return !m.ref || (!!p && visib("pnj-" + p.id, !p.mjOnly)); };
/* Ce que reçoivent les joueurs : un groupe ouvert, avec ses membres connus. */
export function projGroupe(g, details) {
  return { id: g.id, nom: g.nom, icone: g.icone, type: g.type, resume: g.resume, cree: g.cree, actif: g.actif, fin: g.fin, details: details(g.details, "grp-det-" + g.id),
    membres: (g.membres || []).filter(m => ficheOuverte(m) && membreOuvert(g, m)).map(m => { const p = m.ref && pnj(m.ref); return { ref: m.ref, nom: p ? (p.joueurs || {}).nom || p.nom : m.nom, rang: m.rang, entree: m.entree, sortie: m.sortie, raison: m.raison, ancien: m.ancien, image: m.ref ? undefined : m.image }; }) };
}
/* Les groupes d'une personne, pour sa fiche. */
export const groupesDe = ref => (S.pays.codex.groupes || []).flatMap(g => (g.membres || []).filter(m => m.ref === ref).map(m => ({ g, m, cache: S.mj && !(visib("grp-" + g.id, false) && membreOuvert(g, m)) })));
export function allerGroupe(id) { S.groupes.ouvert = id; montrerVue("groupes"); }

const parti = m => !!(m.sortie || m.raison || m.ancien);
const etat = g => g.actif === true ? ["Actif", "oui"] : g.actif === false ? [g.fin ? `Dissous : ${g.fin}` : "Dissous", "non"] : S.mj ? ["État à préciser", "flou"] : ["", ""];
const badge = g => { const [t, c] = etat(g); return t ? `<span class="grp-etat ${c}">${esc(t)}</span>` : ""; };
const cree = g => g.cree ? `Créé : ${esc(g.cree)}` : S.mj ? "Création à préciser" : "";
const portrait = m => { const p = m.ref && pnj(m.ref), src = p ? (p.joueurs || {}).image || imagesDe(p)[0] : m.image; return `<span class="grp-visage">${esc((m.nom || "?")[0])}${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>`; };
export function renderGroupes() {
  const c = $("#groupes-contenu"), l = S.pays.codex.groupes || [], g = l.find(x => x.id === S.groupes.ouvert);
  c.innerHTML = g ? pageGroupe(g) : `<h2>Groupes</h2><div class="filet"></div>${S.mj ? `<button class="btn btn-ajout" data-grp-ed="">+ Créer un groupe</button>` : ""}
    ${l.length ? "" : `<p class="fell">Aucun groupe n'est encore connu.</p>`}
    <div class="grille-groupes">${[...l].sort((a, b) => (a.actif === false) - (b.actif === false)).map(x => { const mb = x.membres || [], ici = mb.filter(m => !parti(m)).length;
      return `<button class="carte-groupe ${S.mj && !visib("grp-" + x.id, false) ? "ferme" : ""}" data-grp="${esc(x.id)}"><span class="grp-tete"><span class="grp-icone">${x.icone || "⚑"}</span><span><b>${S.mj && !visib("grp-" + x.id, false) ? "🔒 " : ""}${esc(x.nom)}</b><small>${esc(x.type)}</small></span></span>
        <span class="grp-visages">${mb.slice(0, 6).map(portrait).join("")}${mb.length > 6 ? `<i>+${mb.length - 6}</i>` : ""}</span>
        <span class="grp-pied">${badge(x)}<small>${[cree(x), `${ici} membre${ici > 1 ? "s" : ""}${mb.length - ici ? `, ${mb.length - ici} parti${mb.length - ici > 1 ? "s" : ""}` : ""}`].filter(Boolean).join(" · ")}</small></span></button>`; }).join("")}</div>`;
  c.querySelectorAll("[data-grp]").forEach(b => b.addEventListener("click", () => { S.groupes.ouvert = b.dataset.grp; renderGroupes(); c.scrollTop = 0; }));
  const r = c.querySelector(".grp-retour"); if (r) r.addEventListener("click", () => { S.groupes.ouvert = null; renderGroupes(); });
  c.querySelectorAll("[data-ref]").forEach(b => b.addEventListener("click", () => ouvrirPnj(b.dataset.ref)));
  c.querySelectorAll("[data-grp-ed]").forEach(b => b.addEventListener("click", () => editerGroupe(b.dataset.grpEd)));
}
function pageGroupe(g) {
  const mb = g.membres || [], ici = mb.filter(m => !parti(m)), partis = mb.filter(parti), vide = t => S.mj ? `<em>${t}</em>` : "";
  const ligne = m => { const p = m.ref && pnj(m.ref), cache = S.mj && !(ficheOuverte(m) && membreOuvert(g, m));
    return `<li class="grp-membre ${cache ? "pt-cache" : ""}"><${p ? `button data-ref="${esc(m.ref)}"` : "div"} class="grp-qui">${portrait(m)}<span><b>${cache ? "🔒 " : ""}${esc(m.nom)}</b><small>${esc(m.rang || "")}</small></span></${p ? "button" : "div"}>
      <dl><div><dt>Entrée</dt><dd>${m.entree ? esc(m.entree) : vide("à préciser")}</dd></div>${parti(m) ? `<div><dt>Sortie</dt><dd>${m.sortie ? esc(m.sortie) : vide("à préciser")}</dd></div>${m.raison ? `<div class="grp-raison"><dt>Raison</dt><dd>${esc(m.raison)}</dd></div>` : ""}` : ""}</dl>
      ${S.mj ? cocheMJ(cleMembre(g, m), !m.mj, "Appartenance visible") + (ficheOuverte(m) ? "" : `<small class="note-mj">Fiche fermée : les joueurs ne le voient pas.</small>`) : ""}</li>`; };
  return `<button class="btn grp-retour">← Tous les groupes</button>
    <article class="grp-page"><div class="grp-entete"><span class="grp-icone">${g.icone || "⚑"}</span><div><small>${esc(g.type)}</small><h2>${esc(g.nom)}</h2><p>${badge(g)} ${cree(g)}</p></div>${S.mj ? `<button class="btn" data-grp-ed="${esc(g.id)}">✎ Modifier</button>` : ""}</div>
    ${S.mj ? cocheMJ("grp-" + g.id, false, "Groupe ouvert aux joueurs") : ""}
    ${g.resume ? `<p class="grp-resume">${esc(g.resume)}</p>` : ""}
    <h3>Membres <small>${ici.length}</small></h3>${ici.length ? `<ul class="grp-liste">${ici.map(ligne).join("")}</ul>` : `<p class="fell">Aucun membre connu.</p>`}
    ${partis.length ? `<h3>Partis <small>${partis.length}</small></h3><ul class="grp-liste partis">${partis.map(ligne).join("")}</ul>` : ""}
    ${g.details && g.details.length ? `<h3>À savoir</h3>${detailsHTML(g.details, "grp-det-" + g.id)}` : ""}</article>`;
}

/* ─────────────── Édition (MJ) ─────────────── */
const ligneM = m => `<fieldset class="ed-membre" data-m="${esc(JSON.stringify(m))}">
  <div>${champ("m-nom", "Nom", m.nom, 'list="ed-gens" autocomplete="off"')}${champ("m-rang", "Rang", m.rang)}</div>
  <div>${champ("m-entree", "Entrée", m.entree)}${champ("m-sortie", "Sortie", m.sortie)}${champ("m-raison", "Raison du départ", m.raison, 'list="ed-raisons" autocomplete="off"')}</div>
  <button type="button" class="btn" data-ote>Retirer de la liste</button></fieldset>`;
function editerGroupe(id) {
  if (!D.mjPret) return void fenetreDirect();
  const g = (S.pays.codex.groupes || []).find(x => x.id === id) || { membres: [], details: [], actif: true }, neuf = !id, cle = id || jeton(), gens = S.pays.codex.personnages;
  const f = fenetre(`<form><h2>${neuf ? "Créer un groupe" : "Modifier " + esc(g.nom)}</h2>
    ${champ("nom", "Nom", g.nom, "required")}${champ("type", "Type (guilde, gang, ordre…)", g.type)}${champ("icone", "Symbole", g.icone || "⚑", 'maxlength="4"')}${zone("resume", "Description", g.resume)}
    ${champ("cree", "Date de création", g.cree)}<label class="champ">État<select name="actif">${[["oui", "Actif", true], ["non", "Dissous", false], ["", "À préciser", undefined]].map(([v, t, x]) => `<option value="${v}" ${g.actif === x ? "selected" : ""}>${t}</option>`).join("")}</select></label>${champ("fin", "Date de fin, s'il est dissous", g.fin)}
    <h3>Membres</h3><p class="fell">Une sortie ou une raison remplie range la personne parmi les partis.</p>
    <datalist id="ed-gens">${gens.map(p => `<option value="${esc(p.nom)}">`).join("")}</datalist><datalist id="ed-raisons">${["Par choix", "Mort", "Exclu", "Libéré", "Disparu"].map(x => `<option value="${x}">`).join("")}</datalist>
    <div id="ed-membres">${(g.membres || []).map(ligneM).join("")}</div><button type="button" class="btn" id="ed-m-plus">+ Membre</button>
    <div class="add-row"><button class="btn" id="ed-ok">Enregistrer</button>${g.ajout ? `<button type="button" class="btn sceau-texte" id="ed-suppr">Supprimer</button>` : ""}<button type="button" class="btn" data-fermer>Annuler</button></div></form>`);
  f.querySelector("#ed-m-plus").addEventListener("click", () => { const z = f.querySelector("#ed-membres"); z.insertAdjacentHTML("beforeend", ligneM({ nom: "" })); z.lastElementChild.querySelector("input").focus(); });
  f.querySelector("#ed-membres").addEventListener("click", e => { if (e.target.closest("[data-ote]")) e.target.closest("fieldset").remove(); });
  const s = f.querySelector("#ed-suppr"); if (s) s.addEventListener("click", async () => { if (confirm(`Supprimer « ${g.nom} » définitivement ?`) && await retirerPrive("groupe:" + cle)) { S.groupes.ouvert = null; f.close(); composer(); rafraichir(); } });
  f.querySelector("form").addEventListener("submit", async e => {
    e.preventDefault(); const v = new FormData(e.target), t = k => (v.get(k) || "").trim(), b = f.querySelector("#ed-ok"); b.disabled = true;
    const membres = [...f.querySelectorAll(".ed-membre")].map(z => {
      const m = JSON.parse(z.dataset.m), nom = z.querySelector("[name=m-nom]").value.trim(); if (!nom) return null;
      if (nom !== m.nom) { const p = gens.find(x => x.nom.toLowerCase() === nom.toLowerCase()); delete m.ref; delete m.image; if (p) m.ref = p.id; else m.id = m.id || jeton(); m.nom = nom; }
      for (const k of ["rang", "entree", "sortie", "raison"]) { const x = z.querySelector(`[name=m-${k}]`).value.trim(); if (x) m[k] = x; else delete m[k]; }
      return m;
    }).filter(Boolean);
    const doc = { nom: t("nom"), type: t("type"), icone: t("icone"), resume: t("resume"), cree: t("cree"), actif: { oui: true, non: false }[v.get("actif")] ?? null, fin: t("fin"), membres, details: g.details || [], ajout: neuf || !!g.ajout };
    if (await ecrirePrive("groupe:" + cle, doc)) { S.groupes.ouvert = cle; composer(); publierBientot(); f.close(); rafraichir(); toast("Groupe enregistré."); } else b.disabled = false;
  });
}
