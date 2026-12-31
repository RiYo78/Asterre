/* ASTERRE — fiche.js · Fiche de personnage : aptitudes, cœurs, invocations, compétences, savoirs, entraînement et leurs jets. Règles : regles.js. */
import { CARNETS } from "./calendrier.js?v=48";
import { D, ecrirePrive, peutEditer } from "./direct.js?v=48";
import { catalogue, changerDossier, competencesDe, dossier } from "./dossier.js?v=48";
import { COULEUR_DEFAUT, brancherCouleurDe, htmlCouleurDe, roulerDes } from "./des3d.js?v=48";
import { champ, fenetre, fenetreDirect, jeton, zone } from "./edition.js?v=48";
import { S } from "./etat.js?v=48";
import { ficheJ, renderSousJoueur, sauveFiches } from "./joueur.js?v=48";
import { ouvrirLieu, ouvrirPnj, pnj } from "./panneaux.js?v=48";
import { COEURS, DIFFICULTES, GAINS, MAITRISE, RANGS, RUBRIQUES, SCORE_SAVOIR, SEUILS, THEMES, TYPES_COMP, aptitude, aptitudesDe, bonusCoeurs, borner, categorie, rangSavoir, jetHeures, rangTranche, scoreEcart, scoreSavoir, tranche, verdict } from "./regles.js?v=48";
import { changerCouleurDe, couleurDe, jetD100, monPJ, noterVerdict } from "./seance.js?v=48";
import { montrerVue } from "./ui.js?v=48";
import { esc, toast } from "./utils.js?v=48";
import { visib } from "./visibilite.js?v=48";

const pj = () => S.joueur.perso, fiche = () => ficheJ(pj());
/* Hors ligne, chacun essaie sur son appareil ; en direct, seulement sa fiche. */
const modifiable = () => !D.B || peutEditer(pj());
const nb = n => String(n).replace(".", ",");
const signe = n => n > 0 ? "+" + n : "" + n;
const $$ = (z, s, ev, f) => z.querySelectorAll(s).forEach(b => b.addEventListener(ev, e => f(b, e)));
const enregistrer = () => { sauveFiches(); renderSousJoueur(); };
/* Écrit dans le dossier (MJ seulement) puis redessine. */
async function auDossier(f, msg) { if (!D.mjPret) return fenetreDirect(); if (await changerDossier(pj(), f)) { if (msg) toast(msg); renderSousJoueur(); return true; } }

/* ── Âge et date de jeu ── */
const epoqueDe = id => (CARNETS[id] || ["", +(pnj(id) || {}).naissance >= 450 ? "525" : "305"])[1];
const jourDeJeu = () => ((S.cal || {}).dates || {})[epoqueDe(pj())] || null;
const cleJour = d => d ? `${d.an}-${d.m}-${d.j}` : null;
const anDeJeu = () => +((jourDeJeu() || {}).an || epoqueDe(pj()));
export function ageDe(id) {
  const n = parseInt((pnj(id) || {}).naissance, 10), d = dossier(id);
  return { vrai: isNaN(n) ? null : anDeJeu() - n, corps: d && d.ageCorps ? +d.ageCorps : isNaN(n) ? 18 : anDeJeu() - n };
}
const age = () => ageDe(pj()).corps;
export const valeur = (f, id) => Math.min(100, ((f.apt || {})[id] || 0) + ((f.aptGain || {})[id] || 0));

const pleins = () => ((dossier(pj()) || {}).coeurs || []).filter(c => c.plein).length;
const coeursPour = id => bonusCoeurs(id, pleins(), age());
/* Compétences de physique, de combat ou de l'esprit qui aident cette aptitude, la meilleure d'abord. */
const aides = id => competencesDe(pj()).filter(c => c.maitrise && c.apt === id && c.niveau > 0).sort((a, b) => b.niveau - a.niveau);

/* ═══════════════ Fenêtre de jet ═══════════════ */
/* score(v) rend un nombre, ou null si l'action est impossible ; v = valeurs du formulaire. */
function fenetreJet({ titre, note, choix, score, apres, public: nomPublic = () => titre }) {
  const f = fiche(), qui = pj(), liste = l => (l || []).map(esc).join(", ");
  const w = fenetre(`<form class="jet"><h2>${esc(titre)}</h2>${note ? `<p class="fell">${note}</p>` : ""}${choix}
    ${(f.philies || []).length ? `<label class="coche-mj"><input type="checkbox" name="philie"> Philie en jeu : ${liste(f.philies)}</label>` : ""}
    ${(f.phobies || []).length ? `<label class="coche-mj"><input type="checkbox" name="phobie"> Phobie en jeu : ${liste(f.phobies)}</label>` : ""}
    <p class="jet-score" aria-live="polite"></p>
    <div class="jet-des"></div><div class="jet-resultat" aria-live="assertive"></div>${S.mj ? "" : `<div class="jet-couleur"></div>`}
    <div class="add-row"><button class="btn" id="jet-ok">🎲 Lancer le d100</button><button type="button" class="btn" data-fermer>Fermer</button></div></form>`);
  const form = w.querySelector("form"), lu = () => Object.fromEntries(new FormData(form)), z = form.querySelector(".jet-score"), ok = form.querySelector("#jet-ok");
  const maj = () => { const s = score(lu()); ok.disabled = s === null; z.innerHTML = s === null ? "Impossible à ce rang." : `Il faut faire <b>${s}</b> ou moins.`; };
  form.addEventListener("input", maj); maj();
  const zoneDes = form.querySelector(".jet-des"), zc = form.querySelector(".jet-couleur"), teinte = () => S.mj ? COULEUR_DEFAUT : couleurDe(monPJ()); let sorti = null;
  const palette = () => { if (!zc) return; zc.innerHTML = htmlCouleurDe(teinte()); brancherCouleurDe(zc, c => { changerCouleurDe(c); palette(); if (sorti && !ok.disabled) roulerDes(zoneDes, { faces: 100, jets: [sorti], couleur: c }); }); }; palette();
  form.addEventListener("submit", async e => {
    e.preventDefault(); const v = lu(), s = score(v); if (s === null) return;
    const res = form.querySelector(".jet-resultat"); ok.disabled = true; res.innerHTML = ""; zoneDes.innerHTML = "";
    const de = await jetD100(); if (de === null) { ok.disabled = false; return; }
    const r = verdict(de, s, v.philie, v.phobie); noterVerdict(qui, { nom: nomPublic(form), score: s, ok: r.ok, texte: r.texte });
    sorti = de; await roulerDes(zoneDes, { faces: 100, jets: [de], couleur: teinte(), anime: true }); ok.disabled = false;
    res.innerHTML = `<b class="${r.ok ? "jet-oui" : "jet-non"}">${de}</b><span>${r.texte}</span>`;
    if (apres) apres(r);
  });
}
const boutons = (nom, l, def) => `<div class="jet-choix">${l.map(([t, v]) => `<label><input type="radio" name="${nom}" value="${v}" ${v === def ? "checked" : ""}><span>${esc(t)}</span></label>`).join("")}</div>`;
const difficulte = `<p>Difficulté, annoncée par le MJ</p>${boutons("diff", DIFFICULTES.map(([n, v]) => [v ? `${n} ${signe(v)}` : n, v]), 0)}`;
const autreBonus = () => champ("plus", "Autre bonus ou malus, si le MJ en donne un", 0, 'type="number" step="1"');
function jetAptitude(id, compId) {
  const f = fiche(), a = aptitude(id), v0 = valeur(f, id), l = aides(id), cb = coeursPour(id), choisie = compId === undefined ? (l[0] || {}).id : compId;
  fenetreJet({
    titre: a.nom, public: w => { const c = w.elements.comp && l.find(x => x.id === w.elements.comp.selectedOptions[0].dataset.c); return a.nom + (c ? `, ${c.nom}` : ""); }, note: `Aptitude : ${v0}${cb ? `. Cœurs : ${signe(cb)}` : ""}`,
    choix: difficulte + (l.length ? `<label class="champ">Compétence utilisée<select name="comp"><option value="0">Aucune</option>${l.map(c => `<option value="${MAITRISE[c.niveau]}" data-c="${esc(c.id)}" ${c.id === choisie ? "selected" : ""}>${esc(c.nom)}, ${RANGS[c.niveau]} +${MAITRISE[c.niveau]}</option>`).join("")}</select></label>` : "")
      + autreBonus(),
    score: v => borner(v0 + cb + +v.diff + +(v.comp || 0) + (+v.plus || 0))
  });
}
function jetCompetence(c) {
  if (c.maitrise && c.apt) return jetAptitude(c.apt, c.id);
  fenetreJet({ titre: c.nom, note: c.niveau ? `Rang : ${RANGS[c.niveau]}` : "Pas encore de rang", choix: `<p>Rang de l'action tentée</p>${boutons("action", RANGS.slice(1).map((r, i) => [r, i + 1]), Math.max(1, c.niveau))}${autreBonus()}`, score: v => { const s = scoreEcart(c.niveau, +v.action); return s === null ? null : borner(s + (+v.plus || 0)); } });
}
const jetSavoir = (nom, rang) => fenetreJet({ titre: nom, public: () => "Un savoir", note: rang ? `Rang : ${RANGS[rang]}, score ${SCORE_SAVOIR[rang]}` : `Sans ce savoir, le score est de ${SCORE_SAVOIR[0]}.`, choix: difficulte + autreBonus(), score: v => scoreSavoir(rang, +v.diff, +v.plus || 0) });

