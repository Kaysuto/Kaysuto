// Les cartes sont autonomes. HarfBuzz convertit le texte en tracés pour garder la même typographie sur GitHub.
import * as hb from 'harfbuzzjs';
import { readFileSync, writeFileSync } from 'node:fs';
import * as si from 'simple-icons';

const C = {
  card: ['#201b1a', '#151313'], text: '#fcf5e9', secondary: '#d9cfc5', accent: '#ffc58f',
  jelly: '#75e7de', clover: '#b8e88d', madow: '#cabbff', mirum: '#ffcb79', nohello: '#98caff',
};
const GH = JSON.parse(readFileSync(new URL('./data/github.json', import.meta.url), 'utf8'));
const M = 9, RADIUS = 24, X = 41;
const nb = n => n.toLocaleString('fr-FR').replace(/\s/g, ' ');

const loadFont = name => {
  const dir = name.startsWith('GeistMono') ? 'geist-mono' : 'geist-sans';
  const face = new hb.Face(new hb.Blob(readFileSync(new URL(`./node_modules/geist/dist/fonts/${dir}/${name}.ttf`, import.meta.url))));
  return { hb: new hb.Font(face), upem: face.upem };
};
const F = { bold: loadFont('Geist-Bold'), semi: loadFont('Geist-SemiBold'), medium: loadFont('Geist-Medium'), mono: loadFont('GeistMono-Medium') };
const r1 = n => Math.round(n * 10) / 10;

function shape(font, str, size, tracking) {
  const buf = new hb.Buffer();
  buf.addText(str);
  buf.guessSegmentProperties();
  hb.shape(font.hb, buf);
  const k = size / font.upem, pos = buf.getGlyphPositions();
  let pen = 0;
  const glyphs = buf.getGlyphInfos().map((g, i) => {
    if (g.codepoint === 0) throw new Error(`Glyphe manquant dans "${str}"`);
    const glyph = { id: g.codepoint, x: pen + pos[i].xOffset * k, y: pos[i].yOffset * k };
    pen += pos[i].xAdvance * k + tracking * size;
    return glyph;
  });
  return { glyphs, k, width: pen - tracking * size };
}

function text(str, { x, y, size, font = F.medium, tracking = 0, anchor = 'start', fill = C.text, limite = 1000 }) {
  const { glyphs, k, width } = shape(font, str, size, tracking);
  const x0 = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
  if (x0 < M || x0 + width > limite - M) throw new Error(`Texte hors cadre : ${str}`);
  const d = glyphs.map(g => font.hb.glyphToPath(g.id)
    .replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, px, py) => `${r1(x0 + g.x + px * k)},${r1(y - g.y - py * k)}`)).join('');
  return `<path d="${d}" fill="${fill}"/>`;
}

const mono = (str, opts) => text(str, { size: 16, font: F.mono, tracking: 0.1, fill: C.accent, ...opts });
const linear = (id, stops, [x1, y1, x2, y2] = [0, 0, 1, 0]) =>
  `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map((c, i) =>
    `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const radial = (id, cx, cy, r, stops) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}" gradientUnits="userSpaceOnUse">${stops.map(([o, c, a]) =>
    `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`;

const svgInner = path => {
  const svg = readFileSync(new URL(path, import.meta.url), 'utf8');
  return svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>'));
};
const lucide = (name, x, y, size, color) =>
  `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${svgInner(`./node_modules/lucide-static/icons/${name}.svg`)}</g>`;

function onDark(hex) {
  const rgb = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
  const l = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  if (l < 60) return C.text;
  if (l >= 120) return `#${hex}`;
  return `rgb(${rgb.map(c => Math.round(c + (255 - c) * 0.45)).join(',')})`;
}
const logo = (icon, cx, cy, size) =>
  `<path transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${size / 24})" d="${icon.path}" fill="${onDark(icon.hex)}"/>`;

