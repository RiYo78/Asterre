/* ASTERRE — des3d.js · Dés animés : de vrais solides dessinés sur un canevas, qui roulent puis montrent la face tirée. Le tirage est fait ailleurs : ici, on ne fait que le montrer. */

export const COULEURS_DE = [["Sang", "#7e2a2a"], ["Or", "#c0922f"], ["Forêt", "#3f6b45"], ["Océan", "#2c6a86"], ["Nuit", "#2b3358"], ["Améthyste", "#7a4d96"], ["Rose", "#c0657f"], ["Os", "#e6dcc3"], ["Encre", "#26201c"]];
export const COULEUR_DEFAUT = COULEURS_DE[0][1];
export const couleurValide = c => /^#[0-9a-f]{6}$/i.test(c || "") ? c : COULEUR_DEFAUT;

/* ── Petite algèbre ── */
const moins = (a, b) => a.map((x, i) => x - b[i]), scal = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unite = a => { const n = Math.hypot(...a); return a.map(x => x / n); };
const moyenne = l => l[0].map((_, i) => l.reduce((s, p) => s + p[i], 0) / l.length);
const appl = (m, v) => m.map(l => scal(l, v));
const mult = (a, b) => a.map(l => [0, 1, 2].map(j => l[0] * b[0][j] + l[1] * b[1][j] + l[2] * b[2][j]));
function tourne([x, y, z], a) {
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]];
}

/* ── Solides : des sommets, les faces s'en déduisent ── */
const P = (1 + Math.sqrt(5)) / 2, S2 = [-1, 1], cycles = l => l.flatMap(([a, b, c]) => [[a, b, c], [b, c, a], [c, a, b]]);
const cube = S2.flatMap(x => S2.flatMap(y => S2.map(z => [x, y, z])));
const SOMMETS = {
  4: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
  6: cube,
  8: cycles(S2.map(s => [s, 0, 0])),
  10: (() => { const c = Math.cos(Math.PI / 5), z = (1 - c) / (1 + c); return [...Array.from({ length: 10 }, (_, i) => [Math.cos(i * Math.PI / 5), Math.sin(i * Math.PI / 5), i % 2 ? z : -z]), [0, 0, 1], [0, 0, -1]]; })(),
  12: [...cube, ...cycles(S2.flatMap(a => S2.map(b => [0, a / P, b * P])))],
  20: cycles(S2.flatMap(a => S2.map(b => [0, a, b * P])))
};
const TAILLE_CHIFFRE = { 4: .5, 6: .95, 8: .55, 10: .5, 12: .5, 20: .36 }, faits = {};
function solide(f) {
  if (faits[f]) return faits[f];
  const r = Math.max(...SOMMETS[f].map(p => Math.hypot(...p))), v = SOMMETS[f].map(p => p.map(x => x / r)), faces = [], vues = new Set();
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) for (let k = j + 1; k < v.length; k++) {
    let n = croix(moins(v[j], v[i]), moins(v[k], v[i])); if (Math.hypot(...n) < 1e-6) continue;
    n = unite(n); let d = scal(n, v[i]); if (d < 0) { n = n.map(x => -x); d = -d; }
    if (v.some(p => scal(n, p) > d + 1e-6)) continue;
    const dessus = v.map((p, x) => x).filter(x => Math.abs(scal(n, v[x]) - d) < 1e-6), cle = dessus.join(); if (vues.has(cle)) continue; vues.add(cle);
    const c = moyenne(dessus.map(x => v[x])), u = unite(moins(v[dessus[0]], c)), w = croix(n, u), angle = x => { const q = moins(v[x], c); return Math.atan2(scal(q, w), scal(q, u)); };
    const tour = dessus.sort((a, b) => angle(a) - angle(b)).map(x => v[x]);
    // Le haut du chiffre : une arête pour le carré, le pôle pour le d10, sinon un sommet.
    const haut = unite(moins(f === 6 ? moyenne(tour.slice(0, 2)) : f === 10 ? tour.find(p => Math.abs(p[2]) > .9) : tour[0], c));
    faces.push({ n, c, tour, haut });
  }
  return faits[f] = faces;
}
/* La rotation qui met une face devant, chiffre droit. */
const deFace = ({ n, haut }) => [croix(haut, n), haut, n];
const PENCHE = mult(tourne([1, 0, 0], .3), tourne([0, 1, 0], -.28)), LUMIERE = unite([-.45, .75, .6]);

const rvb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const teinte = (c, k) => `rgb(${c.map(x => Math.round(k > 1 ? x + (255 - x) * (k - 1) : x * k)).join()})`;
const sombre = c => c[0] * .299 + c[1] * .587 + c[2] * .114 < 150;

