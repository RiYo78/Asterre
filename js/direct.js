/* ASTERRE — direct.js · Le direct : ce que le MJ révèle est publié en ligne et arrive aussitôt chez les joueurs.
   Le site d'un joueur ne reçoit QUE la table « vue » ; tout le reste demeure chiffré (.mj) ou réservé au MJ (« prive »). */
import { renderCarte, renderLegende } from "./carte/rendu.js?v=50";
import { polyLength } from "./carte/geometrie.js?v=50";
import { renderChapitre, majChapitres } from "./codex.js?v=50";
import { CLE_PUBLIQUE, URL_BASE } from "./direct-config.js?v=50";
import { assembler, initPays, remplirChoixPays } from "./donnees.js?v=50";
import { S } from "./etat.js?v=50";
import { renderJoueur } from "./joueur.js?v=50";
import { projGroupe, renderGroupes } from "./groupes.js?v=50";
import { appliquerMusique } from "./musique.js?v=50";
import { projFamille, renderLignees } from "./lignees.js?v=50";
import { renderMeca } from "./meca/alchimie.js?v=50";
import { fermerPanneau, ouvrirLieu, ouvrirPnj, ouvrirSousLieu } from "./panneaux.js?v=50";
import { appliquerDes, lieuDe, rangerScene, renderSeance, majTerrain, majVerdict } from "./seance.js?v=50";
import { majOnglets, montrerVue, remplirRecherche } from "./ui.js?v=50";
import { $, estPiece, toast } from "./utils.js?v=50";
import { renderBibliotheque } from "./bibliotheque.js?v=50";
import { renderCalendrier } from "./calendrier.js?v=50";
import { REGLE_LUNE, imageForme } from "./lune.js?v=50";
import { bioLue, dossiersAPublier, empreinte } from "./dossier.js?v=50";
import { cleDetail, estRevele, majBoutonMJ, visib } from "./visibilite.js?v=50";

const local = ["localhost", "127.0.0.1"].includes(location.hostname);
export const PJS = { thomas: "Thomas", rebecca: "Rebecca" };
export const D = {
  mode: URL_BASE ? "ligne" : (local ? "essai" : "ferme"), B: null, etat: "", mjPret: false,
  pj: null, code: "", codes: [], vue: new Map(), prive: new Map(), fiches: {}, objets: [],
  dossier: null, dossiers: new Map() // celui du joueur, reçu par son lien ; tous ceux déjà envoyés, côté MJ
};
const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
// Écriture stable : la base réordonne les clés, on compare donc sans tenir compte de leur ordre.
const stable = o => JSON.stringify(o, (k, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(c => [c, v[c]])) : v);