function svg(w, h, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>\n`;
}

function card(w, h, body, defs = '') {
  const cw = w - 2 * M, ch = h - 2 * M, r = RADIUS;
  return svg(w, h, `
<defs>
<clipPath id="clip"><rect x="${M}" y="${M}" width="${cw}" height="${ch}" rx="${r}"/></clipPath>
${linear('fill', C.card, [0, 0, 0, 1])}
${defs}
</defs>
<g clip-path="url(#clip)">
<rect x="${M}" y="${M}" width="${cw}" height="${ch}" fill="url(#fill)"/>
${body}
<rect x="${M + r}" y="${M}" width="${cw - 2 * r}" height="1" fill="#fff" fill-opacity=".07"/>
</g>
<rect x="${M + 0.5}" y="${M + 0.5}" width="${cw - 1}" height="${ch - 1}" rx="${r - 0.5}" fill="none" stroke="${C.text}" stroke-opacity=".1"/>
`);
}

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}


const imageLocale = (nom, x, y, w, h) => {
  const contenu = readFileSync(new URL(`./logos/${nom}`, import.meta.url)).toString('base64');
  return `<image x="${x}" y="${y}" width="${w}" height="${h}" href="data:image/${nom.split('.').pop()};base64,${contenu}"/>`;
};
const titre = (str, opts) => text(str, { font: F.semi, size: 37, tracking: -0.035, ...opts });
const serie = (n, dessiner) => Array.from({ length: n }, (_, i) => dessiner(i)).join('');
const etoile = (x, y, taille, couleur) =>
  `<path transform="translate(${x} ${y}) scale(${taille})" d="M0 -1Q.06 -.06 .83 0Q.06 .06 0 1Q-.06 .06 -.83 0Q-.06 -.06 0 -1" fill="${couleur}"/>`;

function ciel(largeur, hauteur, nombre) {
  const hasard = rng(33);
  return serie(nombre, () => `<circle cx="${r1(hasard() * largeur)}" cy="${r1(hasard() * hauteur)}" r="${r1(0.35 + hasard() ** 3 * 1.4)}" opacity="${r1(0.2 + hasard() * 0.7)}" fill="#ffefd7"/>`);
}

function sapin(x, y, taille, couleur) {
  return `<path transform="translate(${x} ${y}) scale(${taille / 100})" d="M0 -100L-12 -72L-6 -75L-18 -53L-10 -56L-22 -35L-13 -39L-28 -11L-3 -16V0H3V-16L28 -11L13 -39L22 -35L10 -56L18 -53L6 -75L12 -72Z" fill="${couleur}"/>`;
}

function hero() {
  const defs = [
    linear('ciel', ['#17131e', '#614052', '#e1946e', '#ffcf91'], [0, 0, 0, 1]),
    linear('voile', ['#171317', '#171317fa', '#1d1619ed', '#24151b33', '#24151b00']),
    linear('soleil', ['#ffe6b6', '#f7a16e'], [0, 0, 0, 1]),
    radial('halo', 767, 189, 329, [[0, '#ffb369', .64], [1, '#ff9550', 0]]),
  ].join('');
  const hasard = rng(42);
  return card(1000, 384, `<rect width="1000" height="384" fill="url(#ciel)"/>
<rect width="1000" height="384" fill="url(#halo)"/>
${ciel(1000, 290, 190)}
<circle cx="772" cy="199" r="151" fill="url(#soleil)"/>
<g fill="none" stroke="#ffe0ab" stroke-opacity=".46">
  <circle cx="772" cy="199" r="163"/>
  <circle cx="772" cy="199" r="197" stroke-dasharray="2 7"/>
  <ellipse cx="772" cy="199" rx="286" ry="94" transform="rotate(-23 772 199)"/>
</g>
<path d="M260 300L381 223L404 238L467 203L533 249L588 229L682 266L814 274L951 201L965 209L1000 185V384H260Z" fill="#955963"/>
<path d="M300 266L427 227L483 273L501 269L585 289L660 263L736 305L848 268L902 286L1000 235V384H300Z" fill="#543646"/>
<path d="M285 303L404 273L635 352L841 349L1000 278V384H285Z" fill="#281e2a"/>
${serie(86, i => {
    const x = 420 + i * 7;
    return sapin(x, Math.round(390 - Math.abs(720 - x) * .32), Math.round(24 + hasard() * 55), '#281e2a');
  })}
<rect width="830" height="384" fill="url(#voile)"/>
${etoile(557, 105, 10, '#ffe6b6')}${etoile(941, 84, 7, '#fff3cf')}${etoile(513, 219, 5, '#fff3cf')}
${imageLocale('kimiya.webp', 587, 18, 372, 461)}
${etoile(71, 72, 15, C.accent)}
${mono('@KAYSUTO', { x: 98, y: 80, size: 21, tracking: .14 })}
${titre('Kimiya', { x: 53, y: 193, font: F.bold, size: 113, tracking: -.06 })}
<circle cx="409" cy="182" r="12" fill="${C.accent}"/>
${text('Je crée des applis, des outils', { x: 61, y: 251, size: 29, tracking: -.02 })}
${text('et des serveurs de jeu.', { x: 61, y: 287, size: 29, tracking: -.02 })}
${text('kaysuto.fr', { x: 62, y: 342, size: 23, fill: C.accent, font: F.semi })}
${lucide('arrow-up-right', 182, 321, 25, C.accent)}`, defs);
}

function lac() {
  const hasard = rng(18);
  const defs = [
    linear('nuit', ['#071d2b', '#106070', '#58c8bf'], [0, 0, 0, 1]),
    linear('eau', ['#328e93', '#092d3b', '#071e29'], [0, 0, 0, 1]),
    radial('halo', 294, 80, 120, [[0, '#acffed', .6], [1, '#69fff3', 0]]),
  ].join('');
  const dessin = `<rect width="500" height="145" fill="url(#nuit)"/>
<rect width="500" height="145" fill="url(#halo)"/>
${ciel(500, 110, 82)}
<circle cx="294" cy="80" r="42" fill="#c6fff0"/>
<circle cx="294" cy="80" r="49" fill="none" stroke="#baffef" opacity=".34"/>
<path d="M0 113L64 78L88 89L149 58L202 99L231 82L283 124L324 99L351 105L410 57L500 95V145H0Z" fill="#247884"/>
<path d="M0 74L72 111L104 96L196 132L236 111L286 139L375 96L397 99L460 78L500 55V145H0Z" fill="#135061"/>
<path d="M0 88L53 110L184 131L206 145H0ZM319 145L364 125L428 108L500 80V145Z" fill="#0c3948"/>
<path d="M0 144H500V225H0Z" fill="url(#eau)"/>
${serie(45, i => `<path d="M${r1(294 + (hasard() - .5) * (80 + i * 2))} ${145 + i}h${r1(3 + hasard() * 20)}" stroke="#b6fff1" stroke-width="1.5" opacity="${r1(.64 - i / 80)}"/>`)}
${serie(54, i => {
    const x = i < 27 ? i * 6 : 500 - (i - 27) * 5;
    const pente = Math.min(x, 500 - x);
    return sapin(x, Math.round(151 + pente / 8), Math.round((178 - pente) * (.22 + hasard() * .52)), '#06242c');
  })}
<path d="M0 118L154 170L87 179L231 219L390 193L333 165L500 112V225H0Z" fill="#061e27"/>
<path d="M42 195H458" stroke="#eff" stroke-opacity=".33" stroke-width="4" stroke-linecap="round"/>
<path d="M42 195H187" stroke="${C.jelly}" stroke-width="4" stroke-linecap="round"/>
<circle cx="187" cy="195" r="6" fill="#fff"/>
<circle cx="250" cy="116" r="32" fill="#031e2b" fill-opacity=".72" stroke="#fff" stroke-opacity=".65"/>
<path d="M243 102Q241 101 241 104V128Q241 131 244 129L264 118Q267 116 264 114Z" fill="#fff"/>`;
  return { defs, dessin };
}

// Chaque bloc est centré sur sa face supérieure. Les trois teintes suivent la même lumière.
function bloc(x, y, largeur, h, [haut, gauche, droite]) {
  const d = largeur / 2;
  return `<g transform="translate(${x} ${y})">
<path d="M0 -${d}L${largeur} 0L0 ${d}L-${largeur} 0Z" fill="${haut}"/>
<path d="M-${largeur} 0L0 ${d}v${h}L-${largeur} ${h}Z" fill="${gauche}"/>
<path d="M${largeur} 0L0 ${d}v${h}L${largeur} ${h}Z" fill="${droite}"/></g>`;
}

function ile() {
  const defs = [
    linear('ciel', ['#103337', '#44897d', '#ccdf91'], [0, 0, 0, 1]),
    radial('lueur', 335, 100, 177, [[0, '#fff3aa', .9], [1, '#fff3aa', 0]]),
  ].join('');
  const terre = ['#b58957', '#885634', '#51352d'];
  const herbe = ['#b8e563', '#71a844', '#3c7c40'];
  const feuilles = ['#81c34a', '#478d41', '#205347'];
  const dessin = `<rect width="500" height="225" fill="url(#ciel)"/>
<rect width="500" height="225" fill="url(#lueur)"/>
${ciel(500, 140, 50)}
<path d="M324 52h43v43h-43z" fill="#ffffbf"/>
<path d="M0 94h55v-9h62V68h30v10h28v12h17v11H0ZM309 93h70V81h42V70h33v13h46v15H309ZM20 129h59v-11h55v14H20Z" fill="#ffffd9" opacity=".56"/>
<path d="M0 121h50v14h31v17h53v15h67v9h109v-18h54v-16h38v-14h28v-17h39V93h31v132H0Z" fill="#578c70"/>
<path d="M0 126h34v34h25v-12h25v25h48v16h56v17h132v-24h42v-15h43v-12h43v-17h52v87H0Z" fill="#28584b"/>
<path d="M0 160h29v21h48v20h38v10h299v-25h35v-17h51v56H0Z" fill="#133530"/>
${bloc(83, 169, 26, 20, terre)}${bloc(83, 162, 26, 7, herbe)}
${bloc(397, 131, 19, 13, terre)}${bloc(397, 126, 19, 5, herbe)}
${bloc(252, 168, 48, 25, terre)}
${bloc(250, 133, 86, 35, terre)}
${bloc(250, 121, 86, 13, herbe)}
${bloc(209, 146, 21, 21, terre)}${bloc(209, 140, 21, 6, herbe)}
${bloc(298, 121, 19, 11, terre)}${bloc(298, 115, 19, 6, herbe)}
${bloc(247, 86, 13, 36, terre)}
${bloc(247, 69, 47, 23, feuilles)}
${bloc(217, 72, 22, 21, feuilles)}
${bloc(266, 76, 24, 21, ['#9fd450', '#5c9d38', '#376b37'])}
${bloc(244, 48, 30, 25, ['#bde958', '#6bac36', '#387f38'])}
<path d="M189 125v-11m84 22v-13m34 0v-14" stroke="#438037" stroke-width="4"/>
<path d="M186 112h7m76 11h8m26 -14h8" stroke="#ff876e" stroke-width="7"/>
${etoile(147, 53, 8, '#fff9bd')}${etoile(364, 164, 6, '#fff9bd')}`;
  return { defs, dessin };
}

// Les images d’une demi-ligne gardent leur lien individuel sur petit écran.
function description(lignes, court, y, taille = 24) {
  function ecrire(str, i, petit) {
    return text(str, { x: X, y: y + i * (petit ? 35 : 31), size: petit ? 30 : taille, tracking: -.022, fill: C.secondary, limite: 479 });
  }
  return `<style>.court{display:none}@media (max-width:260px){.complet{display:none}.court{display:inline}}</style>
<g class="complet">${lignes.map((str, i) => ecrire(str, i, false)).join('')}</g>
<g class="court">${court.map((str, i) => ecrire(str, i, true)).join('')}</g>`;
}

function projet(nom, titreCarte, lignes, adresse, scene) {
  const { defs, dessin } = scene();
  const couleur = C[nom];
  const icone = nom === 'clover' ? imageLocale('clover.png', 33, 32, 54, 54) :
    `<g transform="translate(40 39) scale(.25)">${svgInner('./logos/jelly.svg')}</g>`;
  return card(500, 445, `${dessin}
<clipPath id="marque"><rect x="33" y="32" width="54" height="54" rx="14"/></clipPath>
<g clip-path="url(#marque)"><rect x="33" y="32" width="54" height="54" fill="#0c1a21"/>${icone}</g>
<rect x="33" y="32" width="54" height="54" rx="14" fill="none" stroke="#fff" stroke-opacity=".15"/>
${titre(titreCarte, { x: X, y: 284, size: 44, limite: 487 })}
${description(lignes, nom === 'jelly' ? ['Streaming à plusieurs', 'avec Jellyfin.'] : ['Mini-jeux Minecraft', 'sur Java et Bedrock.'], 324)}
${text(adresse, { x: X, y: 402, size: 22, font: F.semi, fill: couleur })}
${lucide('arrow-up-right', 431, 378, 29, couleur)}`, defs);
}

// La grille correspond à la période glissante du profil. Les chiffres portent leur propre période.
function activite() {
  const [annee, mois, jour] = GH.updated.split('-');
  const nuances = ['#352e2b', '#744533', '#b26b4a', '#ec9c69', '#ffcf91'];
  const jours = GH.weeks.flat().filter(Boolean).sort((a, b) => a - b);
  const seuils = [.25, .5, .75].map(p => jours[Math.floor(p * (jours.length - 1))] ?? 0);
  const pas = (500 - 2 * X) / GH.weeks.length;
  const carre = (x, y, taille, couleur) =>
    `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(taille)}" height="${r1(taille)}" rx="${r1(taille * .24)}" fill="${couleur}"/>`;
  const grille = GH.weeks.map((semaine, col) => semaine.map((n, ligne) => {
    const niveau = n ? 1 + seuils.filter(seuil => n > seuil).length : 0;
    return carre(X + pas * col, 230 + pas * ligne, pas - 1.4, nuances[niveau]);
  }).join('')).join('');
  const indicateurs = [
    [nb(GH.total), `Contributions depuis ${GH.since}`, X],
    [nb(GH.commitsThisYear), `Commits en ${annee}`, 286],
  ].map(([valeur, label, x]) => `${titre(valeur, { x, y: 145, size: 50, limite: x === X ? 278 : 477 })}
${text(label, { x, y: 174, size: 18, tracking: -.025, fill: C.secondary, limite: x === X ? 278 : 477 })}`).join('');
  const series = [
    ['flame', 'Série en cours', GH.current, X],
    ['trophy', 'Record', GH.longest, 286],
  ].map(([icone, label, n, x]) => `${lucide(icone, x, 327, 24, C.accent)}
${text(label, { x: x + 33, y: 347, size: 19, fill: C.secondary })}
${titre(`${nb(n)} jour${n > 1 ? 's' : ''}`, { x, y: 389, size: 31, limite: x === X ? 278 : 480 })}`).join('');
  return `${titre('Activité GitHub', { x: X, y: 73, size: 32 })}
${mono(`${jour}.${mois}.${annee}`, { x: 459, y: 70, anchor: 'end', tracking: .03 })}
${indicateurs}
${mono('12 DERNIERS MOIS', { x: X, y: 216, size: 14, tracking: .055, fill: C.secondary })}
${nuances.map((couleur, i) => carre(391 + i * 14, 205, 11, couleur)).join('')}
${grille}
<path d="M41 307H459" stroke="#fff" opacity=".13"/>
${series}`;
}

