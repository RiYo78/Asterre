/* ASTERRE — calendrier.js · Onglet Calendrier : mois, fêtes, anniversaires, date du jour en jeu, carnet de dates de chaque joueur. */
import { D, composer, ecrirePrive, rafraichir, retirerPrive, sauverEtat } from "./direct.js?v=49";
import { champ, fenetre, jeton, zone } from "./edition.js?v=49";
import { S } from "./etat.js?v=49";
import { REGLE_LUNE, phase, reglageLune } from "./lune.js?v=49";
import { $, esc, toast } from "./utils.js?v=49";
import { blocMJ, cocheMJ } from "./visibilite.js?v=49";

/* Deux époques jouées sur le même monde : chacune a sa date du jour. */
export const EPOQUES = { 305: "Valmorne, 305", 525: "Îles Saintes, 525" };
export const CARNETS = { thomas: ["Thomas", "305"], rebecca: ["Rebecca", "305"], mei: ["Mei", "525"], sky: ["Sky", "525"] };
const ICONES = { fete: "🎉", anniversaire: "🎂", evenement: "📌", note: "✎", echeance: "⏳" };
const TYPES_MJ = { evenement: "Événement", fete: "Fête", anniversaire: "Anniversaire" }, TYPES_J = { note: "Note", echeance: "Échéance" };
const carnets = {}; // pj → notes ; un joueur ne charge que le sien
const vueCal = { ep: null, m: null, an: null };

const cal = () => S.cal || {};
const nbJours = () => cal().joursParMois || 30;
const nomMois = m => (cal().mois[m - 1] || [""])[0];
const epoque = () => S.mj ? (vueCal.ep || "305") : (CARNETS[D.pj] || ["", "305"])[1];
const dateDuJour = ep => (cal().dates || {})[ep] || null;
const carnetsVus = () => Object.keys(CARNETS).filter(pj => S.mj ? CARNETS[pj][1] === epoque() : pj === D.pj);
/* Rang d'un jour dans l'année ; une période peut passer le Nouvel An. */
const rang = (m, j) => (m - 1) * nbJours() + j;
function touche(e, m, j, an) {
  if (!e.m || (e.an && !e.m2 && +e.an !== an)) return false;
  const x = rang(m, j), a = rang(e.m, e.j || 1), b = e.m2 ? rang(e.m2, e.j2 || nbJours()) : a;
  if (e.an && e.m2) { const l = nbJours() * 12, t = an * l + x, d = +e.an * l + a; return t >= d && t <= d + (b >= a ? b - a : b + l - a); }
  return b >= a ? x >= a && x <= b : x >= a || x <= b;
}
function lesDates() {
  const ep = epoque(), l = (cal().evenements || []).filter(e => (!e.pour || e.pour === ep) && (!e.n || e.n <= vueCal.an)).map(e => ({ ...e, mj: true }));
  for (const pj of carnetsVus()) for (const n of carnets[pj] || []) l.push({ ...n, pj });
  return l;
}
const quand = e => !e.m ? (e.flou || "Date à fixer") : `${e.j || ""} ${nomMois(e.m)}${e.m2 ? ` → ${e.j2 || ""} ${nomMois(e.m2)}` : ""}${e.an ? " " + e.an : ""}`;
function ligne(e) {
  const modif = e.mj ? S.mj : e.pj === D.pj && !S.mj;
  return `<li class="cal-ligne cal-${esc(e.type)}"><span class="cal-quand">${esc(quand(e))}</span><div><b>${ICONES[e.type] || "📌"} ${esc(e.nom)}</b>${e.pj && S.mj ? ` <small>· carnet de ${esc(CARNETS[e.pj][0])}</small>` : ""}
    ${e.note ? `<p>${esc(e.note)}</p>` : ""}${e.mj ? cocheMJ("cal-" + e.id, !!e.ouvert) : ""}${modif ? `<button class="chip chip-edit" data-cal="${esc(e.id)}">✎ Modifier</button>` : ""}</div></li>`;
}
async function chargerCarnets() {
  for (const pj of carnetsVus()) try { carnets[pj] = ((await D.B.lireCarnet(pj, D.code)) || {}).notes || []; } catch (e) { console.error(e); }
}
export async function ouvrirCalendrier() { renderCalendrier(); if (D.B && (S.mj ? D.mjPret : D.pj)) { await chargerCarnets(); renderCalendrier(); } }