/* ── Ce qu'il faut montrer : un d100 est fait de deux dés, les dizaines et les unités ── */
function desAMontrer(faces, jets) {
  if (faces === 100) return jets.flatMap(v => [{ f: 10, i: Math.floor(v % 100 / 10), txt: i => i + "0" }, { f: 10, i: v % 10, txt: i => "" + i }]);
  return SOMMETS[faces] ? jets.map(v => ({ f: faces, i: v - 1, txt: i => (i + 1) + (faces > 8 && [6, 9].includes(i + 1) ? "." : "") })) : [];
}
function dessiner(x, de, rot, cx, cy, r, c) {
  const faces = solide(de.f), encre = sombre(c) ? "#fbf3dc" : "#2a1c10";
  faces.forEach((q, i) => {
    const n = appl(rot, q.n); if (n[2] <= .02) return;
    const pts = q.tour.map(p => appl(rot, p)), lum = Math.max(0, scal(n, LUMIERE));
    x.beginPath(); pts.forEach((p, k) => x[k ? "lineTo" : "moveTo"](cx + p[0] * r, cy - p[1] * r)); x.closePath();
    x.fillStyle = teinte(c, .58 + lum * .72); x.fill(); x.lineJoin = "round"; x.lineWidth = Math.max(1, r * .025); x.strokeStyle = teinte(c, sombre(c) ? 1.35 : .55); x.stroke();
    if (n[2] < .15) return;
    const m = appl(rot, q.c), h = appl(rot, q.haut), d = appl(rot, croix(q.haut, q.n)), t = r * TAILLE_CHIFFRE[de.f];
    x.save(); x.transform(d[0], -d[1], -h[0], h[1], cx + m[0] * r, cy - m[1] * r);
    x.fillStyle = encre; x.font = `700 ${t}px Cinzel, serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(de.txt(i), 0, t * .06); x.restore();
  });
}

/* Montre un jet dans une zone. Rend une promesse tenue quand les dés sont posés. */
export function roulerDes(zone, { faces, jets, couleur, anime }) {
  const des = desAMontrer(faces, jets); zone.innerHTML = ""; if (!des.length) return Promise.resolve();
  const paire = faces === 100 ? 2 : 1, large = Math.max(180, zone.clientWidth || 280), r0 = des.length <= 2 ? 52 : des.length <= 6 ? 38 : 25;
  const pas = r0 * 2.15, col = Math.max(paire, Math.min(des.length, Math.floor(large / pas / paire) * paire)), lignes = Math.ceil(des.length / col), W = col * pas, H = lignes * pas + r0 * .5, k = Math.min(3, window.devicePixelRatio || 1);
  const toile = document.createElement("canvas"); toile.className = "de-toile"; toile.width = W * k; toile.height = H * k; toile.style.width = W + "px"; toile.setAttribute("aria-hidden", "true"); zone.append(toile);
  const x = toile.getContext("2d"), c = rvb(couleurValide(couleur)), hasard = () => Math.random() * 2 - 1;
  const l = des.map((de, i) => ({ de, cx: (i % col + .5) * pas, cy: H - r0 * 1.08 - (lignes - 1 - Math.floor(i / col)) * pas, fin: mult(PENCHE, deFace(solide(de.f)[de.i])), axe: unite([hasard(), hasard(), hasard() * .5 + .1]), tours: 13 + Math.random() * 8, depart: i * Math.min(70, 500 / des.length), duree: 1250 + Math.random() * 250, cote: i % 2 ? 1 : -1 }));
  const image = t => {
    x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, W, H); let bouge = false;
    for (const d of l) {
      const p = Math.max(0, Math.min(1, (t - d.depart) / d.duree)), reste = (1 - p) ** 2.4; if (p < 1) bouge = true;
      const saut = Math.abs(Math.cos(p * Math.PI * 2.5)) * (1 - p) ** 1.6 * r0 * .55, r = r0 * (.72 + .28 * Math.min(1, p * 1.6)), ex = d.cx + d.cote * reste * r0 * .5;
      x.fillStyle = `rgba(40,25,10,${.24 - saut / r0 * .25})`; x.beginPath(); x.ellipse(ex, d.cy + r0 * .93, r * .72, r * .13, 0, 0, 7); x.fill();
      dessiner(x, d.de, p < 1 ? mult(d.fin, tourne(d.axe, reste * d.tours)) : d.fin, ex, d.cy - saut, r, c);
    }
    return bouge;
  };
  if (!anime || matchMedia("(prefers-reduced-motion: reduce)").matches) { image(1e9); return Promise.resolve(); }
  return new Promise(fin => {
    const t0 = performance.now(), total = Math.max(...l.map(d => d.depart + d.duree)), pas1 = t => { if (!toile.isConnected) return fin(); if (image(Math.max(0, t - t0))) requestAnimationFrame(pas1); };
    requestAnimationFrame(pas1);
    setTimeout(() => { if (toile.isConnected) image(1e9); fin(); }, total + 60); // la page en arrière-plan n'anime pas : le résultat vient quand même
  });
}
/* Le choix de sa couleur : quelques teintes, ou la sienne. */
export const htmlCouleurDe = c => `<div class="de-couleurs" role="group" aria-label="Couleur de mes dés"><span>Mes dés</span>${COULEURS_DE.map(([n, h]) => `<button type="button" class="pastille ${h === c ? "choisie" : ""}" style="--p:${h}" data-couleur-de="${h}" aria-label="${n}" title="${n}" aria-pressed="${h === c}"></button>`).join("")}<label class="de-libre" title="Une autre couleur">Autre<input type="color" value="${c}" aria-label="Une autre couleur"></label></div>`;
export function brancherCouleurDe(z, choisir) {
  z.querySelectorAll("[data-couleur-de]").forEach(b => b.addEventListener("click", () => choisir(b.dataset.couleurDe)));
  const i = z.querySelector(".de-libre input"); if (i) i.addEventListener("change", () => choisir(i.value));
}
