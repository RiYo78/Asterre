/* ASTERRE — explorer.js · Codex : personnages et lieux rangés par pays, puis par région, avec le raccourci vers le plateau. */
import { chargerPays } from "./donnees.js?v=42";
import { boutonAjouter } from "./edition.js?v=42";
import { S } from "./etat.js?v=42";
import { NOMS_TYPES, ouvrirLieu, ouvrirPnj, ouvrirSousLieu } from "./panneaux.js?v=42";
import { boutonPlateau, lieuDe } from "./seance.js?v=42";
import { montrerVue } from "./ui.js?v=42";
import { esc, estPiece } from "./utils.js?v=42";
import { visib } from "./visibilite.js?v=42";

const E = { pays: null, region: "", cherche: "" }, SANS = "Sans lieu précis";
const ORDRE = ["Drémora", "Îles Saintes", "Désert Magistral", "Babel", "Avelorn", "Le Continent"];
const norme = t => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/* La région d'un lieu : celle de ses données, sinon son île. Lituania reste une seule région de l'Empire. */
function regionLieu(d, l) {
  if (l.ile === "lituania") return "Lituania";
  if (l.region) return l.region;
  const i = (d.iles || []).find(x => x.id === l.ile); return (i && i.nom) || SANS;
}
/* « L'Empire de Drémora » et « Drémora » sont un seul pays : les fiches emploient le nom court. */
const nomCourt = n => n.replace(/^(L.Empire de|Le Royaume des) /, "");
const lieux = () => Object.values(S.paysData || {}).filter(d => !d.estMonde).flatMap(d => (d.lieux || []).filter(l => S.mj || visib("lieu-" + l.id, true)).map(l => ({ l, pays: nomCourt(d.nom), region: regionLieu(d, l) })));
/* Le pays d'un personnage vient de son origine ; sa région, de l'origine (« Drémora — Valmorne ») ou de son premier lieu dans ce pays. */
function situer(p, tous) {
  let [pays, region] = (p.origine || "Origine inconnue").replace(/\s*\(.*\)/, "").split(" — ").map(x => x.trim());
  if (pays === "Continent") pays = "Le Continent";
  if (pays === "Lituania") { pays = "Drémora"; region = "Lituania"; }
  if (!region) { const x = (p.lieux || []).map(id => tous.find(t => t.l.id === id)).find(t => t && t.pays === pays); region = x ? x.region : SANS; }
  return { p, pays, region };
}
const vuP = p => visib("pnj-" + p.id, !p.mjOnly);
const carteP = ({ p }) => `<article class="carte-pnj ${vuP(p) ? "" : "mj-only"}"><button class="cp-ouvre" data-pnj="${esc(p.id)}">
  <span class="portrait"><img src="${esc((p.joueurs || {}).image || p.portrait || `images/pnj/${p.id}.jpg`)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'Portrait à venir'}))"></span>
  <span class="infos"><b>${vuP(p) ? "" : "🔒 "}${esc(p.nom)}</b><small>${esc(p.titre || "")}</small></span></button>${boutonPlateau("pnj", p.id)}</article>`;