/* ─────────────── Moteurs : en ligne (Supabase) ou essai (ce navigateur) ─────────────── */
async function moteurLigne() {
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  const sb = createClient(URL_BASE, CLE_PUBLIQUE);
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  return {
    lire: async t => ok(await sb.from(t).select("*")),
    lireDes: async () => ok(await sb.from("des").select("*").order("id", { ascending: false }).limit(20)),
    ecrire: async (t, l) => { if (l.length) ok(await sb.from(t).upsert(l)); },
    retirer: async (t, ids) => { if (ids.length) ok(await sb.from(t).delete().in("id", ids)); },
    ecrireFiche: async (pj, code, m) => { ok(await sb.rpc("ecrire_fiche", { p_pj: pj, p_code: code || "", p_modif: m })); },
    lireCarnet: async (pj, code) => ok(await sb.rpc("lire_carnet", { p_pj: pj, p_code: code || "" })),
    ecrireCarnet: async (pj, code, doc) => { ok(await sb.rpc("ecrire_carnet", { p_pj: pj, p_code: code || "", p_doc: doc })); },
    lireDossier: async (pj, code) => ok(await sb.rpc("lire_dossier", { p_pj: pj, p_code: code || "" })),
    lancer: async (pj, code, n, f, m) => { ok(await sb.rpc("lancer", { p_pj: pj, p_code: code || "", p_n: n, p_faces: f, p_modif: m })); },
    envoyerImage: async blob => {
      const nom = crypto.randomUUID() + ".jpg";
      ok(await sb.storage.from("images").upload(nom, blob, { contentType: "image/jpeg", cacheControl: "31536000" }));
      return sb.storage.from("images").getPublicUrl(nom).data.publicUrl;
    },
    estMJ: async () => { const { data } = await sb.auth.getSession(); return data.session ? !!ok(await sb.rpc("est_mj")) : false; },
    entrer: async (email, password) => { ok(await sb.auth.signInWithPassword({ email, password })); },
    sortir: async () => { await sb.auth.signOut({ scope: "local" }); },
    ecouter: (change, etat) => {
      const c = sb.channel("table");
      for (const t of ["vue", "fiches", "des"]) c.on("postgres_changes", { event: "*", schema: "public", table: t }, () => change(t));
      c.subscribe(s => etat(s === "SUBSCRIBED"));
    }
  };
}
function moteurEssai() {
  const P = "asterre-essai2-", canal = new BroadcastChannel("asterre-essai2"); let prevenir = () => {};
  const lire = t => JSON.parse(localStorage.getItem(P + t) || "[]");
  const poser = (t, l) => { localStorage.setItem(P + t, JSON.stringify(l)); canal.postMessage(t); setTimeout(() => prevenir(t)); };
  return {
    lire: async t => t === "codes" ? Object.keys(PJS).map(pj => ({ pj, code: "essai" })) : lire(t),
    lireDes: async () => lire("des"),
    ecrire: async (t, l) => { if (l.length) { const ids = new Set(l.map(r => r.id)); poser(t, [...lire(t).filter(r => !ids.has(r.id)), ...l]); } },
    retirer: async (t, ids) => { if (ids.length) poser(t, lire(t).filter(r => !ids.includes(r.id))); },
    ecrireFiche: async (pj, code, m) => {
      if (code !== "essai" && !sessionStorage.getItem(P + "mj")) throw new Error("Lien de joueur invalide");
      const l = lire("fiches"), f = l.find(x => x.pj === pj); poser("fiches", [...l.filter(x => x.pj !== pj), { pj, doc: { ...(f && f.doc), ...m } }]);
    },
    lireCarnet: async pj => (lire("carnets").find(x => x.pj === pj) || {}).doc,
    ecrireCarnet: async (pj, code, doc) => { if (code !== "essai") throw new Error("Lien de joueur invalide"); poser("carnets", [...lire("carnets").filter(x => x.pj !== pj), { pj, doc }]); },
    lireDossier: async (pj, code) => { if (code !== "essai") throw new Error("Lien de joueur invalide"); return (lire("dossiers").find(x => x.id === pj) || {}).doc; },
    lancer: async (pj, code, n, faces, modif) => {
      const d = lire("des"), jets = Array.from({ length: n }, () => 1 + crypto.getRandomValues(new Uint32Array(1))[0] % faces);
      poser("des", [{ id: ((d[0] && d[0].id) || 0) + 1, qui: pj, n, faces, modif, jets, total: jets.reduce((a, b) => a + b, 0) + modif }, ...d].slice(0, 20));
    },
    envoyerImage: async blob => { // vignette : la mémoire du navigateur est limitée
      const i = await createImageBitmap(blob), k = Math.min(1, 560 / Math.max(i.width, i.height)), c = document.createElement("canvas");
      c.width = i.width * k; c.height = i.height * k; c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", .7);
    },
    estMJ: async () => !!sessionStorage.getItem(P + "mj"),
    entrer: async () => sessionStorage.setItem(P + "mj", "1"), sortir: async () => sessionStorage.removeItem(P + "mj"),
    ecouter: (change, etat) => { prevenir = change; canal.onmessage = e => change(e.data); etat(true); }
  };
}

/* ─────────────── Projection : ce que les joueurs ont le droit de recevoir ─────────────── */
const details = (l, prefix) => (l || []).map((d, i) => ({ d: typeof d === "string" ? { texte: d } : d, i }))
  .filter(x => visib(cleDetail(prefix, x.d, x.i), !x.d.mj)).map(x => ({ texte: x.d.texte }));
const secrets = l => (l || []).filter(s => s.revele || estRevele(s.id)).map(s => ({ id: s.id, titre: s.titre, texte: s.texte, revele: true }));
/* Retire partout les éléments MJ, les notes et les secrets non révélés. */
function nettoyer(o, cle) {
  if (Array.isArray(o)) return cle === "secrets" ? secrets(o) : o.filter(x => !(x && typeof x === "object" && (x.mj === true || x.mjOnly === true))).map(x => nettoyer(x));
  if (o && typeof o === "object") return Object.fromEntries(Object.entries(o).filter(([k]) => !["noteMJ", "mj", "mjOnly", "joueurs"].includes(k)).map(([k, v]) => [k, nettoyer(v, k)]));
  return o;
}
const pnjVu = id => { const p = S.pays.codex.personnages.find(x => x.id === id); return !!p && visib("pnj-" + id, !p.mjOnly); };

