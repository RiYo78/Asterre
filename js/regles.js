/* ASTERRE — regles.js · Règles des fiches de personnage : aptitudes, tranches d'âge, scores de jet, entraînement, XP des savoirs. Aucun affichage ici. */

const A = (id, nom, texte, exemple, plus) => ({ id, nom, texte, exemple, ...plus });
export const RUBRIQUES = [
  { id: "constitution", nom: "Constitution", couleur: "#7e2a2a", apts: [
    A("vitalite", "Vitalité", "Robustesse et santé : les dégâts qu'on peut encaisser.", "Tenir debout après un coup, résister au froid."),
    A("esprit", "Esprit", "Résister aux capacités psychiques.", "Repousser une voix dans sa tête."),
    A("recuperation", "Récupération", "La vitesse pour guérir et se remettre d'une maladie.", "Se relever après une fièvre.")] },
  { id: "force", nom: "Force", couleur: "#8f6a1c", apts: [
    A("athletisme", "Athlétisme", "Courir, sauter, escalader.", "Grimper un mur, retenir une porte."),
    A("combat", "Combat", "Se battre au corps à corps, avec ou sans arme.", "Se dégager d'une prise."),
    A("archerie", "Archerie", "Tirer et lancer.", "Lancer une pierre sur une cible.")] },
  { id: "dexterite", nom: "Dextérité", couleur: "#58929c", apts: [
    A("agilite", "Agilité", "Rapidité et grâce des mouvements.", "Esquiver, garder l'équilibre."),
    A("furtivite", "Furtivité", "Se déplacer sans être vu, voler.", "Se cacher, prendre une clé."),
    A("finesse", "Finesse", "Les tâches délicates.", "Crocheter une serrure, défaire un nœud.")] },
  { id: "intelligence", nom: "Intelligence", couleur: "#396a75", apts: [
    A("apprentissage", "Apprentissage", "Apprendre et mémoriser.", "Retenir un plan, une chanson."),
    A("logique", "Logique", "Résoudre une énigme, comprendre un mécanisme.", "Ouvrir une boîte à secret."),
    A("magie", "Magie", "Lancer des sorts, manipuler la magie.", "Garder le contrôle d'un sort.")] },
  { id: "sagesse", nom: "Sagesse", couleur: "#5f7d49", apts: [
    A("perception", "Perception", "Remarquer les détails cachés.", "Entendre des pas, voir une trappe."),
    A("survie", "Survie", "Connaître la nature, s'orienter, suivre une piste.", "Retrouver son chemin en forêt."),
    A("meditation", "Méditation", "Rester calme et concentré, récupérer la magie.", "Calmer sa peur.")] },
  { id: "social", nom: "Social", couleur: "#8a5aa0", apts: [
    A("persuasion", "Persuasion", "Influencer par le dialogue.", "Convaincre un adulte."),
    A("intimidation", "Intimidation", "Obtenir par la menace ou la force.", "Faire reculer quelqu'un."),
    A("empathie", "Empathie", "Comprendre ce que l'autre ressent.", "Consoler, voir que quelqu'un a peur."),
    A("seduction", "Séduction", "Séduire son interlocuteur.", "", { ageMin: 18 })] }
];
export const aptitudesDe = (r, age) => r.apts.filter(a => age >= (a.ageMin || 0));
export const aptitude = id => RUBRIQUES.flatMap(r => r.apts).find(a => a.id === id);