const vueSl = s => visib("sl-" + s.id, true);
/* Les pièces d'un lieu ne sortent pas dans le Codex : on les trouve en ouvrant la fiche de ce lieu. */
const sousLieux = l => (l.lieuxNotables || []).filter(s => !estPiece(l, s) && (S.mj || vueSl(s)));
function carteL({ l }) {
  const vu = visib("lieu-" + l.id, true), dedans = sousLieux(l), q = norme(E.cherche);
  return `<article class="carte-lieu ${vu ? "" : "mj-only"}"><button class="cp-ouvre" data-ouvre-lieu="${esc(l.id)}">
    <span class="vue"><img src="${esc((l.images || [])[0] || `images/lieux/${l.id}/principale.jpg`)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'Image à venir'}))"></span>
    <span class="infos"><b>${vu ? "" : "🔒 "}${esc(l.nom)}</b><small>${esc(NOMS_TYPES[l.type] || l.type || "")}</small></span></button>${boutonPlateau("lieu", l.id)}
    ${dedans.length ? `<details ${q && !norme(l.nom).includes(q) ? "open" : ""}><summary>${dedans.length} lieu${dedans.length > 1 ? "x" : ""} à l'intérieur</summary><ul>${dedans.map(s => `<li><button class="lien" data-ouvre-lieu="${esc(s.id)}">${vueSl(s) ? "" : "🔒 "}${esc(s.nom)}</button>${boutonPlateau("lieu", s.id)}</li>`).join("")}</ul></details>` : ""}</article>`;
}
/* Un lieu peut être dans un autre pays que la carte affichée : on change de pays sans quitter le Codex. */
function allerLieu(id) {
  const q = lieuDe(id), vue = S.vue; if (!q) return;
  if (q.pays !== S.paysActifId) { chargerPays(q.pays); montrerVue(vue); }
  q.parent === id ? ouvrirLieu(id) : ouvrirSousLieu(id);
}
export function renderExplorer(c, ch) {
  const estP = ch === "personnages", L = lieux(), tout = estP ? S.pays.codex.personnages.filter(p => S.mj || vuP(p)).map(p => situer(p, L)) : L;
  const compte = {}; for (const x of tout) compte[x.pays] = (compte[x.pays] || 0) + 1;
  const rang = p => { const i = ORDRE.indexOf(p); return i < 0 ? 99 : i; }, pays = Object.keys(compte).sort((a, b) => rang(a) - rang(b) || compte[b] - compte[a] || a.localeCompare(b, "fr"));
  if (!compte[E.pays]) { E.pays = pays[0]; E.region = ""; }
  const duPays = tout.filter(x => x.pays === E.pays), regs = {}; for (const x of duPays) regs[x.region] = (regs[x.region] || 0) + 1;
  const regions = Object.keys(regs).sort((a, b) => (a === SANS) - (b === SANS) || a.localeCompare(b, "fr")); if (!regs[E.region]) E.region = "";
  c.innerHTML = `<h2>${estP ? "Personnages" : "Lieux"}</h2><div class="filet"></div>
    ${tout.length ? `<div class="exp-pays">${pays.map(p => `<button class="${p === E.pays ? "actif" : ""}" aria-pressed="${p === E.pays}" data-exp-pays="${esc(p)}">${esc(p)} <small>${compte[p]}</small></button>`).join("")}</div>
    ${regions.length > 1 ? `<div class="exp-regions"><button class="${E.region ? "" : "actif"}" data-exp-region="">Toutes les régions</button>${regions.map(r => `<button class="${r === E.region ? "actif" : ""}" aria-pressed="${r === E.region}" data-exp-region="${esc(r)}">${esc(r)} <small>${regs[r]}</small></button>`).join("")}</div>` : ""}` : `<p class="fell">Rien n'est encore connu.</p>`}
    <div class="exp-barre">${tout.length ? `<input type="search" id="exp-cherche" placeholder="Chercher dans tous les pays…" aria-label="Chercher" value="${esc(E.cherche)}">` : ""}${estP ? boutonAjouter("fiche", "Ajouter un personnage", { origine: E.pays ? E.pays + (E.region && E.region !== SANS ? " — " + E.region : "") : "" }) : ""}</div>
    <div id="exp-liste"></div>`;
  const z = c.querySelector("#exp-liste"), liste = () => {
    const q = norme(E.cherche.trim()), noms = x => norme(estP ? `${x.p.nom} ${(x.p.joueurs || {}).nom || ""} ${x.p.titre || ""}` : [x.l.nom, ...sousLieux(x.l).map(s => s.nom)].join(" "));
    const l = q ? tout.filter(x => noms(x).includes(q)) : duPays.filter(x => !E.region || x.region === E.region), cle = x => q ? `${x.pays} · ${x.region}` : x.region, grp = {};
    for (const x of l) (grp[cle(x)] = grp[cle(x)] || []).push(x);
    z.innerHTML = Object.keys(grp).sort((a, b) => a.endsWith(SANS) - b.endsWith(SANS) || a.localeCompare(b, "fr")).map(r => `<h3 class="titre-region">${esc(r)} <small>· ${grp[r].length}</small></h3><div class="${estP ? "grille-pnj" : "grille-lieux"}">${grp[r].map(estP ? carteP : carteL).join("")}</div>`).join("") || `<p class="fell">Aucun résultat.</p>`;
    z.querySelectorAll("[data-pnj]").forEach(b => b.addEventListener("click", () => ouvrirPnj(b.dataset.pnj)));
    z.querySelectorAll("[data-ouvre-lieu]").forEach(b => b.addEventListener("click", () => allerLieu(b.dataset.ouvreLieu)));
  };
  c.querySelectorAll("[data-exp-pays]").forEach(b => b.addEventListener("click", () => { E.pays = b.dataset.expPays; E.region = ""; E.cherche = ""; renderExplorer(c, ch); }));
  c.querySelectorAll("[data-exp-region]").forEach(b => b.addEventListener("click", () => { E.region = b.dataset.expRegion; E.cherche = ""; renderExplorer(c, ch); }));
  const i = c.querySelector("#exp-cherche"); if (i) i.addEventListener("input", () => { E.cherche = i.value; liste(); });
  liste();
}