function projPnj(p) {
  const j = p.joueurs || {}, ou = (k, d) => j[k] !== undefined ? j[k] : d;
  return {
    id: p.id, nom: ou("nom", p.nom), titre: ou("titre", p.titre), origine: p.origine, race: p.raceVraie && visib("race-vraie-" + p.id, false) ? p.raceVraie : ou("race", p.race), statut: p.statut, naissance: p.naissance, religion: p.religion, ou: p.ou && visib("ou-" + p.id, false) ? p.ou : undefined, caractere: details(p.caractere, "car-" + p.id),
    portrait: j.image || p.portrait, description: visib("desc-pnj-" + p.id, true) ? bioLue(p) : "",
    details: details(p.details, "det-" + p.id), secrets: secrets(p.secrets),
    galerie: (p.galerie || []).filter((src, i) => visib(`img-${p.id}-${i + 1}`, true)),
    lieux: (p.lieux || []).filter(id => visib("lieu-" + id, true))
  };
}
function projLieu(l, pid) {
  const { secrets: sec, tensions, lieuxNotables, personnages, familles, noteMJ, ...r } = l;
  return {
    ...r, secrets: secrets(sec), tensions: details(tensions, "ten-" + l.id), personnages: (personnages || []).filter(pnjVu),
    familles: visib(`chap-familles-${pid}`, false) ? familles : [],
    description: visib("desc-lieu-" + l.id, true) ? l.description : "", histoire: visib("hist-lieu-" + l.id, true) ? l.histoire : "",
    lieuxNotables: (lieuxNotables || []).filter(s => visib("sl-" + s.id, true) && (!estPiece(l, s) || visib("sl-" + s.dans, true))).map(s => ({
      id: s.id, dans: s.dans, nom: s.nom, type: s.type, utilite: s.utilite, image: s.image, description: visib("desc-sl-" + s.id, true) ? s.description : "",
      pnj: (s.pnj || []).filter(pnjVu), secrets: secrets(s.secrets), details: details(s.details, "sld-" + s.id)
    }))
  };
}
/* Le relief d'un pays, sans ses noms tant que le MJ ne les a pas ouverts. */
function projPays(d, pid) {
  const noms = visib("noms-" + pid, false);
  const zone = (r, i) => { if (noms) { const x = nettoyer(r); if (x.pays && !visib("pays-" + x.pays, false)) delete x.pays; return x; }
    return { id: ("z" + i).padEnd(r.id.length, "_"), nom: "", couleur: r.couleur, bord: r.bord, label: r.label, taille: r.taille, poly: r.poly, polys: r.polys, biome: r.biome }; };
  const out = {
    id: d.id, nom: d.nom, estMonde: d.estMonde, transports: d.transports, modificateurs: d.modificateurs, calendrier: d.calendrier,
    iles: (d.iles || []).map(i => { const { description, population, ...r } = i; if (!noms) { delete r.nom; if (r.zones) r.zones = r.zones.map(z => ({ ...z, nom: undefined })); } return r; }),
    labels: noms ? d.labels : [], voisins: (d.voisins || []).map(v => noms ? v : { ...v, nom: "", sous: undefined, label: undefined }),
    regions_carte: d.regions_carte && d.regions_carte.map(zone), regions: d.estMonde ? (d.regions || []).map(zone) : undefined,
    portails: noms ? nettoyer(d.portails || []) : []
  };
  if (d.biomesRegions) { // le relief se peint autour des lieux : on n'en donne que le terrain, ni nom ni région
    out.biomesRegions = {}; out.terrains = (d.lieux || []).map(l => ({ pos: l.pos, biome: d.biomesRegions[l.region] || "terre" }));
  }
  const mer = (d.routes || []).filter(r => r.type === "maritime"), km = mer.length ? mer.reduce((s, r) => s + r.km / polyLength(r.points), 0) / mer.length : null;
  out.reglages = { ...(d.reglages || {}), ...(km ? { kmParUnite: km } : {}) };
  out.routes = (d.routes || []).filter(r => visib("lieu-" + r.de, true) && visib("lieu-" + r.a, true));
  return out;
}
/* Un personnage caché, posé sur la table, se montre sans rien dire de lui : son image part réduite et sans nom de fichier. */
const apercus = new Map();
function imageInconnu(p) {
  if (!visib("inc-" + p.id, true)) return "";
  const s = (S.seance.images || {})[p.id], i = (p.galerie || []).indexOf(s);
  if (i >= 0 && visib(`img-${p.id}-${i + 1}`, true)) return s;
  return visib(`img-${p.id}-0`, true) ? (p.joueurs || {}).image || p.portrait || `images/pnj/${p.id}.jpg` : "";
}
const cachesEnScene = () => { const s = S.seance, f = s.formes || {}, un = id => S.pays.codex.personnages.find(p => p.id === id);
  return [...s.pnj.filter(id => !f[id] && !pnjVu(id)).map(un).filter(Boolean).map(imageInconnu), ...Object.keys(f).filter(id => !pnjVu(id)).map(id => imageForme((un(id) || {}).forme || {}, f[id]))].filter(Boolean); };
