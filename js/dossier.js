/* ASTERRE — dossier.js · Le dossier d'un personnage : ce que le MJ décide (compétences ouvertes, savoirs, cœurs).
   La source reste chez le MJ (« prive », ligne pj:<id>). Chaque joueur ne reçoit que son dossier, réduit à ce qui est ouvert. */
import { D, PJS, ecrirePrive } from "./direct.js?v=49";
import { S } from "./etat.js?v=49";
import { rangComp, rangSavoir } from "./regles.js?v=49";
import { visib } from "./visibilite.js?v=49";

const clone = o => JSON.parse(JSON.stringify(o));
const VIDE = { coeurs: null, comp: {}, savoirs: [], ageCorps: null };

/* Le catalogue des compétences : celui des données, corrigé et complété par le MJ (lignes comp:<id>). */
export function catalogue(pj) {
  const l = clone((S.pays.codex.competences || []));
  for (const [id, d] of D.prive) if (id.startsWith("comp:")) { const i = l.findIndex(c => c.id === d.id); if (i < 0) l.push(clone(d)); else l[i] = { ...l[i], ...clone(d) }; }
  return l.filter(c => !c.pour || c.pour === pj);
}
/* Côté MJ : la source. Côté joueur : son dossier reçu, ou null pour la fiche d'un autre. */
export function dossier(pj) {
  if (!S.mj) return D.pj === pj ? { ...VIDE, ...(D.dossier || {}) } : null;
  const p = S.pays.codex.personnages.find(x => x.id === pj);
  return { ...clone(VIDE), ...clone((p && p.fichePJ) || {}), ...clone(D.prive.get("pj:" + pj) || {}) };
}
export async function changerDossier(pj, f) { const d = dossier(pj); f(d); return ecrirePrive("pj:" + pj, d); }

const lienVu = r => !r ? false : r.genre === "livre" ? visib("livre-" + r.id, false) : r.genre === "lieu" ? visib("lieu-" + r.id, true)
  : r.genre === "pnj" ? S.pays.codex.personnages.some(p => p.id === r.id && visib("pnj-" + r.id, !p.mjOnly)) : false;
/* La durée d'une invocation au rang atteint ; les suivantes restent chez le MJ. */
const invocationAu = (i, niveau) => { if (!i) return i; const { durees, ...r } = i; return { ...r, duree: niveau ? (durees || [])[niveau - 1] : undefined }; };
/* Ce que le joueur reçoit : jamais une compétence cachée, un palier fermé, un texte fermé ou une note. */
export function projDossier(pj) {
  const d = dossier(pj);
  return {
    ageCorps: d.ageCorps, coeurs: d.coeurs && d.coeurs.map(c => ({ plein: !!c.plein, sien: !!c.sien, nom: c.nom || "", magie: c.magie || "" })),
    competences: catalogue(pj).filter(c => (d.comp[c.id] || {}).vue).map(c => {
      const e = d.comp[c.id], k = e.ouverts || 0;
      return { id: c.id, nom: c.nom, type: c.type, apt: c.apt, maitrise: c.maitrise, autonome: c.autonome, prof: c.prof, invocation: invocationAu(c.invocation, rangComp(c, e.rang || 0)), description: k || c.invocation ? c.description : "", rang: e.rang || 0, niveau: rangComp(c, e.rang || 0),
        paliers: c.paliers.map((p, i) => i < k ? { nom: p.nom, h: p.h, objectif: p.objectif, debloque: p.debloque, technique: p.technique } : { nom: p.nom, ferme: true }) };
    }),
    savoirs: d.savoirs.filter(s => s.vu).map(s => ({ id: s.id, nom: s.nom, theme: s.theme, xp: s.xp, maitre: !!s.maitre, sources: s.sources, textes: Object.fromEntries(Object.entries(s.textes || {}).filter(([r]) => +r <= rangSavoir(s) && (s.ouverts || []).includes(+r))), lien: lienVu(s.lien) ? s.lien : undefined }))
  };
}
/* Compétences à afficher : toutes pour le MJ, celles du dossier pour le joueur. */
export function competencesDe(pj) {
  const d = dossier(pj); if (!d) return [];
  if (!S.mj) return d.competences || [];
  return catalogue(pj).map(c => { const e = d.comp[c.id] || {}; return { ...c, invocation: invocationAu(c.invocation, rangComp(c, e.rang || 0)), vue: !!e.vue, ouverts: e.ouverts || 0, rang: e.rang || 0, niveau: rangComp(c, e.rang || 0) }; });
}
/* ── Biographie, phrase par phrase : le MJ cache celles qu'il veut (ligne bio:<id>). Une phrase nouvelle ou corrigée reste cachée tant qu'il ne l'a pas revue. ── */
export const texteLu = p => (p.joueurs || {}).description !== undefined ? p.joueurs.description : p.description || "";
export function phrasesBio(p) {
  const choix = (D.prive.get("bio:" + p.id) || {}).phrases;
  return (texteLu(p).match(/[^.!?…]+(?:[.!?…]+|$)\s*/g) || []).map(t => { const cle = empreinte(t.trim()); return { t, cle, vu: !choix || choix[cle] === true }; });
}
export const bioLue = p => phrasesBio(p).filter(x => x.vu).map(x => x.t).join("").trim();
export const montrerPhrase = (p, cle, vu) => ecrirePrive("bio:" + p.id, { phrases: Object.fromEntries(phrasesBio(p).map(x => [x.cle, x.cle === cle ? vu : x.vu])) });
/* Empreinte courte : prévient le bon joueur que son dossier a changé, sans rien en dire. */
export function empreinte(o) { let h = 5381; for (const c of JSON.stringify(o)) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36); }
export const dossiersAPublier = () => Object.fromEntries(Object.keys(PJS).filter(pj => S.pays.codex.personnages.some(p => p.id === pj)).map(pj => [pj, projDossier(pj)]));
