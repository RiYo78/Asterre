/* ASTERRE — musique.js · Musique d'ambiance. Le MJ la lance pour toute la table ; tant qu'il en joue une, un joueur ne règle que son propre son. */
import { D, ecrirePrive } from "./direct.js?v=47";
import { S } from "./etat.js?v=47";
import { $, esc, toast } from "./utils.js?v=47";

/* Une musique en cours : { fichier, titre, boucle, joue, position (s), depuis (heure du lancement, ms) }. */
export let AUDIO = null;
const TROP_VIEUX = 6 * 3600e3; // oubliée après une partie : elle ne repart pas le lendemain
const valable = m => m && m.fichier && Date.now() - m.depuis < TROP_VIEUX ? m : null;
export const musiqueTable = () => valable(S.mj ? null : D.vue.get("musique"));
/* Une page peut avoir sa musique (champ « ambiance » d'une piste = thème d'un culte). Elle ne joue que sur cet appareil, et s'efface devant toute autre. */
let ambiance = null, coupee = false;
export function majAmbiance() {
  if (ambiance && ambiance.page === S.vue && ambiance.page) return;
  const p = S.vue === "codex" && $("#codex-contenu").dataset.ch === "religions" ? S.musiques.find(x => x.ambiance && document.querySelector(`#codex-contenu .culte-${x.ambiance}`)) : null;
  if (!p) { if (!ambiance && !coupee) return; ambiance = null; coupee = false; }
  else if (coupee || (ambiance && ambiance.fichier === p.fichier)) return;
  else ambiance = { fichier: p.fichier, titre: p.titre, boucle: true, joue: true, position: 0, depuis: Date.now(), ambiance: true };
  appliquerMusique();
}
/* Un livre peut avoir sa chanson : elle joue sur cet appareil, une fois, tant qu'on reste sur la page. */
export const joueIci = f => !!ambiance && ambiance.fichier === f && !AUDIO.paused;
export function ecouterIci(fichier) {
  if (musiqueTable()) return toast("Le Maître du Jeu a mis une musique.");
  if (ambiance && ambiance.fichier === fichier) { if (AUDIO.paused) return appliquerMusique(); ambiance = null; return appliquerMusique(); }
  if (valable(S.musique)) { if (S.mj) return toast("Arrête d'abord la musique de la table."); S.musique = null; }
  ambiance = { fichier, titre: (S.musiques.find(x => x.fichier === fichier) || {}).titre || "Chanson", boucle: false, joue: true, position: 0, depuis: Date.now(), ambiance: true, page: S.vue };
  appliquerMusique();
}
export function arreterIci() { if (ambiance && ambiance.page) { ambiance = null; appliquerMusique(); } }
const enCours = () => musiqueTable() || valable(S.musique) || ambiance;
const position = m => Math.max(0, m.position + (m.joue ? (Date.now() - m.depuis) / 1000 : 0));
let charge = null;

export function initMusique() {
  AUDIO = new Audio(); AUDIO.volume = .7;
  try { const r = JSON.parse(localStorage.getItem("asterre-son") || "{}"); if (r.volume >= 0) AUDIO.volume = r.volume; AUDIO.muted = !!r.muet; } catch (e) {}
  for (const e of ["play", "playing", "pause"]) AUDIO.addEventListener(e, majUI);
  AUDIO.addEventListener("loadedmetadata", caler);
  AUDIO.addEventListener("ended", () => { if (!musiqueTable()) stopPiste(); });
  AUDIO.addEventListener("error", () => { if (charge) toast("Lecture impossible : le fichier " + charge + " est introuvable."); });
  // Un navigateur refuse le son avant un premier geste : le premier toucher de la page le lance.
  document.addEventListener("click", () => { const m = enCours(); if (m && m.joue && AUDIO.paused) appliquerMusique(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) appliquerMusique(); });
  appliquerMusique();
}
function caler() { // se placer au même endroit que la table
  const m = enCours(), d = AUDIO.duration; if (!m || !(d > 0)) return;
  let t = position(m); if (t >= d) { if (!m.boucle) return AUDIO.pause(); t %= d; }
  const ecart = Math.abs(AUDIO.currentTime - t); if (Math.min(ecart, d - ecart) > 1.5) AUDIO.currentTime = t;
}
/* Met le lecteur dans l'état voulu : par la table si le MJ joue quelque chose, sinon par cet appareil. */
export function appliquerMusique() {
  if (!AUDIO) return;
  if (musiqueTable()) S.musique = null; // la chanson du joueur s'efface devant celle du MJ
  const m = enCours();
  if (!m) { if (charge) { charge = null; AUDIO.pause(); AUDIO.removeAttribute("src"); AUDIO.load(); } return majUI(); }
  AUDIO.loop = m.boucle;
  if (charge !== m.fichier) { charge = m.fichier; AUDIO.src = m.fichier; } else caler();
  if (!m.joue) AUDIO.pause();
  else if (AUDIO.paused && !(AUDIO.ended && !m.boucle)) AUDIO.play().catch(majUI);
  majUI();
}
function changer(m) {
  if (musiqueTable()) return toast("Le Maître du Jeu a mis une musique.");
  S.musique = m; appliquerMusique();
  if (S.mj && D.mjPret) ecrirePrive("musique", m || {});
}
const basculer = () => { const m = valable(S.musique); if (!m) return;
  if (m.joue && AUDIO.paused) return appliquerMusique();
  changer({ ...m, joue: !m.joue, position: AUDIO.currentTime, depuis: Date.now() }); };