async function preparerApercus() {
  await Promise.all(cachesEnScene().filter(src => !apercus.has(src)).map(async src => {
    try {
      const im = new Image(); im.src = src; await im.decode();
      const l = Math.min(360, im.naturalWidth), c = document.createElement("canvas"); c.width = l; c.height = Math.round(l * im.naturalHeight / im.naturalWidth);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); apercus.set(src, c.toDataURL("image/jpeg", .78));
    } catch (e) { console.error("Portrait inconnu :", e); }
  }));
}
const FICHES_CODEX = [["races", "race", "rac"], ["bestiaire", "bete", "bet"], ["artefacts", "art", "art"], ["esprits", "esp", "esp"]];
export function projeter() {
  const m = new Map(), cx = S.pays.codex, pose = (id, doc, o) => m.set(id, clone(o === undefined ? doc : { ...doc, _o: o }));
  Object.entries(S.paysData).forEach(([pid, d], o) => {
    if (!visib("pays-" + pid, false)) return;
    pose("pays:" + pid, projPays(d, pid), o);
    (d.lieux || []).forEach((l, i) => { if (visib("lieu-" + l.id, true)) pose(`lieu:${pid}:${l.id}`, projLieu(l, pid), i); });
  });
  cx.personnages.forEach((p, i) => { if (visib("pnj-" + p.id, !p.mjOnly)) pose("pnj:" + p.id, projPnj(p), i); });
  for (const [ch, v, det] of FICHES_CODEX) (cx[ch] || []).forEach((x, i) => {
    if (!visib(`${v}-${x.id}`, !x.mjOnly)) return;
    const r = { ...nettoyer({ ...x, mjOnly: undefined, details: [] }), details: details(x.details, `${det}-${x.id}`) };
    if (!visib(`desc-${v}-${x.id}`, true)) for (const k of ["description", "origine", "pouvoirs", "proprietaire", "localisation", "lie"]) if (ch === "artefacts" || k === "description") r[k] = "";
    pose(`codex:${ch}:${x.id}`, r, i);
  });
  (cx.chronologie || []).forEach((e, i) => { const k = e.id || `chr-${i}`; if (visib(k.startsWith("chr-") ? k : "chr-" + k, !e.mj)) pose("chrono:" + k, { ...nettoyer(e), id: k, lieux: (e.lieux || []).filter(id => visib("lieu-" + id, true)) }, i); });
  if (visib("chap-geographie", false) && cx.geographie) pose("chap:geographie", { ...nettoyer(cx.geographie), territoires: cx.geographie.territoires.filter((t, i) => visib(`geo-${i}`, true)).map(t => nettoyer(t)) });
  for (const p of cx.pays_codex || []) {
    let un = false;
    for (const ch of ["lois", "religions", "politique", "economie", "armees", "familles"]) {
      if (!visib(`chap-${ch}-${p.id}`, false)) continue;
      const src = (cx[ch] || {})[p.id], P = S.paysData[p.id] || {}; if (!src && ch !== "familles") continue;
      const d = nettoyer(src || {}); un = true;
      if (ch === "lois") d.sections = d.sections.filter((s, i) => visib(`lois-${p.id}-${i}`, true));
      if (ch === "religions" && !visib(`rel-evol-${p.id}`, true)) d.eglise.evolution = "";
      if (ch === "religions") {
        if (!visib(`rel-${p.id}-preceptes`, true)) delete d.eglise.preceptes;
        for (const [liste, cle] of [["tenues", "tenue"], ["masques", "masque"], ["bijoux", "bijou"]]) if (d.eglise[liste]) d.eglise[liste] = d.eglise[liste].filter(m => visib(`${cle}-${p.id}-${m.id}`, false));
        if (d.eglise.sections) d.eglise.sections = d.eglise.sections.filter(s => visib(`rel-${p.id}-${s.id}`, true));
        if (!visib(`rel-union-${p.id}`, p.id !== "dremora")) delete d.union;
      }
      if (ch === "politique" && !visib(`pol-dyn-${p.id}`, true)) d.dynastie.texte = "";
      if (ch === "economie" && !visib(`eco-guilde-${p.id}`, true)) d.guilde.texte = "";
      if (ch === "familles") { d.familles = nettoyer(P.familles || []); d.blasonsInstitutions = nettoyer(P.blasonsInstitutions || []); }
      pose(`chap:${ch}:${p.id}`, d);
    }
    if (un) pose("payscodex:" + p.id, nettoyer(p));
  }
  const famOuverte = id => visib("fam-" + id, false);
  (cx.lignees || []).filter(f => famOuverte(f.id)).forEach((f, i) => { const x = projFamille(f, famOuverte); if (x) pose("famille:" + f.id, x, i); });
  (cx.groupes || []).filter(g => visib("grp-" + g.id, false)).forEach((g, i) => pose("groupe:" + g.id, projGroupe(g, details), i));
  (cx.livres || []).forEach((l, i) => { if (visib("livre-" + l.id, false)) pose("livre:" + l.id, nettoyer({ ...l, vente: undefined }), i); });
  if (visib("onglet-meca", false) && S.mecaData.alchimie) pose("meca:alchimie", nettoyer(S.mecaData.alchimie));
  D.objets.forEach((o, i) => { if (visib("obj-" + o.id, false)) pose("objet:" + o.id, { id: o.id, nom: o.nom, titre: o.titre, description: o.description, image: o.image, porteur: o.porteur, quantite: o.quantite, pieces: o.pieces, dons: o.dons, depuis: o.depuis, infos: details(o.infos, "oi-" + o.id) }, i); });
  const k = S.cal;
  if (k && k.mois) {
    const l = (k.evenements || []).filter(e => visib("cal-" + e.id, !!e.ouvert));
    pose("calendrier", { mois: k.mois, joursParMois: k.joursParMois, dates: k.dates || {}, lune: k.lune, regleLune: visib(REGLE_LUNE.cle, false) ? REGLE_LUNE.texte : undefined });
    l.forEach((e, i) => { const { ouvert, origine, ref, ...r } = nettoyer(e); pose("cal:" + e.id, r, i); });
  }
  for (const [pj, d] of Object.entries(dossiersAPublier())) pose("signal:" + pj, { e: empreinte(d) }); // le contenu passe par « dossiers », lu avec le lien du joueur
  if (S.musique && S.musique.fichier) pose("musique", S.musique);
  const s = S.seance, q = s.lieu && lieuDe(s.lieu);
  const lieuOk = s.lieu && q && visib("lieu-" + q.parent, true) && (q.parent === s.lieu || visib("sl-" + s.lieu, true)) && (!q.dans || visib("sl-" + q.dans, true));
  pose("scene", { pjs: (s.pjs || []).filter(pnjVu), pnj: s.pnj.filter(id => !(s.formes || {})[id]).map((id, i) => pnjVu(id) ? id : "?p" + i),
    inconnus: Object.fromEntries(s.pnj.filter(id => !(s.formes || {})[id]).map((id, i) => [id, i]).filter(([id]) => !pnjVu(id)).map(([id, i]) => { const p = S.pays.codex.personnages.find(x => x.id === id); return ["?p" + i, (p && apercus.get(imageInconnu(p))) || ""]; })), lieu: lieuOk ? s.lieu : null, texte: s.texte || "",
    // Une transformation se voit à la table, même si la personne n'est pas connue : alors sans son nom ni son identifiant.
    formes: Object.entries(s.formes || {}).map(([id, etat], i) => [S.pays.codex.personnages.find(p => p.id === id), etat, i]).filter(([p]) => p && p.forme)
      .map(([p, etat, i]) => ({ id: pnjVu(p.id) ? p.id : "?" + i, nom: pnjVu(p.id) ? (p.joueurs || {}).nom || p.nom : "Un garou inconnu", image: (pnjVu(p.id) ? imageForme(p.forme, etat) : apercus.get(imageForme(p.forme, etat))) || "", libre: etat === "libre" })),
    images: Object.fromEntries(Object.entries(s.images || {}).filter(([id, src]) => pnjVu(id) && !((S.pays.codex.personnages.find(p => p.id === id).galerie || []).some((g, i) => g === src && !visib(`img-${id}-${i + 1}`, true))))) });
  return m;
}