/* Depuis la Table de Séance : tous les jets de la fiche, dans une seule fenêtre. */
export function choisirJet(id) {
  S.joueur.perso = id; const f = fiche(), a = age(), pret = f.aptOk === rangTranche(a), comps = competencesDe(id).filter(c => (!S.mj || c.vue) && !c.invocation), sav = (dossier(id).savoirs || []).filter(s => !S.mj || s.vu);
  const puces = (l, t) => l.length ? `<h3>${t}</h3><div class="choix-jets">${l.join("")}</div>` : "", b = (k, x, nom, n) => `<button type="button" class="chip" data-${k}="${esc(x)}">${esc(nom)}${n !== "" ? ` <b>${n}</b>` : ""}</button>`;
  const w = fenetre(`<form><h2>🎲 Quel jet ?</h2>${puces(comps.map(c => b("jc", c.id, c.nom, c.niveau ? RANGS[c.niveau] : "")), "Compétences")}
    ${pret ? puces(RUBRIQUES.flatMap(r => aptitudesDe(r, a)).map(x => b("ja", x.id, x.nom, valeur(f, x.id))), "Aptitudes") : `<p class="fell">Les aptitudes ne sont pas encore réparties, dans l'onglet Joueur.</p>`}
    ${puces(sav.map(s => b("js", s.id, s.nom, SCORE_SAVOIR[rangSavoir(s)])), "Savoirs")}<div class="add-row"><button type="button" class="btn" data-fermer>Fermer</button></div></form>`);
  $$(w, "[data-jc]", "click", x => jetCompetence(comps.find(c => c.id === x.dataset.jc))); $$(w, "[data-ja]", "click", x => jetAptitude(x.dataset.ja)); $$(w, "[data-js]", "click", x => { const s = sav.find(y => y.id === x.dataset.js); jetSavoir(s.nom, rangSavoir(s)); });
}

/* ═══════════════ Onglet Fiche ═══════════════ */
export function htmlAptitudes() {
  const f = fiche(), a = age(), rt = rangTranche(a), t = tranche(a), fixe = f.aptOk === rt, edit = modifiable() && !fixe;
  const carte = r => {
    const l = aptitudesDe(r, a), pris = l.reduce((s, x) => s + ((f.apt || {})[x.id] || 0), 0), reste = t.points - pris;
    return `<section class="carte-outil rubrique" data-rub="${r.id}" style="--c:${r.couleur}"><h4>${r.nom}${fixe ? "" : `<small class="reste ${reste ? "" : "ok"}">${reste ? `${reste} à répartir` : "Complet"}</small>`}</h4>
      ${l.map(x => { const v = valeur(f, x.id), g = (f.aptGain || {})[x.id] || 0, b = (f.apt || {})[x.id] || 0, plus = [coeursPour(x.id) ? `${signe(coeursPour(x.id))} cœurs` : "", ...aides(x.id).map(c => `${signe(MAITRISE[c.niveau])} ${c.nom}`)].filter(Boolean); return `
        <div class="apt"><details><summary>${x.nom}${plus.length ? `<small class="apt-bonus">${plus.map(esc).join(" · ")}</small>` : ""}</summary><p>${esc(x.texte)}${x.exemple ? ` <i>Par exemple : ${esc(x.exemple.toLowerCase())}</i>` : ""}</p>${g ? `<p class="fell">Dont ${signe(g)} gagné en jeu.</p>` : ""}</details>
          <output>${v}</output>
          ${edit ? `<input type="range" min="0" max="${t.max}" value="${b}" data-apt="${x.id}" aria-label="${x.nom}">` : `<div class="barre"><div class="barre-f" style="width:${v}%"></div></div>`}
          ${modifiable() && fixe ? `<button class="chip" data-jet-apt="${x.id}">🎲 Jet</button>` : ""}${S.mj && D.mjPret && fixe ? `<button class="mini-pm" data-gain="${x.id}" data-d="-1" aria-label="${x.nom} moins 1">−</button><button class="mini-pm" data-gain="${x.id}" data-d="1" aria-label="${x.nom} plus 1">+</button>` : ""}</div>`; }).join("")}</section>`;
  };
  return `<div class="apt-tete"><h3>Aptitudes</h3><p>${fixe ? `${t.nom}. Touche une aptitude pour savoir à quoi elle sert.` : `${t.nom} : ${t.points} points à répartir dans chaque rubrique, ${t.max} au plus par aptitude.`}</p>
      ${edit ? `<button class="btn" id="apt-ok">Valider ma répartition</button>` : ""}${S.mj && D.mjPret && fixe ? `<button class="chip" id="apt-rouvrir">Rouvrir la répartition</button>` : ""}</div>
    <div class="rubriques">${RUBRIQUES.map(carte).join("")}</div>`;
}
export function brancherAptitudes(z) {
  const f = fiche(), a = age(), t = tranche(a), rt = rangTranche(a);
  $$(z, "[data-apt]", "input", b => {
    const id = b.dataset.apt, r = RUBRIQUES.find(x => x.apts.some(y => y.id === id)), autres = aptitudesDe(r, a).filter(x => x.id !== id).reduce((s, x) => s + ((f.apt || {})[x.id] || 0), 0);
    const v = Math.max(((f.aptMin || {})[id] || 0), Math.min(+b.value, t.max, t.points - autres)); b.value = v; f.apt = { ...f.apt, [id]: v };
    b.closest(".apt").querySelector("output").textContent = valeur(f, id);
    const p = b.closest(".rubrique").querySelector(".reste"), n = t.points - autres - v; p.textContent = n ? `${n} à répartir` : "Complet"; p.classList.toggle("ok", !n);
  });
  $$(z, "[data-apt]", "change", () => sauveFiches());
  $$(z, "#apt-ok", "click", () => {
    const manque = RUBRIQUES.filter(r => aptitudesDe(r, a).reduce((s, x) => s + ((f.apt || {})[x.id] || 0), 0) !== t.points).map(r => r.nom);
    if (manque.length) return toast("Il reste des points : " + manque.join(", "));
    f.aptOk = rt; f.aptMin = { ...f.apt }; enregistrer(); toast("Répartition enregistrée.");
  });
  $$(z, "#apt-rouvrir", "click", () => { f.aptOk = null; f.aptMin = {}; enregistrer(); });
  $$(z, "[data-jet-apt]", "click", b => jetAptitude(b.dataset.jetApt));
  $$(z, "[data-gain]", "click", b => { const id = b.dataset.gain, v = ((f.aptGain || {})[id] || 0) + +b.dataset.d; f.aptGain = { ...f.aptGain, [id]: Math.max(-((f.apt || {})[id] || 0), v) }; enregistrer(); });
}
/* ── Cœurs ── */
export function htmlCoeurs() {
  const d = dossier(pj()); if (!d || !d.coeurs) return "";
  const n = d.coeurs.filter(c => c.plein).length;
  return `<div class="carte-outil coeurs-carte"><h4>Cœurs</h4><p>${n} sur ${d.coeurs.length}${n > 1 ? `, endurance multipliée par ${["", "", "deux", "trois", "quatre", "cinq"][n] || n}` : ""}.${coeursPour(COEURS.apts[0]) ? ` Aux jets de ${COEURS.apts.map(x => aptitude(x).nom).join(", ").replace(/, ([^,]*)$/, " et $1")} : ${signe(coeursPour(COEURS.apts[0]))}.` : ""}</p>
    <div class="coeurs">${d.coeurs.map((c, i) => `<${S.mj ? `button data-coeur="${i}"` : "div"} class="coeur ${c.plein ? "" : "vide"}"><img src="images/fiche/coeur.jpg" alt="${c.plein ? "Cœur plein" : "Cœur vide"}">
      <b>${c.plein ? (c.sien ? "Le sien" : esc(c.nom || "Inconnu")) : "Vide"}</b>${c.plein ? `<small>Magie : ${esc(c.magie || "inconnue")}</small>` : ""}</${S.mj ? "button" : "div"}>`).join("")}</div></div>`;
}
function editerCoeur(i) {
  if (!D.mjPret) return fenetreDirect();
  const c = dossier(pj()).coeurs[i], w = fenetre(`<form><h2>Cœur ${i + 1}</h2><p class="fell">Le joueur lit ces lignes. Vide : « inconnu ».</p>
    <label class="coche-mj"><input type="checkbox" name="plein" ${c.plein ? "checked" : ""}> Cœur plein</label><label class="coche-mj"><input type="checkbox" name="sien" ${c.sien ? "checked" : ""}> C'est son propre cœur</label>
    ${champ("nom", "À qui il était", c.nom || "")}${champ("magie", "Magie", c.magie || "")}
    <div class="add-row"><button class="btn">Enregistrer</button><button type="button" class="btn" data-fermer>Annuler</button></div></form>`);
  w.querySelector("form").addEventListener("submit", async e => { e.preventDefault(); const v = new FormData(e.target);
    if (await auDossier(x => { x.coeurs[i] = { plein: v.has("plein"), sien: v.has("sien"), nom: v.get("nom").trim(), magie: v.get("magie").trim() }; }, "Cœur enregistré.")) w.close(); });
}
/* ── Bouh et les goules ── */
let vientDapparaitre = null; // l'animation ne joue qu'à l'invocation, pas à chaque redessin
const invocations = () => competencesDe(pj()).filter(c => c.invocation && (!S.mj || c.vue));
/* État d'une invocation : null, "calme" ou "libre". « terrain » est ce que toute la table voit : les compétences, elles, restent privées. */
export function poserInvocation(id, c, e) {
  const f = ficheJ(id), i = c.invocation || c;
  f.invoque = { ...f.invoque, [c.id]: e };
  f.terrain = [...(f.terrain || []).filter(t => t.id !== c.id), ...(e ? [{ id: c.id, nom: i.nom, images: i.images, duree: i.duree, controle: !!i.jet, libre: e === "libre" }] : [])];
  sauveFiches(id);
}
/* Boutons du MJ, sur la fiche et sur la table : il décide sans jet ni rang. */
export const boutonsInvocationMJ = (cle, e, controle) => (e ? [["", "Renvoyer"], ...(controle ? [e === "libre" ? ["calme", "Sous contrôle"] : ["libre", "Hors de contrôle"]] : [])]
  : controle ? [["calme", "Invoquer, sous contrôle"], ["libre", "Invoquer, hors de contrôle"]] : [["calme", "Invoquer"]]).map(([v, t]) => `<button class="chip" data-inv-mj="${esc(cle)}|${v}">${t}</button>`).join("");
export const dureeHTML = i => i.duree ? `<p>Temps en jeu : ${esc(i.duree)}.</p>` : "";
export function htmlInvocations() {
  const l = invocations(), f = fiche(); if (!l.length) return "";
  return `<div class="invocations">${l.map(c => { const e = (f.invoque || {})[c.id], i = c.invocation, su = c.niveau > 0; return `<section class="carte-outil invocation ${e ? "la" : ""} ${e === "libre" ? "libre" : ""}"><h4>${esc(i.nom)}</h4>
    ${e ? `<div class="inv-images ${vientDapparaitre === c.id ? "arrive" : ""}">${i.images.map(s => `<img src="${esc(s)}" alt="${esc(i.nom)}">`).join("")}</div>${e === "libre" ? `<p class="inv-alerte">Hors de contrôle.</p>` : ""}${dureeHTML(i)}` : `<p class="fell">Pas là pour l'instant.</p>`}
    ${!modifiable() ? "" : S.mj ? `<div class="add-row mj-actions">${boutonsInvocationMJ(c.id, e, i.jet)}</div>${su ? "" : `<p class="fell">Bloqué pour le joueur tant que Novice n'est pas validé, dans Compétences.</p>`}`
      : `<button class="btn" data-inv-id="${esc(c.id)}" ${su ? "" : "disabled"}>${su ? "" : "🔒 "}${e ? "Renvoyer" : "Invoquer"}</button>${su ? "" : `<p class="fell">Tu ne sais pas encore le faire. Il faut t'entraîner et devenir Novice.</p>`}`}</section>`; }).join("")}</div>`;
}
export function brancherPouvoirs(z) {
  vientDapparaitre = null;
  $$(z, "[data-coeur]", "click", b => editerCoeur(+b.dataset.coeur));
  const pose = (c, e) => { vientDapparaitre = e && !(fiche().invoque || {})[c.id] ? c.id : null; poserInvocation(pj(), c, e); renderSousJoueur(); };
  $$(z, "[data-inv-mj]", "click", b => { const [id, e] = b.dataset.invMj.split("|"); pose(invocations().find(x => x.id === id), e || null); });
  $$(z, "[data-inv-id]", "click", b => {
    const c = invocations().find(x => x.id === b.dataset.invId); if (!c.niveau) return;
    if ((fiche().invoque || {})[c.id]) return pose(c, null);
    if (!c.invocation.jet) return pose(c, "calme");
    fenetreJet({ titre: `Invoquer : ${c.invocation.nom}`, note: "Si le jet est raté, elles sortent quand même, mais sans contrôle.", choix: "", score: () => scoreEcart(c.niveau, 1), apres: r => pose(c, r.ok ? "calme" : "libre") });
  });
}
/* ── Philies et phobies ── */
export function htmlPhilies() {
  const f = fiche(), bloc = (k, nom, regle) => `<div><b>${nom}</b> <small class="fell">${regle}</small><div>${(f[k] || []).map((x, i) => `<span class="etat-chip etat-${k}">${esc(x)}${modifiable() ? ` <button data-retirer="${k}|${i}" aria-label="Retirer ${esc(x)}">✕</button>` : ""}</span>`).join("") || `<span class="fell">Rien pour l'instant.</span>`}</div>
    ${modifiable() ? `<div class="add-row"><input data-ajout="${k}" placeholder="Ajouter…" aria-label="Ajouter : ${nom}"><button class="btn" data-ajouter="${k}">+</button></div>` : ""}</div>`;
  return `<div class="carte-outil"><h4>Philies et phobies</h4><div class="j-cols" style="margin:0">${bloc("philies", "Philies", "réussite critique jusqu'à 15")}${bloc("phobies", "Phobies", "échec critique dès 86")}</div></div>`;
}
export function brancherPhilies(z) {
  const f = fiche();
  $$(z, "[data-retirer]", "click", b => { const [k, i] = b.dataset.retirer.split("|"); f[k] = f[k].filter((x, j) => j !== +i); enregistrer(); });
  $$(z, "[data-ajouter]", "click", b => { const k = b.dataset.ajouter, v = z.querySelector(`[data-ajout="${k}"]`).value.trim(); if (v) { f[k] = [...(f[k] || []), v]; enregistrer(); } });
}

/* ═══════════════ Onglet Compétences ═══════════════ */
const heures = id => (fiche().compH || {})[id] || 0;
const badgeRang = c => `<span class="rang rang-${c.niveau}">${c.rang ? esc(c.paliers[c.rang - 1].nom) : "Pas de rang"}</span>`;
const parLignes = t => esc(t).split(/\n+/).map(x => `<p>${x.replace(/^([^:]{3,60}) : /, "<b>$1</b> : ")}</p>`).join("");
function paliersHTML(c) {
  const ouverts = S.mj ? c.ouverts : c.paliers.length;
  return `<ol class="paliers">${c.paliers.map((p, i) => { const ferme = S.mj ? i >= ouverts : p.ferme; return `<li class="${i < c.rang ? "acquis" : ""} ${ferme && S.mj ? "pt-cache" : ""}"><b>${esc(p.nom)}</b>${p.h && !(ferme && !S.mj) ? ` <small>${p.h} h${i ? " de plus" : ""}</small>` : ""}${i < c.rang ? " <small>✓ acquis</small>" : ""}
    ${ferme && !S.mj ? "<p>???</p>" : `${p.debloque ? parLignes(p.debloque) : "<p>???</p>"}${p.objectif ? `<p class="fell">Pour y arriver : ${esc(p.objectif)}</p>` : ""}${p.technique ? `<p class="fell">Technique : ${esc(p.technique)}</p>` : ""}${S.mj && p.noteMJ ? `<p class="note-mj">${esc(p.noteMJ)}</p>` : ""}`}</li>`; }).join("")}</ol>`;
}
function condition(c, p) { const r = RANGS.indexOf(p.nom.split(" ")[0]); return c.autonome ? "" : r === 4 ? " Il faut un défi ou une quête." : r >= 2 || c.prof ? " Il faut un professeur d'au moins ce rang." : ""; }
function carteCompetence(c) {
  const suiv = c.paliers[c.rang], h = heures(c.id), vu = suiv && (S.mj || !suiv.ferme);
  const barre = suiv ? (vu && suiv.h ? `<div class="barre"><div class="barre-f" style="width:${Math.min(100, h / suiv.h * 100)}%;background:var(--or)"></div></div><small>${nb(h)} h sur ${suiv.h} pour ${esc(suiv.nom)}.${condition(c, suiv)}${h >= suiv.h && !S.mj ? " <b>Le MJ peut valider.</b>" : ""}</small>` : h ? `<small>${nb(h)} h d'entraînement.</small>` : "") : "";
  const mj = S.mj && D.mjPret ? `<div class="add-row mj-actions">
      ${c.ouverts < c.paliers.length ? `<button class="chip" data-comp="${c.id}|derouler">Dérouler ${esc(c.paliers[c.ouverts].nom)}</button>` : ""}${c.ouverts ? `<button class="chip" data-comp="${c.id}|refermer">Refermer ${esc(c.paliers[c.ouverts - 1].nom)}</button>` : ""}
      ${suiv ? `<button class="chip ${suiv.h && h >= suiv.h ? "chip-active" : ""}" data-comp="${c.id}|valider">Valider ${esc(suiv.nom)}</button>` : ""}${c.rang ? `<button class="chip" data-comp="${c.id}|baisser">Retirer un rang</button>` : ""}
      <button class="chip" data-comp="${c.id}|modifier">✎ Modifier</button><button class="chip" data-comp="${c.id}|cacher">Cacher au joueur</button></div>` : "";
  return `<details class="carte-outil comp" data-det="c-${esc(c.id)}"><summary><b>${esc(c.nom)}</b>${badgeRang(c)}</summary>${c.description ? `<p>${esc(c.description)}</p>` : ""}${barre}${mj}${paliersHTML(c)}</details>
    ${modifiable() && !c.invocation ? `<button class="chip comp-jet" data-jet-comp="${esc(c.id)}">🎲 Jet</button>` : ""}`;
}
export function htmlCompetences() {
  const l = competencesDe(pj()), ouvertes = l.filter(c => !S.mj || c.vue), autres = S.mj ? l.filter(c => !c.vue) : [];
  const groupes = (x, f) => Object.entries(TYPES_COMP).map(([k, n]) => { const g = x.filter(c => c.type === k); return g.length ? f(n, g) : ""; }).join("");
  return `${S.mj ? `<p class="fell">Le joueur ne voit que les compétences ouvertes, et seulement les paliers déroulés.</p>` : ""}
    ${ouvertes.length ? groupes(ouvertes, (n, g) => `<h3>${n}</h3><div class="comps">${g.map(c => `<div class="comp-ligne">${carteCompetence(c)}</div>`).join("")}</div>`) : `<p class="fell">Aucune compétence découverte pour l'instant.</p>`}
    ${S.mj ? `<h3>Catalogue, visible de toi seul</h3><button class="btn btn-ajout" id="comp-neuve">+ Nouvelle compétence</button>
      ${groupes(autres, (n, g) => `<details class="carte-outil" data-det="t-${n}"><summary><b>${n}</b> <small>${g.length}</small></summary><ul class="catalogue">${g.map(c => `<li><span><b>${esc(c.nom)}</b><small>${c.aEcrire ? "paliers à écrire" : c.paliers.some(p => !p.debloque) ? "un palier à écrire" : `${c.paliers.length} paliers écrits`}</small></span><button class="chip" data-comp="${c.id}|montrer">Montrer au joueur</button><button class="chip" data-comp="${c.id}|modifier">✎</button></li>`).join("")}</ul></details>`)}` : ""}`;
}
export function brancherCompetences(z) {
  $$(z, "[data-jet-comp]", "click", b => jetCompetence(competencesDe(pj()).find(c => c.id === b.dataset.jetComp)));
  $$(z, "#comp-neuve", "click", () => editerCompetence());
  $$(z, "[data-comp]", "click", async b => {
    const [id, quoi] = b.dataset.comp.split("|"), c = competencesDe(pj()).find(x => x.id === id); if (quoi === "modifier") return editerCompetence(c);
    const ok = await auDossier(d => {
      const e = d.comp[id] = { rang: 0, ouverts: 0, ...d.comp[id] };
      if (quoi === "montrer") e.vue = true; if (quoi === "cacher") e.vue = false;
      if (quoi === "derouler") e.ouverts = Math.min(c.paliers.length, e.ouverts + 1); if (quoi === "refermer") e.ouverts = Math.max(0, e.ouverts - 1);
      if (quoi === "valider") { e.rang++; e.ouverts = Math.max(e.ouverts, e.rang); } if (quoi === "baisser") e.rang--;
    }, { montrer: `${c.nom} : ouvert au joueur.`, valider: `${c.nom} : ${(c.paliers[c.rang] || {}).nom} acquis.` }[quoi]);
    if (ok && quoi === "valider") { const f = fiche(), p = c.paliers[c.rang]; f.compH = { ...f.compH, [id]: Math.max(0, heures(id) - (p.h || 0)) }; enregistrer(); }
  });
}
function editerCompetence(c) {
  if (!D.mjPret) return fenetreDirect();
  const neuf = !c; c = c ? catalogue(pj()).find(x => x.id === c.id) : { id: "c-" + jeton(), nom: "", type: "etude", description: "", paliers: [] };
  const w = fenetre(`<form><h2>${neuf ? "Nouvelle compétence" : "Modifier " + esc(c.nom)}</h2><p class="fell">Le joueur ne lit que les paliers que tu as déroulés.</p>
    ${champ("nom", "Nom", c.nom, "required")}<label class="champ">Famille<select name="type" ${neuf ? "" : "disabled"}>${Object.entries(TYPES_COMP).map(([k, n]) => `<option value="${k}" ${c.type === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    ${neuf || c.maitrise ? `<label class="champ">Aptitude liée, pour le physique et le combat<select name="apt">${RUBRIQUES.flatMap(r => r.apts).filter(a => !a.ageMin).map(a => `<option value="${a.id}" ${c.apt === a.id ? "selected" : ""}>${a.nom}</option>`).join("")}</select></label>` : ""}
    ${zone("description", "Description", c.description)}<div id="ed-paliers">${neuf ? "" : c.paliers.map((p, i) => palierChamps(p, i)).join("")}</div>
    <div class="add-row"><button class="btn">Enregistrer</button><button type="button" class="btn" data-fermer>Annuler</button></div></form>`);
  const type = w.querySelector("[name=type]"), dessine = () => { const etude = type.value === "etude", noms = RANGS.slice(1).flatMap(r => etude && r !== "Maître" ? ["I", "II", "III"].map(x => `${r} ${x}`) : [r]);
    w.querySelector("#ed-paliers").innerHTML = noms.map((nom, i) => palierChamps({ nom }, i)).join(""); };
  if (neuf) { dessine(); type.addEventListener("change", dessine); }
  w.querySelector("form").addEventListener("submit", async e => {
    e.preventDefault(); const v = new FormData(e.target), t = neuf ? v.get("type") : c.type;
    const paliers = [...w.querySelectorAll(".ed-palier")].map((q, i) => ({ ...c.paliers[i], nom: q.dataset.nom, h: +q.querySelector("input").value || null, debloque: q.querySelector("textarea").value.trim() }));
    const doc = { ...c, nom: v.get("nom").trim(), type: t, description: v.get("description").trim(), paliers, aEcrire: paliers.every(p => !p.debloque) };
    if (t === "physique") doc.maitrise = true; if (doc.maitrise) doc.apt = v.get("apt");
    if (await ecrirePrive("comp:" + c.id, doc)) { w.close(); renderSousJoueur(); toast("Compétence enregistrée."); }
  });
}
const palierChamps = (p, i) => `<fieldset class="ed-palier" data-nom="${esc(p.nom)}"><legend>${esc(p.nom)}</legend>${p.noteMJ ? `<p class="note-mj">${esc(p.noteMJ)}</p>` : ""}<label class="champ">Heures${i ? " de plus" : ""}<input type="number" min="0" value="${p.h || ""}"></label><label class="champ">Ce que ça débloque<textarea rows="2">${esc(p.debloque)}</textarea></label></fieldset>`;

/* ═══════════════ Onglet Savoirs ═══════════════ */
export function htmlSavoirs() {
  const d = dossier(pj()), l = d.savoirs || [];
  const carte = s => {
    const r = rangSavoir(s), suiv = SEUILS[r + 1], src = s.sources || GAINS.map(g => g[0]), pret = r === 3 && s.xp >= SEUILS[4];
    const textes = [1, 2, 3, 4].filter(n => (s.textes || {})[n] && (S.mj || n <= r));
    return `<article class="carte-outil savoir ${S.mj && !s.vu ? "pt-cache" : ""}"><div class="savoir-tete"><div><b>${esc(s.nom)}</b><small>${esc(s.theme)}</small></div><span class="rang rang-${r}">${r ? RANGS[r] : "Débute"}</span><strong title="Score du jet">${SCORE_SAVOIR[r]}</strong></div>
      ${suiv ? `<div class="barre"><div class="barre-f" style="width:${Math.min(100, s.xp / suiv * 100)}%;background:var(--or)"></div></div><small>${s.xp} XP sur ${suiv} pour ${RANGS[r + 1]}.${r === 3 ? " Il faut aussi une quête." : ""}</small>` : `<small>${s.xp} XP</small>`}
      ${textes.map(n => { const ok = n <= r && (s.ouverts || []).includes(n); return `<div class="savoir-texte ${S.mj && !ok ? "pt-cache" : ""}"><b>${RANGS[n]}</b> ${esc(s.textes[n])}</div>`; }).join("")}
      <div class="add-row">${modifiable() ? `<button class="chip" data-jet-sav="${esc(s.id)}">🎲 Jet</button>` : ""}${s.lien ? `<button class="chip" data-lien="${esc(s.lien.genre)}|${esc(s.lien.id)}">${s.lien.genre === "livre" ? "📖" : "→"} ${esc(s.lien.nom)}</button>` : ""}${S.mj && D.mjPret ? `<button class="chip" data-sav="${esc(s.id)}">✎ Modifier</button>` : ""}</div>
      ${S.mj && D.mjPret ? `<div class="add-row mj-actions">${GAINS.filter(g => src.includes(g[0])).map(([k, n, x]) => `<button class="chip" data-xp="${esc(s.id)}|${k}">${n} +${x}</button>`).join("")}<button class="chip" data-xp="${esc(s.id)}|autre">Autre nombre</button>${pret ? `<button class="chip chip-active" data-xp="${esc(s.id)}|maitre">Accorder Maître</button>` : ""}</div>` : ""}</article>`;
  };
  return `<p class="fell">Ce que le personnage connaît du monde. Chaque savoir monte avec ce qu'il vit, lit et entend.</p>
    ${S.mj ? `<button class="btn btn-ajout" id="sav-neuf">+ Ajouter un savoir</button>` : ""}
    ${l.length ? `<div class="savoirs">${[...l].sort((a, b) => THEMES.indexOf(a.theme) - THEMES.indexOf(b.theme)).map(carte).join("")}</div>` : `<p>Aucun savoir pour l'instant.</p>`}
    ${modifiable() ? `<button class="chip" id="sav-sans">🎲 Jet sur un sujet inconnu</button>` : ""}`;
}
export function brancherSavoirs(z) {
  const trouve = id => (dossier(pj()).savoirs || []).find(s => s.id === id);
  $$(z, "[data-jet-sav]", "click", b => { const s = trouve(b.dataset.jetSav); jetSavoir(s.nom, rangSavoir(s)); });
  $$(z, "#sav-sans", "click", () => jetSavoir("Un sujet inconnu", 0));
  $$(z, "#sav-neuf", "click", () => editerSavoir()); $$(z, "[data-sav]", "click", b => editerSavoir(trouve(b.dataset.sav)));
  $$(z, "[data-lien]", "click", b => { const [g, id] = b.dataset.lien.split("|"); if (g === "livre") { montrerVue("bibliotheque"); const l = document.querySelector(`[data-livre="${CSS.escape(id)}"]`); if (l) l.click(); } else if (g === "lieu") ouvrirLieu(id); else ouvrirPnj(id); });
  $$(z, "[data-xp]", "click", b => { const [id, k] = b.dataset.xp.split("|"); gagner(trouve(id), k); });
}
async function gagner(s, k) {
  const [, nom, x] = GAINS.find(g => g[0] === k) || [];
  const donner = (n, extra) => { const avant = rangSavoir(s);
    return auDossier(d => { const t = d.savoirs.find(y => y.id === s.id); t.xp = Math.max(0, t.xp + n); if (extra) extra(t); s = t; }).then(ok => { if (ok) toast(rangSavoir(s) > avant ? `${s.nom} : ${RANGS[rangSavoir(s)]} !` : `${s.nom} : ${signe(n)} XP`); return ok; }); };
  if (k === "maitre") return donner(0, t => { t.maitre = true; });
  if (k === "lire" || k === "autre") {
    const lire = k === "lire", w = fenetre(`<form><h2>${esc(s.nom)}</h2>${lire ? champ("t", "Qu'est-ce qui a été lu ? Un même livre ne compte qu'une fois.", "", "required") : champ("n", "Points d'XP, avec un moins pour en retirer", "", 'type="number" required')}<div class="add-row"><button class="btn">Donner</button><button type="button" class="btn" data-fermer>Annuler</button></div></form>`);
    return void w.querySelector("form").addEventListener("submit", async e => { e.preventDefault(); const v = new FormData(e.target), t = (v.get("t") || "").trim();
      if (lire && (s.lus || []).some(l => l.toLowerCase() === t.toLowerCase())) return toast("Déjà lu : pas d'XP en plus.");
      if (await donner(lire ? x : Math.trunc(+v.get("n")) || 0, y => { if (lire) y.lus = [...(y.lus || []), t]; })) w.close(); });
  }
  if (k === "journee") {
    const f = fiche(), j = cleJour(jourDeJeu());
    if (j && f.jour && f.jour.cle === j && f.jour.total) return toast("Il s'est déjà entraîné aujourd'hui.");
    if (j && f.journee === j) return toast("Sa journée est déjà prise.");
    if (await donner(x) && j) { f.journee = j; sauveFiches(); }
    return;
  }
  donner(x);
}
function editerSavoir(s) {
  if (!D.mjPret) return fenetreDirect();
  const neuf = !s; s = s || { id: "s-" + jeton(), nom: "", theme: THEMES[0], xp: 0, vu: true, ouverts: [], textes: {} };
  const src = s.sources || GAINS.map(g => g[0]);
  const liens = [...(S.pays.codex.livres || []).map(l => ({ genre: "livre", id: l.id, nom: l.nom })), ...(S.pays.lieux || []).map(l => ({ genre: "lieu", id: l.id, nom: l.nom })), ...S.pays.codex.personnages.map(p => ({ genre: "pnj", id: p.id, nom: p.nom }))];
  if (s.lien && !liens.some(l => l.id === s.lien.id && l.genre === s.lien.genre)) liens.push(s.lien);
  const w = fenetre(`<form><h2>${neuf ? "Ajouter un savoir" : "Modifier " + esc(s.nom)}</h2>
    ${champ("nom", "Sujet, par exemple « Valmorne, Pègre »", s.nom, "required")}<label class="champ">Thème<select name="theme">${THEMES.map(t => `<option ${t === s.theme ? "selected" : ""}>${t}</option>`).join("")}</select></label>
    <label class="coche-mj"><input type="checkbox" name="vu" ${s.vu ? "checked" : ""}> Visible pour ce joueur</label>
    <h3>Ce qui rapporte de l'XP</h3>${GAINS.map(([k, n, x]) => `<label class="coche-mj"><input type="checkbox" name="src" value="${k}" ${src.includes(k) ? "checked" : ""}> ${n} (+${x})</label>`).join("")}
    <h3>Ce qu'il apprend à chaque rang</h3><p class="fell">Coché : le joueur le lit dès qu'il a le rang.</p>
    ${[1, 2, 3, 4].map(n => `<label class="champ">${RANGS[n]}<textarea name="t${n}" rows="2">${esc((s.textes || {})[n])}</textarea></label><label class="coche-mj"><input type="checkbox" name="o${n}" ${(s.ouverts || []).includes(n) ? "checked" : ""}> Ouvrir au rang ${RANGS[n]}</label>`).join("")}
    <label class="champ">Renvoyer vers une page ou un livre<input name="lien" list="sav-liens" value="${esc(s.lien ? s.lien.nom : "")}"></label><datalist id="sav-liens">${liens.map(l => `<option value="${esc(l.nom)}">`).join("")}</datalist><p class="fell">Le joueur ne voit ce lien que si la page lui est ouverte.</p>
    <div class="add-row"><button class="btn">Enregistrer</button>${neuf ? "" : `<button type="button" class="btn sceau-texte" id="sav-suppr">Supprimer</button>`}<button type="button" class="btn" data-fermer>Annuler</button></div></form>`);
  if (!neuf) w.querySelector("#sav-suppr").addEventListener("click", async () => { if (confirm(`Supprimer « ${s.nom} » définitivement ?`) && await auDossier(d => { d.savoirs = d.savoirs.filter(x => x.id !== s.id); })) w.close(); });
  w.querySelector("form").addEventListener("submit", async e => {
    e.preventDefault(); const v = new FormData(e.target), nl = v.get("lien").trim(), lien = nl ? liens.find(l => l.nom.toLowerCase() === nl.toLowerCase()) : undefined;
    if (nl && !lien) return toast("Page introuvable : choisis un nom de la liste.");
    const doc = { ...s, nom: v.get("nom").trim(), theme: v.get("theme"), vu: v.has("vu"), sources: v.getAll("src"), lien, textes: Object.fromEntries([1, 2, 3, 4].map(n => [n, v.get("t" + n).trim()]).filter(x => x[1])), ouverts: [1, 2, 3, 4].filter(n => v.has("o" + n)) };
    if (await auDossier(d => { const i = d.savoirs.findIndex(x => x.id === s.id); if (i < 0) d.savoirs.push(doc); else d.savoirs[i] = doc; }, "Savoir enregistré.")) w.close();
  });
}

/* ═══════════════ Onglet Entraînement ═══════════════ */
const CATS = { etude: "études et langues", physique: "physique", magie: "magie" };
const compteJour = () => { const c = cleJour(jourDeJeu()), j = fiche().jour; return j && c && j.cle === c ? j : { cle: c, total: 0, etude: 0, physique: 0, magie: 0 }; };
const resteJour = cat => { const h = tranche(age()).h, j = compteJour(); return Math.max(0, Math.min(h.total - j.total, h[cat] - j[cat])); };
const dateJeu = d => d ? `${d.j} ${((S.cal.mois || [])[d.m - 1] || [""])[0]} ${d.an}` : "Sans date";
/* Une séance s'efface le jour même (date de jeu) ; ensuite, seul le MJ peut le faire. */
const seanceDuJour = s => { const d = jourDeJeu(); return !!d && (s.cle ? s.cle === cleJour(d) : s.cle === undefined && s.date === dateJeu(d)); };
/* Heures gagnées, après le jet ; les anciennes séances comptent telles quelles. */
const gagnees = s => s.gain === undefined ? s.h : s.gain;
const effacable = s => modifiable() && (S.mj || seanceDuJour(s));
/* Seulement les personnages dont la fiche est ouverte aux joueurs, sous le nom qu'ils connaissent. */
const professeurs = () => [...new Set(S.pays.codex.personnages.filter(p => p.id !== pj() && visib("pnj-" + p.id, !p.mjOnly)).map(p => (S.mj && (p.joueurs || {}).nom) || p.nom))].sort((a, b) => a.localeCompare(b, "fr"));
/* Heures offertes par le MJ grâce à un enseignement : hors limite du jour, sans jet. */
const plusHTML = s => s.plus ? ` <small>🎓 dont ${nb(s.plus)} h en plus</small>` : "";
export function htmlEntrainement() {
  const f = fiche(), t = tranche(age()), d = jourDeJeu(), pris = d && f.journee === cleJour(d), mois = d && ((S.cal.mois || [])[d.m - 1] || [""])[0];
  const prof = S.joueur.ent === "prof", comps = competencesDe(pj()).filter(c => (!S.mj || c.vue) && c.rang < c.paliers.length && !(prof && c.autonome)), peut = modifiable() && (S.mj || (d && !pris));
  const titre = prof ? "Recevoir un enseignement" : "S'entraîner", gens = prof ? professeurs() : [];
  return `<nav class="j-sous ent-sous" aria-label="Façon d'apprendre">${[["", "🏋️ S'entraîner seul"], ["prof", "🎓 Enseignement"]].map(([k, n]) => `<button class="j-tab ${prof === !!k ? "actif" : ""}" aria-pressed="${prof === !!k}" data-ent="${k}">${n}</button>`).join("")}</nav>
    <div class="carte-outil"><h4>Aujourd'hui</h4>
      <p>${d ? `${d.j} ${esc(mois)} ${d.an}. ${pris ? "La journée est déjà prise : pas d'entraînement." : `Il reste <b>${nb(Math.max(0, t.h.total - compteJour().total))} h</b> : ${Object.entries(CATS).map(([k, n]) => `${n} ${nb(resteJour(k))} h`).join(", ")}.`}` : S.mj ? "La date du jour n'est pas posée dans le Calendrier. Le joueur ne peut pas encore noter ses heures." : "Le MJ n'a pas encore posé la date du jour. L'entraînement s'ouvrira ensuite."}</p>
      <p class="fell">${t.nom} : ${t.h.total} h par jour au plus, seul et avec un professeur réunis.</p></div>
    ${peut && !comps.length ? `<div class="carte-outil"><h4>${titre}</h4><p class="fell">${prof ? "Aucune compétence à apprendre avec un professeur pour l'instant." : "Aucune compétence à travailler pour l'instant."}</p></div>` : ""}
    ${peut && comps.length ? `<div class="carte-outil"><h4>${titre}</h4><form id="ent" class="add-row">
      ${prof ? `<label>Professeur <select name="prof"><option value="">Sans professeur</option>${gens.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join("")}</select></label>` : ""}
      <select name="cible" aria-label="Quelle compétence travailler">${comps.map(c => `<option value="${esc(c.id)}">${esc(c.nom)}</option>`).join("")}</select>
      <label>Heures ${S.mj ? "par jour " : ""}<input type="number" name="h" min="${S.mj && prof ? 0 : 0.5}" step="0.5" value="1" inputmode="decimal"></label>
      ${S.mj && prof ? `<label>Heures en plus <input type="number" name="plus" min="0" step="0.5" value="0" inputmode="decimal"></label>` : ""}
      ${S.mj ? `<label>Jours <input type="number" name="jours" min="1" step="1" value="1"></label><label class="coche-mj"><input type="checkbox" name="jet" checked> Avec le jet</label>` : ""}<button class="btn">🎲 Valider les heures</button></form>
      <p class="fell">Le d100 décide : de 1 à 10, les heures comptent double ; de 11 à 90, normalement ; de 91 à 100, pour moitié.</p>
      <p class="fell">${S.mj ? `Plusieurs jours : un seul jet pour tout. La limite de chaque jour est respectée. Décoche le jet pour compter les heures telles quelles.${prof ? " Les heures en plus sont offertes : elles s'ajoutent telles quelles, sans jet et hors limite du jour. Pour n'offrir que celles-là, mets 0 en heures par jour." : ""}` : prof ? "Le professeur est facultatif. Avec lui, le MJ peut offrir des heures en plus. À partir du rang Adepte, le professeur doit avoir au moins le rang visé." : "L'exercice doit correspondre à la compétence travaillée."}</p></div>` : ""}
    <div class="carte-outil"><h4>Dernières séances</h4>${(f.seances || []).length ? `<ul class="journal-liste">${f.seances.map((s, i) => `<li><div class="note"><div><small>${esc(s.date)}</small> ${esc(s.nom)}${s.prof ? `, avec ${esc(s.prof)}` : ""} : ${nb(s.h)} h${s.de ? ` <small>🎲 ${+s.de}, comptent pour ${nb(gagnees(s))} h</small>` : ""}${plusHTML(s)}</div>${S.mj && modifiable() && s.comp ? `<button class="chip" data-plus="${i}" aria-label="Offrir des heures en plus : ${esc(s.nom)}">＋ h</button>` : ""}${effacable(s) ? `<button class="sup" data-seance="${i}" aria-label="Supprimer la séance : ${esc(s.nom)}, ${nb(s.h)} h">✕</button>` : ""}</div></li>`).join("")}</ul>${S.mj ? "" : `<p class="fell">Une erreur ? Supprime la séance avec ✕, puis note-la de nouveau : le jet déjà fait est gardé. C'est possible seulement le jour même.</p>`}` : `<p class="fell">Aucune séance notée.</p>`}</div>`;
}
export function brancherEntrainement(z) {
  $$(z, "[data-ent]", "click", b => { S.joueur.ent = b.dataset.ent; renderSousJoueur(); });
  $$(z, "[data-seance]", "click", b => {
    const f = fiche(), i = +b.dataset.seance, s = (f.seances || [])[i]; if (!s) return;
    if (!effacable(s)) { renderSousJoueur(); return toast("La journée est passée : seul le MJ peut la supprimer."); }
    const c = competencesDe(pj()).find(x => s.comp ? x.id === s.comp : x.nom === s.nom), id = s.comp || (c && c.id);
    if (!S.mj && (!id || heures(id) < gagnees(s))) return toast("Ces heures ont déjà servi à passer un rang.");
    if (!confirm(`Supprimer la séance « ${s.nom} : ${nb(s.h)} h » ?`)) return;
    if (id) f.compH = { ...f.compH, [id]: Math.max(0, heures(id) - gagnees(s)) };
    /* Le dé d'une séance supprimée sert à la suivante du même jour : on corrige une erreur, on ne relance pas sa chance. */
    if (s.de && !S.mj && seanceDuJour(s)) { const g = f.jetGarde || {}, k = cleJour(jourDeJeu()); f.jetGarde = { cle: k, des: [...(g.cle === k ? g.des : []), s.de] }; }
    if (id && seanceDuJour(s)) { const j = compteJour(), cat = s.cat || categorie(c); f.jour = { ...j, total: Math.max(0, j.total - s.h), [cat]: Math.max(0, j[cat] - s.h) }; }
    f.seances = f.seances.filter((x, n) => n !== i); enregistrer(); toast("Séance supprimée, ses heures sont rendues.");
  });
  $$(z, "[data-plus]", "click", b => {
    const qui = pj(), s = (fiche().seances || [])[+b.dataset.plus]; if (!s) return;
    const w = fenetre(`<form><h2>Offrir des heures en plus</h2><p class="fell">${esc(s.nom)}${s.prof ? `, avec ${esc(s.prof)}` : ""}. Elles s'ajoutent sans jet et hors limite du jour.</p><label class="champ">Heures en plus<input type="number" name="plus" min="0" step="0.5" value="${s.plus || 1}" inputmode="decimal" required></label><div class="add-row"><button class="btn">🎓 Valider</button><button type="button" class="btn" data-fermer>Annuler</button></div></form>`), avant = JSON.stringify(s);
    w.querySelector("form").addEventListener("submit", e => {
      e.preventDefault(); const f = ficheJ(qui), ici = (f.seances || []).find(x => JSON.stringify(x) === avant), n = Math.max(0, +new FormData(e.target).get("plus") || 0); w.close();
      if (!ici) { renderSousJoueur(); return toast("Cette séance a changé entre-temps."); }
      const ecart = n - (ici.plus || 0); ici.gain = gagnees(ici) + ecart; if (n) ici.plus = n; else delete ici.plus;
      f.compH = { ...f.compH, [ici.comp]: Math.max(0, ((f.compH || {})[ici.comp] || 0) + ecart) };
      sauveFiches(qui); renderSousJoueur(); toast(n ? `${nb(n)} h en plus.` : "Heures en plus retirées.");
    });
  });
  $$(z, "#ent", "submit", async (b, e) => {
    e.preventDefault(); if (b.dataset.occupe) return;
    const qui = pj(), v = new FormData(b), id = v.get("cible"), h = +v.get("h"), jours = S.mj ? Math.max(1, Math.trunc(+v.get("jours")) || 1) : 1, prof = (v.get("prof") || "").trim(), plus = S.mj ? Math.max(0, +v.get("plus") || 0) : 0, avecJet = h > 0 && (!S.mj || v.has("jet")), t = tranche(age()), d = jourDeJeu();
    if (!id || !(h > 0 || plus > 0)) return;
    const c = competencesDe(qui).find(x => x.id === id), cat = categorie(c);
    const unJour = jours === 1 && d, max = unJour ? resteJour(cat) : Math.min(t.h.total, t.h[cat]);
    if (h && unJour && fiche().journee === cleJour(d)) return toast("La journée est déjà prise.");
    if (h > max) return toast(max ? `Trop d'heures : ${nb(max)} h au plus aujourd'hui en ${CATS[cat]}.` : `Plus d'heures aujourd'hui en ${CATS[cat]}.`);
    const total = h * jours, k = cleJour(d); let de = null, garde = false;
    if (avecJet) {
      const g = ficheJ(qui).jetGarde; garde = !S.mj && !!g && g.cle === k && g.des.length > 0;
      if (garde) de = g.des[0]; else { b.dataset.occupe = "1"; b.querySelector(".btn").disabled = true; de = await jetD100(); delete b.dataset.occupe; b.querySelector(".btn").disabled = false; if (de === null) return; }
    }
    /* La fiche est relue après le jet : elle a pu changer entre-temps. Les heures sont notées avant l'animation. */
    const f = ficheJ(qui), r = de ? jetHeures(de) : { fois: 1 }, gain = total * r.fois + plus;
    f.compH = { ...f.compH, [id]: ((f.compH || {})[id] || 0) + gain };
    if (unJour) { const j = f.jour && f.jour.cle === k ? f.jour : { cle: k, total: 0, etude: 0, physique: 0, magie: 0 }; f.jour = { ...j, total: j.total + h, [cat]: j[cat] + h }; }
    if (garde) f.jetGarde = { ...f.jetGarde, des: f.jetGarde.des.slice(1) };
    f.seances = [{ date: dateJeu(d), nom: c.nom, h: total, gain, comp: id, cat, cle: unJour ? k : null, ...(de ? { de } : {}), ...(prof ? { prof } : {}), ...(plus ? { plus } : {}) }, ...(f.seances || [])].slice(0, 12);
    if (de && !garde) noterVerdict(qui, { nom: `Entraînement, ${c.nom}`, ok: null, texte: r.texte });
    sauveFiches(qui); renderSousJoueur();
    if (!de) return toast("Séance notée.");
    const w = fenetre(`<form class="jet"><h2>${esc(c.nom)}</h2><p class="fell">${prof ? `Avec ${esc(prof)}. ` : ""}${nb(total)} h de travail.${garde ? " Le jet déjà fait aujourd'hui est gardé." : ""}</p><div class="jet-des"></div><div class="jet-resultat" aria-live="assertive"></div><div class="add-row"><button type="button" class="btn" data-fermer>Fermer</button></div></form>`), res = w.querySelector(".jet-resultat");
    await roulerDes(w.querySelector(".jet-des"), { faces: 100, jets: [de], couleur: S.mj ? COULEUR_DEFAUT : couleurDe(monPJ()), anime: !garde });
    res.innerHTML = `<b>${de}</b><span>${r.texte}. <strong>${nb(gain)} h</strong> gagnées${plus ? `, dont ${nb(plus)} h en plus` : ""}.</span>`;
  });
}
