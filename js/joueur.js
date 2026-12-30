/* ASTERRE — joueur.js · Espace Joueur : tête de fiche, inventaire, quêtes, journal, export/import. Le reste de la fiche est dans fiche.js. */
import { D, PJS, peutEditer, pousserFiche } from "./direct.js?v=34";
import { boutonAjouter, boutonModifier } from "./edition.js?v=34";
import { S } from "./etat.js?v=34";
import * as F from "./fiche.js?v=34";
import { pnj } from "./panneaux.js?v=34";
import { $, esc, toast } from "./utils.js?v=34";
import { cleDetail, cocheMJ, detailsHTML, visib } from "./visibilite.js?v=34";

/* Toujours le même objet pour un personnage : les boutons déjà affichés gardent la bonne fiche. */
export function ficheJ(pid) {
  const f = S.fichesJoueur[pid] = S.fichesJoueur[pid] || {}, vide = { ame: null, bourse: { or: 0, argent: 0, bronze: 0 }, inventaire: [], quetes: [], etats: [], journal: [] };
  for (const k in vide) if (f[k] === undefined) f[k] = vide[k];
  return f;
}
export function chargeFiches() { try { S.fichesJoueur = JSON.parse(localStorage.getItem("asterre-fiches") || "{}"); } catch (e) { S.fichesJoueur = {}; } }
export function sauveFiches() { try { localStorage.setItem("asterre-fiches", JSON.stringify(S.fichesJoueur)); } catch (e) {} pousserFiche(S.joueur.perso); }
/* Objets confiés par le MJ : image, description, et les points qu'il choisit de révéler. */
function objetsHTML(pid) {
  const l = D.objets.filter(o => S.mj && !o.porteur || o.porteur === pid || o.porteur === "groupe");
  return `<div class="carte-outil"><h4>🗝 Objets trouvés</h4>${boutonAjouter("objet", "Ajouter un objet", { porteur: pid })}
    ${l.length ? `<div class="grille-objets">${l.map(o => { const v = visib("obj-" + o.id, false); return `
      <article class="carte-objet ${v ? "" : "bete-mj"}">
        ${o.image ? `<img src="${esc(o.image)}" alt="${esc(o.nom)}" loading="lazy">` : ""}
        <div><b>${v ? "" : "🔒 "}${esc(o.nom)}${o.quantite > 1 ? ` × ${esc(o.quantite)}` : ""}</b>
        <small class="fell">${esc(o.titre || "")}${o.porteur === "groupe" ? " · au groupe" : ""}${!o.porteur ? " · à donner" : ""}</small>
        <p>${esc(o.description)}</p>${detailsHTML(o.infos, "oi-" + o.id)}
        ${S.mj && o.noteMJ ? `<p class="pt-cache">🔒 ${esc(o.noteMJ)}</p>` : ""}${cocheMJ("obj-" + o.id, false)}${boutonModifier("objet", o.id)}</div>
      </article>`; }).join("")}</div>` : `<p class="fell">Rien pour l'instant.</p>`}</div>`;
}
/* ═══════════════ PARTIE JOUEUR ═══════════════ */
export function renderJoueur() {
  const c = $("#joueur-contenu"), J = S.joueur;
  if (!J.perso) {
    const visibles = S.pays.codex.personnages.filter(p => S.mj || PJS[p.id]).sort((a, b) => !!PJS[b.id] - !!PJS[a.id]);
    c.innerHTML = `<h2>Espace Joueur</h2><div class="filet"></div>
      <p class="fell" style="max-width:640px;margin-bottom:16px">Choisissez votre personnage. Les fiches — inventaire, quêtes, entraînement — sont partagées en direct avec la table.</p>
      <input id="choix-perso" list="pnj-datalist-j" placeholder="Votre personnage…" autocomplete="off">
      <datalist id="pnj-datalist-j">${visibles.map(p => `<option value="${esc(p.nom)}">`).join("")}</datalist>
      <div class="grille-pnj" style="margin-top:18px">${visibles.slice(0, 12).map(p => `
        <div class="carte-pnj" data-choix="${p.id}" tabindex="0" role="button">
          <div class="portrait"><img src="${esc(p.portrait)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'Portrait à venir'}))"></div>
          <div class="infos"><b>${esc(p.nom)}</b><small>${esc(p.titre || "")}</small></div>
        </div>`).join("")}</div>`;
    const inp = c.querySelector("#choix-perso");
    inp.addEventListener("change", () => {
      const v = inp.value.trim().toLowerCase();
      const p = S.pays.codex.personnages.find(x => x.nom.toLowerCase() === v) || S.pays.codex.personnages.find(x => x.nom.toLowerCase().includes(v));
      if (p) { J.perso = p.id; renderJoueur(); } else toast("Personnage introuvable.");
    });
    c.querySelectorAll("[data-choix]").forEach(k => k.addEventListener("click", () => { J.perso = k.dataset.choix; renderJoueur(); }));
    return;
  }
  const pn = pnj(J.perso), f = ficheJ(J.perso), lecture = !!D.B && !peutEditer(J.perso);
  if (!pn) { c.innerHTML = `<h2>Espace Joueur</h2><div class="filet"></div><p class="fell">Votre personnage n'est pas encore ouvert par le Maître du Jeu.</p>`; return; }
  const sienne = S.mj || D.pj === J.perso, age = F.ageDe(J.perso); // compétences et savoirs : seulement les siens
  const sous = [["fiche", "📋 Fiche"], ...(sienne ? [["competences", "⚔ Compétences"], ["savoirs", "📚 Savoirs"], ["entrainement", "🏋️ Entraînement"]] : []), ["inventaire", "🎒 Inventaire"], ["quetes", "📜 Quêtes"], ["journal", "📖 Journal"]];
  if (!sous.some(x => x[0] === J.sousOnglet)) J.sousOnglet = "fiche";
  c.innerHTML = `
    <div class="j-tete">
      <div class="j-portrait"><img src="${esc(pn.portrait)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'—',className:'cs-vide'}))"></div>
      <div>
        <h2 style="margin:0">${esc(pn.nom)}</h2>
        <div class="accroche" style="margin:4px 0">${esc(pn.titre || "")}</div>
        <div class="cs-meta"><span><b>Âge</b> ${age.vrai === null ? "?" : age.vrai + " ans"}</span><span><b>Origine</b> ${esc(pn.origine || "?")}</span><span><b>Race</b> ${esc((S.mj && (pn.joueurs || {}).race) || pn.race || "Inconnue")}</span></div>
        ${S.mj && pn.raceVraie ? `<div class="race-vraie">🔒 Vraie race : <b>${esc(pn.raceVraie)}</b>${cocheMJ("race-vraie-" + pn.id, false, "Révéler aux joueurs")}</div>` : ""}
      </div>
      <div class="j-actions-tete">
        <button class="btn" id="j-changer">Changer</button>
        <button class="btn" id="j-export" title="Copier ma fiche pour l'envoyer au MJ">📤 Exporter</button>
        ${lecture ? "" : `<button class="btn" id="j-import" title="Coller une fiche">📥 Importer</button>`}
      </div>
    </div>
    <nav class="j-sous">${sous.map(([id, l]) => `<button class="j-tab ${J.sousOnglet === id ? "actif" : ""}" data-sous="${id}">${l}</button>`).join("")}</nav>
    ${lecture ? `<p class="fell">Lecture seule : ${S.mj ? "connectez le direct pour modifier cette fiche." : "ce n'est pas votre fiche."}</p>` : ""}<div id="j-corps" class="${lecture ? "lecture" : ""}"></div>`;
  c.querySelector("#j-changer").addEventListener("click", () => { J.perso = null; renderJoueur(); });
  c.querySelector("#j-export").addEventListener("click", () => exporterFiche(J.perso));
  if (!lecture) c.querySelector("#j-import").addEventListener("click", () => importerFiche(J.perso));
  c.querySelectorAll("[data-sous]").forEach(b => b.addEventListener("click", () => { J.sousOnglet = b.dataset.sous; renderJoueur(); }));
  renderSousJoueur();
}
export function renderSousJoueur() {
  const corps = $("#j-corps"), f = ficheJ(S.joueur.perso), pn = pnj(S.joueur.perso), o = S.joueur.sousOnglet;
  corps.querySelectorAll("[data-det]").forEach(d => { S.joueur.deplies[d.dataset.det] = d.open; }); // ce qui était déplié le reste
  if (o === "fiche") {
    const dets = (pn.details || []).map((d, i) => ({ d: typeof d === "string" ? { texte: d } : d, i })).filter(x => S.mj || visib(cleDetail("det-" + pn.id, x.d, x.i), !x.d.mj));
    corps.innerHTML = `${F.htmlCoeurs()}${F.htmlInvocations()}${F.htmlAptitudes()}
      <div class="j-cols">
        <div class="carte-outil"><h4>📖 Biographie</h4>
          ${visib("desc-pnj-" + pn.id, true) || S.mj ? `<p>${esc(pn.description)}</p>` : "<p class='fell'>—</p>"}
          ${dets.length ? `<ul class="tensions">${dets.map(x => `<li>${esc(x.d.texte)}</li>`).join("")}</ul>` : ""}</div>
        ${F.htmlPhilies()}
      </div>
      <div class="carte-outil"><h4>💗 États & Conditions</h4>
        <div id="liste-etats">${f.etats.length ? f.etats.map((e, i) => `<span class="etat-chip">${esc(e)} <button data-etat="${i}">✕</button></span>`).join("") : "<span class='fell'>Aucun état actif.</span>"}</div>
        <div class="add-row"><input id="add-etat" placeholder="Ajouter un état (blessure, addiction, malédiction…)"><button class="btn" id="btn-etat">+</button></div></div>`;
    F.brancherPouvoirs(corps); F.brancherAptitudes(corps); F.brancherPhilies(corps);
    corps.querySelectorAll("[data-etat]").forEach(b => b.addEventListener("click", () => { f.etats.splice(+b.dataset.etat, 1); sauveFiches(); renderSousJoueur(); }));
    const ae = corps.querySelector("#add-etat");
    corps.querySelector("#btn-etat").addEventListener("click", () => { if (ae.value.trim()) { f.etats.push(ae.value.trim()); sauveFiches(); renderSousJoueur(); } });
  } else if (o === "inventaire") {
    corps.innerHTML = `
      <div class="carte-outil"><h4>💰 Bourse</h4>
        <div class="bourse">${[["or", "🟡 Or"], ["argent", "⚪ Argent"], ["bronze", "🟤 Bronze"]].map(([k, l]) =>
          `<div class="piece"><span>${l}</span><div><button class="mini-pm" data-piece="${k}" data-d="-1">−</button><b>${f.bourse[k]}</b><button class="mini-pm" data-piece="${k}" data-d="1">+</button></div>
           <input type="number" class="piece-set" data-piece="${k}" value="${f.bourse[k]}"></div>`).join("")}</div></div>
      ${objetsHTML(S.joueur.perso)}
      <div class="carte-outil"><h4>🎒 Affaires</h4>
        <table class="inv-table"><tbody>${f.inventaire.length ? f.inventaire.map((it, i) =>
          `<tr><td>${esc(it.nom)}</td><td class="qte"><button class="mini-pm" data-inv="${i}" data-d="-1">−</button>${it.qte}<button class="mini-pm" data-inv="${i}" data-d="1">+</button></td><td><button class="sup" data-suppr="${i}">✕</button></td></tr>`).join("") : "<tr><td class='fell'>Sac vide.</td></tr>"}</tbody></table>
        <div class="add-row"><input id="add-obj" placeholder="Nom de l'objet"><input type="number" id="add-qte" value="1" min="1" style="width:60px"><button class="btn" id="btn-obj">Ajouter</button></div></div>`;
    corps.querySelectorAll("[data-piece][data-d]").forEach(b => b.addEventListener("click", () => { f.bourse[b.dataset.piece] = Math.max(0, f.bourse[b.dataset.piece] + (+b.dataset.d)); sauveFiches(); renderSousJoueur(); }));
    corps.querySelectorAll(".piece-set").forEach(inp => inp.addEventListener("change", () => { f.bourse[inp.dataset.piece] = Math.max(0, +inp.value || 0); sauveFiches(); renderSousJoueur(); }));
    corps.querySelectorAll("[data-inv]").forEach(b => b.addEventListener("click", () => { const it = f.inventaire[+b.dataset.inv]; it.qte = Math.max(1, it.qte + (+b.dataset.d)); sauveFiches(); renderSousJoueur(); }));
    corps.querySelectorAll("[data-suppr]").forEach(b => b.addEventListener("click", () => { f.inventaire.splice(+b.dataset.suppr, 1); sauveFiches(); renderSousJoueur(); }));
    corps.querySelector("#btn-obj").addEventListener("click", () => { const n = corps.querySelector("#add-obj").value.trim(); if (n) { f.inventaire.push({ nom: n, qte: Math.max(1, +corps.querySelector("#add-qte").value || 1) }); sauveFiches(); renderSousJoueur(); } });
  } else if (o === "quetes") {
    corps.innerHTML = `<div class="carte-outil"><h4>📜 Objectifs & Quêtes</h4>
      <ul class="quetes-liste">${f.quetes.length ? f.quetes.map((q, i) =>
        `<li class="${q.fait ? "fait" : ""}"><label><input type="checkbox" data-q="${i}" ${q.fait ? "checked" : ""}> ${esc(q.texte)}</label><button class="sup" data-qsup="${i}">✕</button></li>`).join("") : "<li class='fell'>Aucun objectif — écrivez le premier.</li>"}</ul>
      <div class="add-row"><input id="add-quete" placeholder="Nouvel objectif…"><button class="btn" id="btn-quete">+</button></div></div>`;
    corps.querySelectorAll("[data-q]").forEach(b => b.addEventListener("change", () => { f.quetes[+b.dataset.q].fait = b.checked; sauveFiches(); renderSousJoueur(); }));
    corps.querySelectorAll("[data-qsup]").forEach(b => b.addEventListener("click", () => { f.quetes.splice(+b.dataset.qsup, 1); sauveFiches(); renderSousJoueur(); }));
    corps.querySelector("#btn-quete").addEventListener("click", () => { const v = corps.querySelector("#add-quete").value.trim(); if (v) { f.quetes.push({ texte: v, fait: false }); sauveFiches(); renderSousJoueur(); } });
  } else if (o === "competences") { corps.innerHTML = F.htmlCompetences(); F.brancherCompetences(corps);
  } else if (o === "savoirs") { corps.innerHTML = F.htmlSavoirs(); F.brancherSavoirs(corps);
  } else if (o === "entrainement") { corps.innerHTML = F.htmlEntrainement(); F.brancherEntrainement(corps);
  } else if (o === "journal") {
    corps.innerHTML = `<div class="carte-outil"><h4>📖 Journal de bord</h4>
      <div class="add-row"><input id="add-journal" placeholder="Ce qui s'est passé…" style="flex:1"><button class="btn" id="btn-journal">Noter</button></div>
      <ul class="journal-liste">${f.journal.length ? f.journal.map((e, i) => `<li><small>${esc(e.date)}</small> ${esc(e.texte)} <button class="sup" data-jsup="${i}">✕</button></li>`).join("") : "<li class='fell'>Journal vierge.</li>"}</ul></div>`;
    corps.querySelector("#btn-journal").addEventListener("click", () => {
      const v = corps.querySelector("#add-journal").value.trim();
      if (v) { const d = (S.pays.calendrier && S.pays.calendrier.actuelle) || new Date().toLocaleDateString("fr-FR"); f.journal.unshift({ date: d, texte: v }); sauveFiches(); renderSousJoueur(); }
    });
    corps.querySelectorAll("[data-jsup]").forEach(b => b.addEventListener("click", () => { f.journal.splice(+b.dataset.jsup, 1); sauveFiches(); renderSousJoueur(); }));
  }
  corps.querySelectorAll("[data-det]").forEach(d => { d.open = !!S.joueur.deplies[d.dataset.det]; });
}
export function exporterFiche(pid) {
  const paquet = { perso: pid, fiche: ficheJ(pid) };
  const txt = "ASTERRE-FICHE::" + btoa(unescape(encodeURIComponent(JSON.stringify(paquet))));
  (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(
    () => toast("Fiche copiée — envoyez-la à votre MJ."), () => prompt("Copiez votre fiche :", txt));
}
export function importerFiche(pid) {
  const v = prompt("Collez une fiche exportée (ASTERRE-FICHE::…) :");
  if (!v) return;
  try {
    const p = JSON.parse(decodeURIComponent(escape(atob(v.replace("ASTERRE-FICHE::", "").trim()))));
    if (D.B && !peutEditer(p.perso)) return toast("Cette fiche n'est pas la vôtre.");
    S.fichesJoueur[p.perso] = p.fiche; S.joueur.perso = p.perso; sauveFiches(); renderJoueur(); toast("Fiche importée.");
  } catch (e) { toast("Fiche illisible."); }
}