/* Publie la différence entre ce qui est révélé et ce qui est en ligne. */
let minut, enCours = Promise.resolve();
export function publierBientot() { if (!D.mjPret) return; clearTimeout(minut); minut = setTimeout(() => { enCours = enCours.then(publier); }, 150); }
async function publier() {
  if (!D.mjPret || !S.mj) return;
  try {
    await publierDossiers(); await preparerApercus();
    const cible = projeter(), avant = D.vue;
    const plus = [...cible].filter(([id, doc]) => !avant.has(id) || stable(avant.get(id)) !== stable(doc)).map(([id, doc]) => ({ id, doc }));
    const moins = [...avant.keys()].filter(id => !cible.has(id));
    await D.B.retirer("vue", moins); // on cache d'abord, on révèle ensuite
    await D.B.ecrire("vue", plus);
    D.vue = cible;
  } catch (e) { console.error(e); toast("⚠ Pas envoyé aux joueurs : " + e.message); }
}

/* Les dossiers partent avant les signaux de « vue », pour que le joueur relise la bonne version. */
async function publierDossiers() {
  try {
    const l = Object.entries(dossiersAPublier()).filter(([id, doc]) => stable(D.dossiers.get(id)) !== stable(doc)).map(([id, doc]) => ({ id, doc: clone(doc) }));
    await D.B.ecrire("dossiers", l); l.forEach(r => D.dossiers.set(r.id, r.doc));
  } catch (e) { console.error(e); toast("⚠ Fiche pas envoyée au joueur : " + e.message); }
}
async function lireDossier() { if (!S.mj && D.pj) try { D.dossier = (await D.B.lireDossier(D.pj, D.code)) || null; } catch (e) { console.error("Dossier :", e); } }