export function renderCalendrier() {
  const c = $("#calendrier-contenu"); if (!c) return;
  if (!cal().mois) { c.innerHTML = `<h2>Calendrier</h2><p class="fell">Le calendrier n'est pas encore ouvert.</p>`; return; }
  const ep = epoque(), auj = dateDuJour(ep);
  if (!vueCal.m) { vueCal.m = auj ? auj.m : 1; vueCal.an = auj ? auj.an : +ep; }
  const { m, an } = vueCal, dates = lesDates(), n = nbJours(), jours = [];
  for (let j = 1; j <= n; j++) {
    const l = dates.filter(e => touche(e, m, j, an)), lu = phase(j), ici = auj && auj.m === m && auj.j === j && auj.an === an;
    jours.push(`<button class="cal-jour ${ici ? "cal-auj" : ""} ${l.some(e => e.m2) ? "cal-periode" : ""} ${lu.pleine ? "cal-pleine" : ""}" data-jour="${j}" title="${lu.nom}" aria-label="${j} ${esc(nomMois(m))}, ${lu.nom}${l.length ? " : " + esc(l.map(e => e.nom).join(", ")) : ""}"><span>${j}</span><em class="cal-lune" aria-hidden="true">${lu.icone}</em><i>${l.slice(0, 3).map(e => ICONES[e.type] || "📌").join("")}${l.length > 3 ? "+" : ""}</i></button>`);
  }
  const duMois = dates.filter(e => e.m && Array.from({ length: n }, (_, j) => j + 1).some(j => touche(e, m, j, an))).sort((a, b) => (a.m === m ? a.j || 1 : 0) - (b.m === m ? b.j || 1 : 0));
  const sans = dates.filter(e => !e.m);
  c.innerHTML = `<h2>Calendrier</h2><div class="filet"></div>
    ${S.mj ? `<div class="chips cal-epoques">${Object.entries(EPOQUES).map(([k, t]) => `<button class="chip ${k === ep ? "chip-active" : ""}" data-ep="${k}">${esc(t)}</button>`).join("")}</div>` : ""}
    <p class="cal-date">${auj ? `Nous sommes le <b>${auj.j} ${esc(nomMois(auj.m))} ${auj.an}</b><span class="cal-phase">${phase(auj.j).icone} ${phase(auj.j).nom}${phase(auj.j).pleine ? "" : `, pleine lune dans ${phase(auj.j).avant} jour${phase(auj.j).avant > 1 ? "s" : ""}`}</span>` : S.mj ? "La date du jour n'est pas encore fixée." : ""}
      ${S.mj ? `<button class="btn" id="cal-fixer">Changer la date</button>${auj ? `<button class="btn" id="cal-demain">Jour suivant</button>` : ""}<button class="btn" id="cal-lune">🌕 Régler la lune</button>` : ""}</p>
    ${S.mj && auj && phase(auj.j).pleine ? `<p class="inv-alerte">🌕 Pleine lune ce soir : le contrôle des maudits est divisé par 2.</p>` : ""}
    ${S.mj ? blocMJ(REGLE_LUNE.cle, false, `<p>${esc(REGLE_LUNE.texte)}</p>`, "Les joueurs connaissent cette règle") : cal().regleLune ? `<p>🌕 ${esc(cal().regleLune)}</p>` : ""}
    <div class="cal-tete"><button class="btn" id="cal-avant" aria-label="Mois précédent">‹</button><h3>${esc(nomMois(m))} <small>${an} · ${esc((cal().mois[m - 1] || [])[1] || "")}</small></h3><button class="btn" id="cal-apres" aria-label="Mois suivant">›</button></div>
    <div class="cal-grille">${jours.join("")}</div>
    ${S.mj ? `<button class="btn btn-ajout" data-cal="">+ Ajouter une date</button>` : D.pj ? `<button class="btn btn-ajout" data-cal="">+ Ajouter à mon calendrier</button>` : ""}
    <ul class="cal-liste">${duMois.map(ligne).join("") || `<li class="fell">Rien ce mois-ci.</li>`}</ul>
    ${sans.length ? `<h4 class="chap-h4">Sans date précise</h4><ul class="cal-liste">${sans.map(ligne).join("")}</ul>` : ""}`;
  const saute = d => { vueCal.m += d; if (vueCal.m < 1) { vueCal.m = 12; vueCal.an--; } if (vueCal.m > 12) { vueCal.m = 1; vueCal.an++; } renderCalendrier(); };
  c.querySelector("#cal-avant").addEventListener("click", () => saute(-1));
  c.querySelector("#cal-apres").addEventListener("click", () => saute(1));
  c.querySelectorAll("[data-ep]").forEach(b => b.addEventListener("click", () => { vueCal.ep = b.dataset.ep; vueCal.m = null; ouvrirCalendrier(); }));
  c.querySelectorAll("[data-cal]").forEach(b => b.addEventListener("click", () => editerDate(dates.find(e => b.dataset.cal && e.id === b.dataset.cal))));
  c.querySelectorAll("[data-jour]").forEach(b => b.addEventListener("click", () => { if (S.mj || D.pj) editerDate(null, +b.dataset.jour); }));
  const fx = c.querySelector("#cal-fixer"), dm = c.querySelector("#cal-demain"), rl = c.querySelector("#cal-lune");
  if (rl) rl.addEventListener("click", reglerLune);
  if (fx) fx.addEventListener("click", () => fixerDate(ep, auj));
  if (dm) dm.addEventListener("click", () => { let { m, j, an } = auj; if (++j > n) { j = 1; if (++m > 12) { m = 1; an++; } } poserDate(ep, { m, j, an }); });
}
async function poserDate(ep, d) {
  if (await ecrirePrive("calendrier", { ...(D.prive.get("calendrier") || {}), dates: { ...(cal().dates || {}), [ep]: d } })) { vueCal.m = d.m; vueCal.an = d.an; composer(); rafraichir(); }
}
function reglerLune() {
  if (!D.mjPret) return toast("Connecte d'abord le direct (bouton en haut).");
  const r = reglageLune(), f = fenetre(`<form><h2>La lune</h2><p class="fell">La pleine lune revient tous les mois, au même jour. Pendant ces nuits, le contrôle des maudits est divisé par 2.</p>
    <div class="cal-duo">${choixJour("jour", "Premier soir de pleine lune", r.jour)}${champ("nuits", "Nombre de nuits", r.nuits, 'type="number" min="1" max="5" required')}</div>
    <div class="add-row"><button class="btn">Enregistrer</button><button type="button" class="btn" data-fermer>Annuler</button></div></form>`);
  f.querySelector("form").addEventListener("submit", async e => { e.preventDefault(); const v = new FormData(e.target);
    if (await ecrirePrive("calendrier", { ...(D.prive.get("calendrier") || {}), dates: cal().dates || {}, lune: { jour: +v.get("jour") || r.jour, nuits: +v.get("nuits") || 1 } })) { f.close(); composer(); rafraichir(); } });
}
const choixMois = (nom, texte, v, vide) => `<label class="champ">${texte}<select name="${nom}">${vide ? `<option value="">${vide}</option>` : ""}${cal().mois.map(([x], i) => `<option value="${i + 1}" ${+v === i + 1 ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`;
const choixJour = (nom, texte, v) => champ(nom, texte, v || "", `type="number" min="1" max="${nbJours()}"`);
function fixerDate(ep, d) {
  const f = fenetre(`<form><h2>La date du jour</h2><p class="fell">${esc(EPOQUES[ep])}</p><div class="cal-duo">${choixJour("j", "Jour", d && d.j)}${choixMois("m", "Mois", d && d.m)}${champ("an", "Année", d ? d.an : ep, 'type="number" required')}</div>
    <div class="add-row"><button class="btn">Enregistrer</button><button type="button" class="btn" data-fermer>Annuler</button></div></form>`);
  f.querySelector("form").addEventListener("submit", e => { e.preventDefault(); const v = new FormData(e.target); f.close(); poserDate(ep, { j: +v.get("j") || 1, m: +v.get("m"), an: +v.get("an") }); });
}
/* La même fenêtre pour le MJ (dates du monde) et pour un joueur (son carnet). */
function editerDate(e, jour) {
  const neuf = !e, mj = S.mj; e = e || { type: mj ? "evenement" : "note", m: vueCal.m, j: jour };
  if (mj && !D.mjPret) return toast("Connecte d'abord le direct (bouton en haut).");
  const ajout = mj && D.prive.has("cal:" + e.id);
  const f = fenetre(`<form><h2>${neuf ? "Ajouter une date" : "Modifier " + esc(e.nom)}</h2>${mj ? "" : `<p class="fell">Dans ton carnet. Le MJ peut le lire, pas les autres joueurs.</p>`}
    ${champ("nom", "Titre", e.nom || "", 'required maxlength="120"')}
    <label class="champ">Type<select name="type">${Object.entries(mj ? TYPES_MJ : TYPES_J).map(([k, t]) => `<option value="${k}" ${e.type === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
    <div class="cal-duo">${choixJour("j", "Jour", e.j)}${choixMois("m", "Mois", e.m, "Date inconnue")}${champ("an", "Année (vide : tous les ans)", e.an || "", 'type="number"')}</div>
    <div class="cal-duo">${choixJour("j2", "Jusqu'au", e.j2)}${choixMois("m2", "Fin de la période", e.m2, "Pas une période")}</div>
    ${champ("flou", "Ou une date vague", e.flou || "", 'placeholder="Vers la fin de Messis"')}
    ${mj ? `<label class="champ">Époque<select name="pour"><option value="">Les deux</option>${Object.entries(EPOQUES).map(([k, t]) => `<option value="${k}" ${(neuf ? epoque() : e.pour) === k ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>` : ""}
    ${zone("note", mj ? "Texte lu par les joueurs si la date est ouverte" : "Détails", e.note || "")}
    <div class="add-row"><button class="btn">Enregistrer</button>${!neuf && (!mj || ajout) ? `<button type="button" class="btn sceau-texte" id="cal-suppr">${mj && e.origine ? "Revenir à l'original" : "Supprimer"}</button>` : ""}<button type="button" class="btn" data-fermer>Annuler</button></div></form>`);
  const finir = async ok => { if (!ok) return; f.close(); if (mj) { composer(); rafraichir(); } else renderCalendrier(); };
  f.querySelector("form").addEventListener("submit", async ev => {
    ev.preventDefault(); const v = new FormData(ev.target), d = { id: e.id || jeton() };
    for (const k of ["nom", "type", "flou", "pour", "note"]) if ((v.get(k) || "").trim()) d[k] = v.get(k).trim();
    for (const k of ["m", "j", "an", "m2", "j2"]) if (+v.get(k)) d[k] = +v.get(k);
    if (!d.m) { delete d.j; delete d.m2; delete d.j2; } else d.j = d.j || 1; if (!d.m2) delete d.j2;
    if (!mj) return finir(await garderCarnet([...(carnets[D.pj] || []).filter(x => x.id !== d.id), d]));
    if (e.ref) d.ref = e.ref; if (e.n) d.n = e.n; if (e.ouvert) d.ouvert = true;
    finir(await ecrirePrive("cal:" + d.id, d));
  });
  const s = f.querySelector("#cal-suppr");
  if (s) s.addEventListener("click", async () => {
    if (!mj) return finir(await garderCarnet(carnets[D.pj].filter(x => x.id !== e.id)));
    if (!(await retirerPrive("cal:" + e.id))) return;
    if (!e.origine && S.reveals.delete("cal-" + e.id)) await sauverEtat();
    finir(true);
  });
}
async function garderCarnet(notes) {
  try { await D.B.ecrireCarnet(D.pj, D.code, { notes }); carnets[D.pj] = notes; toast("Enregistré dans ton calendrier."); return true; }
  catch (e) { console.error(e); toast("⚠ Pas enregistré : " + e.message); return false; }
}
