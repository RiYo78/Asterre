import * as bibliotheque from "./bibliotheque.js?v=40";
import * as calendrier from "./calendrier.js?v=40";
import * as carte_geometrie from "./carte/geometrie.js?v=40";
import * as carte_rendu from "./carte/rendu.js?v=40";
import { renderCarte, renderLegende } from "./carte/rendu.js?v=40";
import * as carte_vue from "./carte/vue.js?v=40";
import * as codex from "./codex.js?v=40";
import { construireCodex } from "./codex.js?v=40";
import * as direct from "./direct.js?v=40";
import { composer } from "./direct.js?v=40";
import * as edition from "./edition.js?v=40";
import * as donnees from "./donnees.js?v=40";
import { VERSION, deverrouillerMJ, remplirChoixPays } from "./donnees.js?v=40";
import * as dossier from "./dossier.js?v=40";
import * as fiche from "./fiche.js?v=40";
import * as regles from "./regles.js?v=40";
import * as etat from "./etat.js?v=40";
import { IS_BROWSER, S } from "./etat.js?v=40";
import * as joueur from "./joueur.js?v=40";
import { chargeFiches } from "./joueur.js?v=40";
import * as explorer from "./explorer.js?v=40";
import * as groupes from "./groupes.js?v=40";
import * as lignees from "./lignees.js?v=40";
import * as meca_alchimie from "./meca/alchimie.js?v=40";
import * as musique from "./musique.js?v=40";
import { initMusique } from "./musique.js?v=40";
import * as panneaux from "./panneaux.js?v=40";
import * as seance from "./seance.js?v=40";
import { chargerSeanceHash } from "./seance.js?v=40";
import * as ui from "./ui.js?v=40";
import { brancherUI, majOnglets, montrerVue, remplirRecherche } from "./ui.js?v=40";
import * as utils from "./utils.js?v=40";
import { $, esc } from "./utils.js?v=40";
import * as visibilite from "./visibilite.js?v=40";
import { majBoutonMJ } from "./visibilite.js?v=40";
import { chargeReglagesVoyage } from "./voyage/ui.js?v=40";
import * as voyage_moteur from "./voyage/moteur.js?v=40";
import * as voyage_ui from "./voyage/ui.js?v=40";

/* ══════════════════════════════════════════════════════════
   ASTERRE — Carte Interactive du Monde
   Joueurs : seulement ce que le MJ a révélé (direct.js). MJ : data/*.json.mj, déchiffrés.
   La carte est stylisée ; les durées de voyage se calculent
   sur les distances canoniques du graphe des routes.
   ══════════════════════════════════════════════════════════ */

async function boot() {
  try {
    S.monde = await (await fetch("data/monde.json?v=" + VERSION)).json();
    chargeFiches();
    await direct.demarrer(); // les données d'un joueur viennent du direct : seulement ce que le MJ a révélé
    S.paysActifId = localStorage.getItem("asterre-pays");
    composer();
  } catch (e) {
    console.error("Boot Asterre :", e);
    $("#chargement").innerHTML = "Impossible de lire les données.<br><small style='font-size:14px'>Détail : " + esc(String(e && e.message || e)) + "<br>Essayez un rechargement forcé (Ctrl+F5).</small>";
    return;
  }
  chargeReglagesVoyage();
  const vb = S.monde.vueMonde.viewBox;
  S.vb = { x: vb[0], y: vb[1], w: vb[2], h: vb[3] };
  S.vb0 = { ...S.vb };
  $("#titre-monde").textContent = S.monde.monde.toUpperCase();
  // Mode MJ conservé pendant la session de l'onglet : on redéchiffre avec la phrase mémorisée
  const phraseSession = sessionStorage.getItem("asterre-mj-phrase");
  if (phraseSession && !(await deverrouillerMJ(phraseSession))) sessionStorage.removeItem("asterre-mj-phrase");
  majBoutonMJ();
  renderCarte(); renderLegende(); construireCodex(); remplirRecherche(); brancherUI(); remplirChoixPays();
  try { S.musiques = (await (await fetch("data/musiques.json?v=" + VERSION)).json()).pistes || []; } catch (e) { S.musiques = []; }
  initMusique();
  majOnglets();
  if (S.mj) chargerSeanceHash();
  else montrerVue("seance"); // un joueur arrive sur la scène en cours
  $("#chargement").remove();
  await direct.suivre();
}

/* ─────────────── Lancement ─────────────── */
if (IS_BROWSER) {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
}

/* Accès console pour le débogage : window.ASTERRE.S, window.ASTERRE.chargerPays(…), etc. */
if (IS_BROWSER) window.ASTERRE = Object.assign({}, bibliotheque, calendrier, carte_geometrie, carte_rendu, carte_vue, codex, direct, donnees, dossier, edition, etat, explorer, fiche, groupes, regles, joueur, lignees, meca_alchimie, musique, panneaux, seance, ui, utils, visibilite, voyage_moteur, voyage_ui);