/* ─────────────── Côté joueur : reconstruire le site avec ce qui est révélé ─────────────── */
function depuisVue() {
  const tri = pre => [...D.vue].filter(([id]) => id.startsWith(pre)).map(([id, doc]) => [id.slice(pre.length), clone(doc)]).sort((a, b) => (a[1]._o || 0) - (b[1]._o || 0));
  const un = id => clone(D.vue.get(id));
  const cx = { personnages: tri("pnj:").map(x => x[1]), chronologie: tri("chrono:").map(x => x[1]), pays_codex: tri("payscodex:").map(x => x[1]), lignees: tri("famille:").map(x => x[1]), groupes: tri("groupe:").map(x => x[1]) };
  for (const [ch] of FICHES_CODEX) cx[ch] = tri(`codex:${ch}:`).map(x => x[1]);
  for (const ch of ["lois", "religions", "politique", "economie", "armees", "familles"]) cx[ch] = Object.fromEntries(tri(`chap:${ch}:`));
  cx.livres = tri("livre:").map(x => x[1]);
  if (D.vue.has("chap:geographie")) cx.geographie = un("chap:geographie");
  const familles = Object.values(cx.familles).flatMap(f => f.familles || []);
  S.brut = {};
  for (const [pid, d] of tri("pays:")) S.brut[pid] = { ...d, familles, blasonsInstitutions: [], lieux: tri(`lieu:${pid}:`).map(x => x[1]) };
  if (!Object.keys(S.brut).length) S.brut["iles-saintes"] = { id: "iles-saintes", nom: "", vide: true, lieux: [], iles: [], routes: [], transports: [], modificateurs: [], familles };
  (S.brut["iles-saintes"] || Object.values(S.brut)[0]).codex = cx;
  S.mecaData.alchimie = un("meca:alchimie") || null;
  D.objets = tri("objet:").map(x => x[1]);
  S.cal = { ...(un("calendrier") || {}), evenements: tri("cal:").map(x => x[1]) };
  S.seance = rangerScene({ pnj: [], lieu: null, images: {}, texte: "", ...(un("scene") || {}) });
}
/* ─────────────── Côté MJ : la source complète, plus l'atelier (textes joueurs, ajouts, objets) ─────────────── */
function depuisAtelier() {
  S.brut = clone(S.brutComplet);
  const base = S.brut["iles-saintes"], ps = base.codex.personnages; D.objets = [];
  S.cal = { evenements: [], ...clone(base.codex.calendrier), dates: (D.prive.get("calendrier") || {}).dates || {}, lune: (D.prive.get("calendrier") || {}).lune };
  for (const [id, d] of [...D.prive].sort((a, b) => (a[1].ordre || 999) - (b[1].ordre || 999))) {
    const [genre, cle] = id.split(/:(.*)/), infos = (d.infos || []).map(i => ({ ...i, mj: true }));
    if (genre === "fiche") {
      const p = ps.find(x => x.id === cle);
      if (p) { p.joueurs = { nom: d.nom, titre: d.titre, race: d.race, description: d.description, image: d.image }; p.details = [...(p.details || []), ...infos]; p.noteMJ = d.noteMJ; p.forme = d.forme; if (d.galerie) p.galerie = [...(p.galerie || []), ...d.galerie]; if (d.caractere) p.caractere = d.caractere; if (d.statut) p.statut = d.statut; }
      else ps.push({ id: cle, nom: d.nom, titre: d.titre, origine: d.origine, race: d.race, statut: d.statut, caractere: d.caractere, portrait: d.image || `images/pnj/${cle}.jpg`, description: d.description, details: infos, galerie: d.galerie || [], secrets: [], lieux: [], noteMJ: d.noteMJ, forme: d.forme, ajout: true });
    } else if (genre === "sl") {
      for (const b of Object.values(S.brut)) { const l = (b.lieux || []).find(x => x.id === d.parent); if (l) (l.lieuxNotables = l.lieuxNotables || []).push({ id: cle, nom: d.nom, type: d.type, utilite: d.titre, description: d.description, image: d.image, dans: d.dans, details: infos, noteMJ: d.noteMJ, ajout: true }); }
    } else if (genre === "cal") { // une date ajoutée, ou une date d'origine corrigée
      const l = S.cal.evenements, i = l.findIndex(x => x.id === cle); if (i < 0) l.push(d); else l[i] = { ...d, origine: true };
    } else if (genre === "groupe") { // un groupe ajouté, ou un groupe d'origine corrigé
      const l = base.codex.groupes, i = l.findIndex(x => x.id === cle), g = { ...d, id: cle, actif: d.actif === null ? undefined : d.actif }; if (i < 0) l.push(g); else l[i] = { ...l[i], ...g };
    } else if (genre === "objet") D.objets.push({ ...d, id: cle, infos });
  }
  // Où se trouve un personnage, quand le MJ l'a déplacé : son origine, elle, ne change pas.
  for (const p of ps) { const o = D.prive.get("ou:" + p.id); if (o) p.ou = { pays: o.pays || "", region: o.region || "" }; }
}
export function composer() {
  if (S.mj) depuisAtelier(); else depuisVue();
  assembler();
  S.pays = S.paysData[S.paysActifId] || S.paysData.dremora || Object.values(S.paysData)[0];
  S.paysActifId = Object.keys(S.paysData).find(k => S.paysData[k] === S.pays);
  initPays();
}