function commits() {
  const couleurs = { Jelly: C.jelly, 'Clover Games': C.clover, 'Mirum Orbis': C.mirum, 'Guides & outils': C.nohello, Portfolio: '#e39882', Madow: C.madow };
  const projets = Object.entries(GH.commits).sort((a, b) => b[1] - a[1]);
  const total = projets.reduce((somme, [, n]) => somme + n, 0);
  const libelle = `${nb(total)} sur ${Object.keys(GH.repoCommits).length} dépôts${GH.partiel ? ' · données partielles' : ''}`;
  const lignes = projets.map(([nom, n], i) => {
    const y = 157 + i * 47;
    const longueur = 164 * n / Math.max(1, projets[0][1]);
    return `${text(nom, { x: X, y, size: 21, tracking: -.018, limite: 204 })}
<rect x="205" y="${y - 13}" width="164" height="11" rx="5.5" fill="#ffffff12"/>
<rect x="205" y="${y - 13}" width="${r1(longueur)}" height="11" rx="5.5" fill="${couleurs[nom]}"/>
${mono(nb(n), { x: 459, y, anchor: 'end', tracking: -.04, size: 21, fill: C.text })}`;
  }).join('');
  return `${titre('Mes commits', { x: X, y: 73, size: 32 })}
${text(libelle, { x: X, y: 105, size: 20, fill: C.secondary, limite: 487 })}
${lignes}`;
}