export function jouerPiste(i) {
  const p = S.musiques[i]; if (!p) return;
  const m = valable(S.musique); if (m && m.fichier === p.fichier) return basculer();
  changer({ fichier: p.fichier, titre: p.titre, boucle: p.boucle !== false, joue: true, position: 0, depuis: Date.now() });
}
export function stopPiste() { if (!S.musique && ambiance) { coupee = !ambiance.page; ambiance = null; } if (S.musique) changer(null); else appliquerMusique(); }
function majUI() { majBarreMusique(); majPistesUI();
  document.querySelectorAll("[data-chanson]").forEach(b => { b.textContent = joueIci(b.dataset.chanson) ? "⏹ Arrêter la chanson" : "🎵 Écouter la chanson"; }); }
const garderSon = () => { try { localStorage.setItem("asterre-son", JSON.stringify({ volume: AUDIO.volume, muet: AUDIO.muted })); } catch (e) {} };
export function majBarreMusique() {
  const b = $("#musique-bar"), t = musiqueTable(), m = enCours();
  if (!m) { b.hidden = true; b.innerHTML = ""; return; }
  b.hidden = false;
  const suit = t || m.ambiance, attend = m.joue && AUDIO.paused;
  b.innerHTML = `<span class="mb-titre">🎵 ${esc(m.titre)}</span>
    ${suit ? (attend ? `<button class="btn mb-activer" id="mb-play">🔊 Activer le son</button>` : m.joue ? "" : `<small class="fell">En pause</small>`)
      : `<button class="btn" id="mb-play" aria-label="${AUDIO.paused ? "Lire" : "Pause"}">${AUDIO.paused ? "▶" : "⏸"}</button>
    <button class="btn ${m.boucle ? "actif" : ""}" id="mb-loop" title="Boucle" aria-label="Boucle" aria-pressed="${!!m.boucle}">🔁</button>`}
    ${suit && attend ? "" : `<button class="btn" id="mb-muet" title="${AUDIO.muted ? "Remettre le son" : "Couper le son"} sur cet appareil" aria-label="${AUDIO.muted ? "Remettre le son" : "Couper le son"} sur cet appareil">${AUDIO.muted ? "🔇" : "🔊"}</button>
    <input type="range" id="mb-vol" min="0" max="100" value="${Math.round(AUDIO.volume * 100)}" aria-label="Volume sur cet appareil">`}
    ${t ? "" : `<button class="btn" id="mb-stop" title="Arrêter" aria-label="Arrêter">✕</button>`}`;
  const sur = (s, e, f) => { const x = b.querySelector(s); if (x) x.addEventListener(e, f); };
  sur("#mb-play", "click", e => { e.stopPropagation(); suit ? appliquerMusique() : basculer(); });
  sur("#mb-loop", "click", () => changer({ ...m, boucle: !m.boucle, position: AUDIO.currentTime, depuis: Date.now() }));
  sur("#mb-muet", "click", () => { AUDIO.muted = !AUDIO.muted; garderSon(); majBarreMusique(); });
  sur("#mb-vol", "input", e => { AUDIO.volume = e.target.value / 100; garderSon(); });
  sur("#mb-stop", "click", stopPiste);
}
/* Rayons de la liste, dans cet ordre ; un rayon inconnu vient à la suite, une piste sans rayon va dans « Autres ». */
const RAYONS = ["Génériques", "Lieux", "Thèmes", "Église de la Mort", "Îles Saintes, 525"];
export function majPistesUI() {
  const z = document.querySelector("#zone-musique"); if (!z) return;
  const t = musiqueTable(), m = enCours();
  if (t) { z.innerHTML = `<p><b>🎵 ${esc(t.titre)}</b></p><p class="fell">${t.joue ? "Musique choisie par le Maître du Jeu." : "Musique en pause, choisie par le Maître du Jeu."}</p>`; return; }
  const rayon = p => p.groupe || "Autres", rayons = [...new Set([...RAYONS, ...S.musiques.map(rayon)])];
  const puce = (p, i) => { const a = m && m.fichier === p.fichier;
        return `<button class="chip ${a ? "chip-active" : ""}" data-piste="${i}">${a && !AUDIO.paused ? "⏸ " : "▶ "}${esc(p.titre)}</button>`; };
  z.innerHTML = S.musiques.length
    ? rayons.map(g => { const l = S.musiques.map((p, i) => rayon(p) === g ? puce(p, i) : "").join(""); return l && `<h4 class="rayon">${esc(g)}</h4><div class="chips">${l}</div>`; }).join("") + `
      ${S.mj && D.mjPret ? `<p class="fell">Toute la table entend la musique que tu lances. Le volume et 🔊 ne règlent que cet appareil.</p>` : ""}`
    : `<p class="fell" style="font-size:13.5px">Aucune musique pour l'instant.</p>`;
  z.querySelectorAll("[data-piste]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); jouerPiste(+b.dataset.piste); }));
}
