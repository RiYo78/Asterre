/* ASTERRE — utils.js · Petits utilitaires DOM/SVG : sélecteur, échappement HTML, création SVG, aléatoire déterministe, toast, cadre d'image. */
import { SVGNS } from "./etat.js?v=45";

/* ─────────────── Utilitaires ─────────────── */
/* Une pièce appartient à un lieu notable de la même ville : elle se range dedans, jamais sur la carte. */
export const estPiece = (l, sl) => !!sl.dans && sl.dans !== sl.id && (l.lieuxNotables || []).some(x => x.id === sl.dans);
export const $ = s => document.querySelector(s);
export function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
export function el(tag, attrs, parent) {
  const n = document.createElementNS(SVGNS, tag);
  for (const k in (attrs || {})) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}
export function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
export function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("visible");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("visible"), 2600);
}

export function imgHTML(src, label) {
  return `<div class="cadre-img"><img src="${esc(src)}" alt="${esc(label)}" loading="lazy" tabindex="0"
    onerror="this.parentNode.innerHTML='<div class=&quot;vide&quot;>Illustration à venir<code>${esc(src)}</code></div>'"></div>`;
}

/* Une photo de fiche s'ouvre en plein écran d'un clic ; un autre clic ou Échap la referme. */
const PHOTOS = "#panneau .cadre-img img, #codex .cadre-img img";
export const pleinEcranOuvert = () => !!$("#plein-ecran[open]");
function pleinEcran(img) {
  let d = $("#plein-ecran");
  if (!d) { d = document.createElement("dialog"); d.id = "plein-ecran"; document.body.append(d); d.addEventListener("click", () => d.close()); }
  d.innerHTML = `<img src="${esc(img.currentSrc || img.src)}" alt="${esc(img.alt)}"><button aria-label="Fermer la photo">✕</button>`;
  d.showModal();
}
export function brancherPleinEcran() {
  const photo = e => { const i = e.target.closest && e.target.closest(PHOTOS); return i && !i.closest(".illus, button, a, [data-sl]") ? i : null; };
  document.addEventListener("click", e => { const i = photo(e); if (i) pleinEcran(i); });
  document.addEventListener("keydown", e => { const i = (e.key === "Enter" || e.key === " ") && photo(e); if (i) { e.preventDefault(); pleinEcran(i); } });
}