function statistiques(mobile) {
  const cadre = (x, y, corps) => `<g transform="translate(${x} ${y})">
<rect x="${M}" y="${M}" width="482" height="416" rx="${RADIUS}" fill="url(#fill)" stroke="${C.text}" stroke-opacity=".1"/>
${corps}</g>`;
  return svg(mobile ? 500 : 1000, mobile ? 868 : 434,
    `<defs>${linear('fill', C.card, [0, 0, 0, 1])}</defs>${cadre(0, 0, activite())}${cadre(mobile ? 0 : 500, mobile ? 434 : 0, commits())}`);
}

// Fenêtres stylisées des deux applications de bureau.
function application(launcher) {
  const couleur = launcher ? C.clover : C.madow;
  const fond = launcher ? '#284632' : '#383458';
  const defs = [
    linear('bande', [fond, '#1c191a'], [0, 0, 0, 1]),
    linear('jeu', ['#255e4b', '#68ad5a'], [0, 0, 0, 1]),
    '<clipPath id="fenetre"><rect x="85" y="46" width="330" height="168" rx="14"/></clipPath>',
  ].join('');
  const contenu = launcher ? `<rect x="133" y="73" width="273" height="130" rx="6" fill="url(#jeu)"/>
${imageLocale('clover.png', 96, 76, 26, 26)}
${lucide('layers', 100, 114, 18, couleur)}${lucide('settings', 100, 148, 18, couleur)}
<path d="M151 99h44v-7h29v11h-73zm157 19h27v-8h30v13h-57z" fill="#b5ecb4" opacity=".52"/>
<path d="M355 85h21v21h-21z" fill="#fff3b3"/>
<path d="M133 146h31v-13h16v18h39v12h91v-18h51v-9h45v60H133Z" fill="#255039"/>
<rect x="207" y="135" width="122" height="38" rx="6" fill="#57371d"/>
<rect x="207" y="130" width="122" height="38" rx="6" fill="#ffd47a"/>
${lucide('play', 221, 139, 20, '#43250d')}
${titre('Jouer', { x: 251, y: 156, size: 21, fill: '#43250d' })}` :
    `<rect x="98" y="76" width="72" height="118" rx="7" fill="#292638"/>
${['inbox', 'calendar-days', 'list-checks'].map((icone, i) => `${lucide(icone, 110, 86 + i * 31, 17, couleur)}
<rect x="135" y="${93 + i * 31}" width="22" height="4" rx="2" fill="#746b8e"/>`).join('')}
${titre('Aujourd’hui', { x: 188, y: 96, size: 20 })}
${['mail','git-pull-request','calendar'].map((icone, i) => `${lucide(icone, 189, 110 + i * 26, 18, [C.madow, C.clover, C.accent][i])}
<rect x="218" y="${116 + i * 26}" width="${[134, 97, 158][i]}" height="6" rx="3" fill="#625b75"/>`).join('')}`;
  const nom = launcher ? 'Clover Launcher' : 'Madow';
  const lignes = launcher ? ['Installe Minecraft, gère tes mods', 'et rejoins le serveur en un clic.'] :
    ['Tes mails, tes tâches et tes PR', 'dans une appli locale.'];
  return card(500, 343, `<rect width="500" height="220" fill="url(#bande)"/>
${ciel(500, 169, 42)}
<g clip-path="url(#fenetre)">
<rect x="85" y="46" width="330" height="170" fill="${launcher ? '#181612' : '#191822'}"/>
${serie(3, i => `<circle cx="${103 + i * 11}" cy="60" r="3" fill="${couleur}" opacity="${.4 + i * .3}"/>`)}
${contenu}</g>
<rect x="85" y="46" width="330" height="168" fill="none" stroke="#fff" stroke-opacity=".22" rx="14"/>
<rect x="0" y="179" width="500" height="165" fill="url(#fill)"/>
${titre(nom, { x: X, y: 232, size: 37, limite: 422 })}
${lucide('arrow-up-right', 431, 205, 29, couleur)}
${description(lignes, launcher ? ['Tes mods et instances', 'Minecraft sur PC.'] : ['Mails, tâches et PR', 'en local.'], 268)}`, defs);
}