/* Points par rubrique, maximum par aptitude et heures par jour, selon la tranche d'âge. */
export const TRANCHES = [
  { de: 0, nom: "De 3 à 7 ans", points: 60, max: 40, h: { total: 2, etude: 2, physique: 1, magie: 1 } },
  { de: 7, nom: "De 7 à 11 ans", points: 75, max: 45, h: { total: 3, etude: 3, physique: 2, magie: 1 } },
  { de: 11, nom: "De 11 à 15 ans", points: 90, max: 50, h: { total: 4, etude: 4, physique: 2, magie: 2 } },
  { de: 15, nom: "De 15 à 18 ans", points: 105, max: 60, h: { total: 6, etude: 5, physique: 3, magie: 2 } },
  { de: 18, nom: "18 ans et plus", points: 120, max: 70, h: { total: 8, etude: 6, physique: 4, magie: 3 } }
];
export const rangTranche = age => TRANCHES.reduce((r, t, i) => age >= t.de ? i : r, 0);
export const tranche = age => TRANCHES[rangTranche(age)];
/* ── Jets : au dé 100, faire égal ou moins que le score. ── */
export const DIFFICULTES = [["Facile", 20], ["Normale", 0], ["Difficile", -20], ["Très difficile", -40]];
export const RANGS = ["Aucun", "Novice", "Adepte", "Expert", "Maître"];
export const MAITRISE = [0, 10, 20, 25, 30];
/* Cœurs en plus du sien : chacun ajoute ce bonus aux jets des aptitudes citées, selon la tranche d'âge. */
export const COEURS = { apts: ["vitalite", "recuperation", "athletisme", "combat"], bonus: [5, 6, 7, 8, 10] };
export const bonusCoeurs = (id, pleins, age) => COEURS.apts.includes(id) ? Math.max(0, pleins - 1) * COEURS.bonus[rangTranche(age)] : 0;
export const borner = s => Math.max(5, Math.min(95, s));
/* Table d'écart : rang de l'action moins rang du personnage. null = impossible. */
export const scoreEcart = (rang, action) => { const e = action - rang; return e >= 3 ? null : e <= -2 ? 90 : { "-1": 70, 0: 50, 1: 30, 2: 10 }[e]; };
export const SCORE_SAVOIR = [10, 30, 50, 70, 90];
export const scoreSavoir = (rang, diff, plus = 0) => { const s = SCORE_SAVOIR[rang] + diff + plus; return s <= 0 ? null : borner(s); };
export function verdict(de, score, philie, phobie) {
  if (de <= (philie ? 15 : 5)) return { ok: true, crit: true, texte: de === 1 ? "Critique doré !" : "Réussite critique !" };
  if (de >= (phobie ? 86 : 96)) return { ok: false, crit: true, texte: de === 100 ? "Échec catastrophique !" : "Échec critique !" };
  return de <= score ? { ok: true, texte: "Réussi" } : { ok: false, texte: "Raté" };
}

/* ── Compétences ── */
export const TYPES_COMP = { etude: "Études", langue: "Langues", physique: "Physique et combat", magie: "Magies" };
export const categorie = c => c.type === "langue" ? "etude" : c.type;
/* Rang (0 à 4) d'après le dernier palier validé. */
export const rangComp = (c, n) => { const p = n ? c.paliers[n - 1] : null; return p ? Math.max(0, RANGS.indexOf(p.nom.split(" ")[0])) : 0; };

/* ── Savoirs ── */
export const THEMES = ["Religions", "Régions et lieux", "Peuples", "Créatures", "Histoire", "Personnes et familles", "Magie et objets"];
/* La monnaie, la même partout en Asterre : [clé, nom, valeur en euros]. Une bourse tient 100 pièces au plus. */
export const PIECES = [["or", "d'or", 1000], ["argent", "d'argent", 10], ["bronze", "de bronze", 1]];
export const MAX_BOURSE = 100;
/* Jet qui valide des heures d'entraînement : 1 à 10 elles comptent double, 11 à 90 telles quelles, 91 à 100 pour moitié. */
export const jetHeures = de => de <= 10 ? { fois: 2, texte: "Très bonne séance, les heures comptent double" } : de <= 90 ? { fois: 1, texte: "Bonne séance, les heures comptent normalement" } : { fois: .5, texte: "Séance difficile, les heures comptent pour moitié" };
export const GAINS = [["rumeur", "Entendre une rumeur", 2], ["lire", "Lire", 5], ["parler", "Parler avec quelqu'un qui sait", 5], ["journee", "Une journée sur place", 10], ["scene", "Un moment marquant", 20], ["quete", "Une quête", 50]];
export const SEUILS = [0, 20, 100, 300, 1000];
export const rangSavoir = s => s.maitre && s.xp >= SEUILS[4] ? 4 : SEUILS.slice(0, 4).reduce((r, x, i) => s.xp >= x ? i : r, 0);
