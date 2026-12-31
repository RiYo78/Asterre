/* ASTERRE — lune.js · Phases de la lune (un cycle par mois) et ce que la pleine lune change pour les maudits. */
import { S } from "./etat.js?v=49";

const cal = () => S.cal || {};
const nbJours = () => cal().joursParMois || 30;
/* Réglée par le MJ : premier soir de pleine lune dans le mois, et nombre de nuits. */
export const reglageLune = () => ({ jour: 15, nuits: 1, ...(cal().lune || {}) });
const PHASES = [["🌕", "Pleine lune"], ["🌖", "Lune décroissante"], ["🌗", "Dernier quartier"], ["🌘", "Dernier croissant"], ["🌑", "Nouvelle lune"], ["🌒", "Premier croissant"], ["🌓", "Premier quartier"], ["🌔", "Lune croissante"]];
export function phase(j) {
  const n = nbJours(), { jour, nuits } = reglageLune(), d = ((j - jour) % n + n) % n, pleine = d < nuits;
  let i = Math.round(d / n * 8) % 8; if (!pleine && i === 0) i = d < n / 2 ? 1 : 7; if (pleine) i = 0;
  return { icone: PHASES[i][0], nom: PHASES[i][1], pleine, avant: pleine ? 0 : n - d };
}
/* La nuit que vit la table : la partie des Îles Saintes a sa propre date. */
export function pleineLune() {
  const d = (cal().dates || {})[(S.seance.pnj || []).some(id => id === "mei" || id === "sky") ? "525" : "305"];
  return !!d && phase(d.j).pleine;
}
/* Pleine lune : le score de contrôle d'un maudit est divisé par deux, arrondi au-dessus. */
export const espritForme = f => pleineLune() ? Math.ceil(+f.esprit / 2) : +f.esprit;
/* La règle, cachée aux joueurs tant que le MJ ne la révèle pas : une seule coche, partagée avec la fiche des Garous. */
export const REGLE_LUNE = { cle: "rac-garous-lune", texte: "À la pleine lune, le contrôle des maudits est divisé par 2." };
/* Une forme maudite peut avoir une seconde image, quand elle échappe à tout contrôle. */
export const imageForme = (f, etat) => (etat === "libre" && f.imageLibre) || f.image;