function vignette(nom, titreCarte, accroche, icone, fond) {
  const couleur = C[nom];
  return card(500, 182, `<rect width="500" height="182" fill="url(#halo)"/>
${lucide(icone, X, 43, 36, couleur)}
${titre(titreCarte, { x: X + 52, y: 74, size: 34, limite: 423 })}
${lucide('arrow-up-right', 431, 48, 29, couleur)}
${description([accroche], [nom === 'mirum' ? 'Site du MMORPG 2D.' : 'Un salut, une question.'], 132, 22)}`,
    radial('halo', 30, 0, 350, [[0, fond, .5], [1, fond, 0]]));
}

function outils(mobile) {
  const domaines = [
    ['WEB', [si.siTypescript, 'TypeScript'], [si.siReact, 'React'], [si.siNextdotjs, 'Next.js'], [si.siTailwindcss, 'Tailwind CSS']],
    ['APPLICATIONS', [si.siRust, 'Rust'], [si.siTauri, 'Tauri'], [si.siSvelte, 'Svelte'], [si.siOpenjdk, 'Java']],
    ['SERVEUR', [si.siNodedotjs, 'Node.js'], [si.siPostgresql, 'PostgreSQL'], [si.siSupabase, 'Supabase'], [si.siRedis, 'Redis']],
    ['INFRA', [si.siDocker, 'Docker'], [si.siProxmox, 'Proxmox'], [si.siCloudflare, 'Cloudflare'], [si.siNginx, 'Nginx']],
  ];
  const listes = domaines.map(([domaine, ...outils], i) => {
    const x = X + (mobile ? i % 2 : i) * 233;
    const haut = mobile && i > 1 ? 274 : 0;
    return mono(domaine, { x, y: haut + 63, size: 18 }) + outils.map(([icone, nom], j) => {
      const y = haut + 116 + 50 * j;
      return `${logo(icone, x + 13, y - 9, 27)}
${text(nom, { x: x + 43, y, size: 24, tracking: -.018, limite: x + 225 })}`;
    }).join('');
  }).join('');
  return card(mobile ? 500 : 1000, mobile ? 589 : 315, listes);
}

const cartes = {
  hero: hero(),
  launcher: application(true),
  madow: application(false),
  mirum: vignette('mirum', 'Mirum Orbis', 'Le site du MMORPG d’Askilian Studio.', 'castle', '#673c13'),
  nohello: vignette('nohello', 'No Hello', 'Pose ta question dès le premier message.', 'messages-square', '#1d4361'),
  activity: statistiques(false),
  'activity-mobile': statistiques(true),
  skills: outils(false),
  'skills-mobile': outils(true),
  jelly: projet('jelly', 'Jelly', ['Tes films et séries sur Jellyfin,', 'à regarder seul ou à plusieurs.'], 'playjelly.fr', lac),
  clover: projet('clover', 'Clover Games', ['Un serveur de mini-jeux', 'Minecraft sur Java et Bedrock.'], 'clovergames.fr', ile),
};
for (const [nom, svg] of Object.entries(cartes)) {
  writeFileSync(new URL(`../assets/${nom}.svg`, import.meta.url), svg);
}