/* ─────────────── Affichage : redessiner sans déranger ─────────────── */
const enSaisie = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== "checkbox" && !/^de-/.test(a.id) && a.closest("#seance, #joueur"); };
let attente = false;
document.addEventListener("focusout", () => setTimeout(() => { if (attente && !enSaisie()) rafraichir(); }, 80));
export function rafraichir(carte) {
  if (carte) { renderCarte(); renderLegende(); remplirRecherche(); remplirChoixPays(); }
  majOnglets(); majChapitres(); majBoutonMJ();
  if (enSaisie()) { attente = true; return; }
  attente = false;
  const z = $(`#${S.vue}-contenu`), haut = z ? z.scrollTop : 0;
  S._codexPerime = true;
  if (S.vue === "codex") { const a = $("#codex-nav a.actif"); if (a) renderChapitre(a.dataset.ch); }
  if (S.vue === "seance") renderSeance();
  if (S.vue === "joueur") renderJoueur();
  if (S.vue === "lignees") renderLignees();
  if (S.vue === "groupes") renderGroupes();
  if (S.vue === "bibliotheque") renderBibliotheque();
  if (S.vue === "calendrier") renderCalendrier();
  if (S.vue === "meca" && S.mecaData.alchimie) renderMeca();
  if (z) z.scrollTop = haut;
  const p = $("#panneau");
  if (p.classList.contains("ouvert") && S._panneau) {
    const [f, id, retour] = S._panneau, y = p.scrollTop; fermerPanneau();
    ({ lieu: ouvrirLieu, sl: ouvrirSousLieu, pnj: ouvrirPnj })[f](id, retour); p.scrollTop = y;
  }
}
const ONGLET_DE = { scene: "seance", pnj: "codex", codex: "codex", chrono: "codex", chap: "codex", objet: "joueur", lieu: "carte", pays: "carte", famille: "lignees", groupe: "groupes", meca: "meca", livre: "bibliotheque", cal: "calendrier", calendrier: "calendrier" };
function annoncer(avant) {
  const neufs = [...D.vue].filter(([id, d]) => !avant.has(id) || stable(avant.get(id)) !== stable(d));
  for (const [id, d] of neufs) {
    const g = id.split(":")[0], o = ONGLET_DE[g]; if (!o) continue;
    if (o !== S.vue) { const b = $("#ong-" + o); if (b) b.classList.add("neuf"); }
    toast(g === "calendrier" ? "📅 La date du jour a changé." : g === "scene" ? "🎲 La scène change." : d.nom ? `${avant.has(id) ? "✨ Du nouveau : " : "🔓 Révélé : "}${d.nom}` : "✨ Du nouveau dans le Codex.");
  }
  return neufs;
}

/* ─────────────── Lecture et écoute ─────────────── */
const enMap = l => new Map(l.map(r => [r.id, r.doc]));
async function relire(t, muet) {
  if (t === "vue") {
    if (S.mj) return; // le MJ publie, il ne se relit pas
    const avant = D.vue; D.vue = enMap(await D.B.lire("vue"));
    try { localStorage.setItem("asterre-vue", JSON.stringify([...D.vue])); } catch (e) {}
    const touche = [...new Set([...avant.keys(), ...D.vue.keys()])].filter(id => stable(avant.get(id)) !== stable(D.vue.get(id)));
    if (!muet || touche.includes("musique")) appliquerMusique();
    if (!touche.filter(id => id !== "musique").length) return;
    const signe = touche.includes("signal:" + D.pj); if (signe) await lireDossier();
    composer(); if (muet) return;
    rafraichir(touche.some(id => /^(lieu|pays)/.test(id))); annoncer(avant);
    if (signe) { toast("📋 Ta fiche a changé."); if (S.vue !== "joueur") $("#ong-joueur").classList.add("neuf"); }
  } else if (t === "fiches") {
    for (const f of await D.B.lire("fiches")) {
      D.fiches[f.pj] = clone(f.doc);
      if (Object.keys(f.doc).length) S.fichesJoueur[f.pj] = Object.assign(S.fichesJoueur[f.pj] || {}, clone(f.doc), clone(aEnvoyer[f.pj]) || {}); // même objet : une saisie en cours continue
      else if (peutEditer(f.pj) && S.fichesJoueur[f.pj]) pousserFiche(f.pj); // fiche déjà remplie sur cet appareil : on la met en ligne
    }
    majTerrain(muet); majVerdict();
    if (!muet && S.vue === "joueur") rafraichir();
  } else if (t === "des") appliquerDes(await D.B.lireDes(), muet);
}
function etat(ok) { D.etat = ok ? "ok" : "non"; majBoutonMJ(); }
export function lireLien() {
  const h = new URLSearchParams(location.hash.slice(1)), j = h.get("joueur");
  if (PJS[j]) { try { localStorage.setItem("asterre-lien", JSON.stringify({ pj: j, code: h.get("code") || "" })); } catch (e) {} history.replaceState(null, "", location.pathname + location.search); }
  try { const l = JSON.parse(localStorage.getItem("asterre-lien") || "null"); if (l && PJS[l.pj]) { D.pj = l.pj; D.code = l.code; S.joueur.perso = l.pj; } } catch (e) {}
}
export async function demarrer() {
  lireLien();
  if (D.mode === "ferme") return;
  try { D.vue = new Map(JSON.parse(localStorage.getItem("asterre-vue") || "[]")); } catch (e) {} // dernière vue connue, si le réseau manque
  try {
    D.B = D.mode === "ligne" ? await moteurLigne() : moteurEssai();
    D.vue = enMap(await D.B.lire("vue"));
  } catch (e) { console.error("Direct :", e); D.etat = "non"; }
}
export async function suivre() {
  if (!D.B) return;
  await lireDossier();
  const tout = muet => Promise.all(["vue", "fiches", "des"].map(t => relire(t, muet))).catch(e => { console.error(e); etat(false); });
  await tout(true);
  const m = {}; let premier = true;
  D.B.ecouter(t => { clearTimeout(m[t]); m[t] = setTimeout(() => relire(t).catch(() => etat(false)), 90); },
    ok => { etat(ok); if (ok && !premier) tout(); premier = false; });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tout(); }); // téléphone rallumé : rattraper ce qui a changé
  addEventListener("online", () => tout()); addEventListener("pagehide", envoyerFiches);
}
/* Relie le mode MJ (données déchiffrées) à l'atelier en ligne. Faux si le compte MJ n'est pas connecté. */
export async function ouvrirMJ() {
  D.mjPret = false;
  try {
    if (!D.B || !(await D.B.estMJ())) return false;
    [D.prive, D.vue, D.codes] = [enMap(await D.B.lire("prive")), enMap(await D.B.lire("vue")), await D.B.lire("codes")];
    try { D.dossiers = enMap(await D.B.lire("dossiers")); } catch (e) { console.error("Dossiers :", e); }
  } catch (e) { console.error(e); toast("⚠ Direct : " + e.message); return false; }
  const e = D.prive.get("etat") || {}, s = D.prive.get("scene") || {};
  S.reveals = new Set(e.reveals || []); S.masques = new Set(e.masques || []);
  S.seance = rangerScene({ pnj: s.pnj || [], pjs: s.pjs, lieu: s.lieu || null, images: s.images || {}, texte: s.texte || "", formes: s.formes || {} });
  S.musique = (D.prive.get("musique") || {}).fichier ? clone(D.prive.get("musique")) : null; appliquerMusique();
  D.mjPret = true; composer(); publierBientot();
  return true;
}

/* ─────────────── Écritures du MJ ─────────────── */
export async function ecrirePrive(id, doc) {
  if (!D.mjPret) { toast("Connecte d'abord le direct (bouton en haut)."); return false; }
  try { await D.B.ecrire("prive", [{ id, doc }]); D.prive.set(id, clone(doc)); publierBientot(); return true; }
  catch (e) { console.error(e); toast("⚠ Pas enregistré : " + e.message); return false; }
}
export async function retirerPrive(id) {
  try { await D.B.retirer("prive", [id]); D.prive.delete(id); publierBientot(); return true; } catch (e) { toast("⚠ " + e.message); return false; }
}
export const sauverEtat = () => ecrirePrive("etat", { reveals: [...S.reveals], masques: [...S.masques] });
export const sauverScene = () => ecrirePrive("scene", { pnj: S.seance.pnj, pjs: S.seance.pjs || [], lieu: S.seance.lieu, images: S.seance.images, texte: S.seance.texte || "", formes: S.seance.formes || {} });

/* ─────────────── Fiches et dés ─────────────── */
export const peutEditer = pj => S.mj ? D.mjPret : !!D.pj && D.pj === pj;
const aEnvoyer = {}; let mf;
export function pousserFiche(pj) {
  if (!D.B || !pj || !peutEditer(pj)) return;
  const f = S.fichesJoueur[pj], a = D.fiches[pj] || {};
  const m = Object.fromEntries(Object.entries(f).filter(([k, v]) => stable(v) !== stable(a[k])));
  if (!Object.keys(m).length) return;
  aEnvoyer[pj] = clone(m); clearTimeout(mf); mf = setTimeout(envoyerFiches, 350);
}
async function envoyerFiches() {
  for (const pj of Object.keys(aEnvoyer)) {
    const m = aEnvoyer[pj]; delete aEnvoyer[pj];
    try { await D.B.ecrireFiche(pj, D.code, m); D.fiches[pj] = { ...D.fiches[pj], ...m }; } catch (e) { toast("⚠ Fiche pas enregistrée : " + e.message); }
  }
}
export const peutLancer = () => !!D.B && (S.mj ? D.mjPret : !!D.pj);
export async function lancerEnLigne(n, faces, mod) {
  try { await D.B.lancer(S.mj ? "mj" : D.pj, D.code, n, faces, mod); await relire("des", true); return true; } catch (e) { toast("⚠ Jet impossible : " + e.message); }
}
