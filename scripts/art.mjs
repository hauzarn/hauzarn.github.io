// Paints one abstract artwork per project, in a shared style, and writes
// WebP files to art/. Run with `npm run art`. The output is committed, so
// the nightly build never needs to repaint.
//
// Every piece is deterministic: the same slug always gives the same picture.

import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'art');
const W = 1200;
const H = 1500;

const C = {
  cream: '#EFE6D6',
  paper: '#F4EEE3',
  ink: '#1F2430',
  ochre: '#C8963E',
  gold: '#D8A93B',
  oxide: '#A63D2F',
  teal: '#2F6F73',
  sage: '#8FA98A',
  clay: '#D9A38A',
  blue: '#23395B',
  pale: '#C9D6DF',
  grey: '#8A8A86',
  red: '#8E2A2A',
  black: '#141314',
};

function rng(seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Shared defs: a brush filter that roughens edges and varies opacity like
// paint, and a grain filter for the canvas.
function defs(seed, extra = '') {
  return `<defs>
  <filter id="brush" x="-15%" y="-15%" width="130%" height="130%">
    <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="${seed}" result="warp"/>
    <feDisplacementMap in="SourceGraphic" in2="warp" scale="16" xChannelSelector="R" yChannelSelector="G" result="rough"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="${seed + 7}" result="bristle"/>
    <feColorMatrix in="bristle" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -0.75 0 0 0 1.3" result="mask"/>
    <feComposite in="rough" in2="mask" operator="in"/>
  </filter>
  <filter id="soft" x="-30%" y="-30%" width="160%" height="160%">
    <feGaussianBlur stdDeviation="28"/>
  </filter>
  <filter id="grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" seed="${seed + 3}" result="n"/>
    <feColorMatrix in="n" type="saturate" values="0" result="g"/>
    <feComponentTransfer in="g" result="g2"><feFuncA type="linear" slope="0" intercept="0.22"/></feComponentTransfer>
    <feBlend in="SourceGraphic" in2="g2" mode="multiply"/>
  </filter>
  <radialGradient id="vignette" cx="50%" cy="45%" r="75%">
    <stop offset="60%" stop-color="#000" stop-opacity="0"/>
    <stop offset="100%" stop-color="#000" stop-opacity="0.22"/>
  </radialGradient>
  ${extra}
</defs>`;
}

function canvas(ground, seed, body, extraDefs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
${defs(seed, extraDefs)}
<rect width="${W}" height="${H}" fill="${ground}" filter="url(#grain)"/>
<g filter="url(#brush)">${body}</g>
<rect width="${W}" height="${H}" fill="url(#vignette)"/>
</svg>`;
}

const wedge = (cx, cy, r0, r1, a0, a1) => {
  const p = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x0, y0] = p(r0, a0), [x1, y1] = p(r1, a0), [x2, y2] = p(r1, a1), [x3, y3] = p(r0, a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${x0},${y0} L${x1},${y1} A${r1},${r1} 0 ${large} 1 ${x2},${y2} L${x3},${y3} A${r0},${r0} 0 ${large} 0 ${x0},${y0} Z`;
};

const pieces = {
  'maturity-assessment'(r) {
    const pillars = [...Array(7).fill(C.teal), ...Array(3).fill(C.ochre), ...Array(5).fill(C.oxide)];
    const cx = 600, cy = 760, step = (Math.PI * 2) / 15, gap = 0.035;
    let s = `<circle cx="${cx}" cy="${cy}" r="500" fill="none" stroke="${C.ink}" stroke-opacity="0.35" stroke-width="5"/>`;
    pillars.forEach((col, i) => {
      const a0 = -Math.PI / 2 + i * step + gap, a1 = a0 + step - gap * 2;
      const reach = 200 + r() * 300;
      s += `<path d="${wedge(cx, cy, 70, 500, a0, a1)}" fill="${col}" fill-opacity="0.18"/>`;
      s += `<path d="${wedge(cx, cy, 70, reach, a0, a1)}" fill="${col}" fill-opacity="0.92"/>`;
    });
    s += `<circle cx="${cx}" cy="${cy}" r="58" fill="${C.ink}"/>`;
    return canvas(C.cream, 11, s);
  },

  'docqual-os'(r) {
    let s = '';
    for (let i = 0; i < 7; i++) {
      const x = 330 + (r() - 0.5) * 40, y = 300 + i * 36, rot = (r() - 0.5) * 4;
      const fill = i === 6 ? C.paper : i % 2 ? '#E6E2DA' : '#DDD8CE';
      s += `<g transform="rotate(${rot} 600 700)"><rect x="${x}" y="${y}" width="540" height="700" rx="6" fill="${fill}" stroke="${C.ink}" stroke-opacity="0.45" stroke-width="3"/>`;
      s += `<circle cx="${x + 540}" cy="${y + 40}" r="16" fill="${C.oxide}"/></g>`;
    }
    const top = 300 + 6 * 36;
    for (let l = 0; l < 11; l++) {
      const len = 280 + r() * 160;
      s += `<rect x="400" y="${top + 90 + l * 44}" width="${len}" height="12" rx="6" fill="${C.ink}" fill-opacity="0.7"/>`;
    }
    s += `<circle cx="760" cy="${top + 610}" r="52" fill="none" stroke="${C.oxide}" stroke-width="10"/>`;
    for (let d = 0; d < 9; d++) s += `<circle cx="210" cy="${330 + d * 105}" r="${d === 8 ? 16 : 10}" fill="${C.blue}"/>`;
    s += `<rect x="207" y="330" width="6" height="840" fill="${C.blue}" fill-opacity="0.5"/>`;
    return canvas(C.pale, 23, s);
  },

  acareview(r) {
    let s = '';
    for (let i = 0; i < 18; i++) {
      const y = 200 + i * 62, x = 170 + r() * 40;
      let cursor = x;
      const words = 4 + Math.floor(r() * 4);
      for (let w = 0; w < words && cursor < 1000; w++) {
        const len = 40 + r() * 120;
        s += `<rect x="${cursor}" y="${y}" width="${Math.min(len, 1030 - cursor)}" height="14" rx="7" fill="${C.ink}" fill-opacity="0.72"/>`;
        cursor += len + 22;
      }
      if ([3, 9, 14].includes(i)) s += `<ellipse cx="600" cy="${y + 7}" rx="470" ry="34" fill="none" stroke="${C.ochre}" stroke-width="9"/>`;
      if ([6, 11, 16].includes(i)) s += `<rect x="150" y="${y + 4}" width="${cursor - 150}" height="7" fill="${C.grey}"/>`;
    }
    return canvas(C.cream, 31, s);
  },

  matricuready(r) {
    let s = '';
    for (let x = 0; x <= W; x += 100) s += `<rect x="${x}" y="0" width="2" height="${H}" fill="${C.ink}" fill-opacity="0.08"/>`;
    for (let y = 0; y <= H; y += 100) s += `<rect x="0" y="${y}" width="${W}" height="2" fill="${C.ink}" fill-opacity="0.08"/>`;
    s += `<circle cx="900" cy="420" r="150" fill="${C.gold}"/>`;
    const cols = [C.clay, C.clay, C.ochre, C.ochre, C.oxide, C.oxide];
    for (let i = 0; i < 6; i++) {
      const h = 220 + i * 130 + r() * 30;
      s += `<rect x="${120 + i * 160}" y="${1300 - h}" width="150" height="${h}" fill="${cols[i]}"/>`;
    }
    s += `<rect x="80" y="1300" width="1040" height="12" fill="${C.ink}"/>`;
    return canvas(C.cream, 41, s);
  },

  grader() {
    const A = [600, 560], B = [430, 860], Cc = [770, 860], R = 300;
    const extra = `<clipPath id="ca"><circle cx="${A[0]}" cy="${A[1]}" r="${R}"/></clipPath><clipPath id="cb"><circle cx="${B[0]}" cy="${B[1]}" r="${R}"/></clipPath>`;
    let s = `<circle cx="${A[0]}" cy="${A[1]}" r="${R}" fill="${C.teal}" fill-opacity="0.55"/>`;
    s += `<circle cx="${B[0]}" cy="${B[1]}" r="${R}" fill="${C.ochre}" fill-opacity="0.55"/>`;
    s += `<circle cx="${Cc[0]}" cy="${Cc[1]}" r="${R}" fill="${C.oxide}" fill-opacity="0.55"/>`;
    s += `<g clip-path="url(#ca)"><g clip-path="url(#cb)"><circle cx="${Cc[0]}" cy="${Cc[1]}" r="${R}" fill="${C.ink}"/></g></g>`;
    return canvas('#DCE3D5', 53, s, extra);
  },

  'windows-basics'() {
    let s = `<rect x="140" y="470" width="280" height="560" rx="46" fill="${C.teal}" stroke="${C.ink}" stroke-width="12"/>`;
    s += `<rect x="235" y="500" width="90" height="14" rx="7" fill="${C.ink}"/>`;
    s += `<rect x="560" y="520" width="520" height="430" fill="${C.ochre}" stroke="${C.ink}" stroke-width="12"/>`;
    s += `<rect x="814" y="520" width="12" height="430" fill="${C.cream}"/><rect x="560" y="729" width="520" height="12" fill="${C.cream}"/>`;
    s += `<path d="M280,1030 C330,1260 760,1220 820,950" fill="none" stroke="${C.oxide}" stroke-width="22" stroke-linecap="round"/>`;
    return canvas(C.paper, 61, s);
  },

  'ai-native-mind'(r) {
    const extra = `<radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#E0573F" stop-opacity="0.55"/><stop offset="100%" stop-color="#E0573F" stop-opacity="0"/></radialGradient>`;
    let s = `<ellipse cx="640" cy="760" rx="380" ry="520" fill="url(#glow)"/>`;
    let x = 130;
    const cols = [C.red, C.black, '#3A3536', C.red, C.black, 'LIT', '#3A3536', C.red, C.black];
    cols.forEach((col) => {
      const w = 80 + r() * 40, h = 560 + r() * 220;
      if (col === 'LIT') {
        s += `<rect x="${x - 10}" y="${1210 - h - 70}" width="${w + 30}" height="${h + 70}" fill="#B23A2E"/>`;
        s += `<rect x="${x + 10}" y="${1210 - h}" width="${w - 10}" height="10" fill="${C.gold}"/>`;
        x += w + 40;
      } else {
        s += `<rect x="${x}" y="${1210 - h}" width="${w}" height="${h}" fill="${col}" stroke="#000" stroke-opacity="0.5" stroke-width="3"/>`;
        x += w + 8;
      }
    });
    s += `<rect x="80" y="1210" width="1040" height="20" fill="#2A2526"/>`;
    return canvas('#1C1819', 71, s, extra);
  },

  'debt-free'() {
    let s = `<rect x="0" y="900" width="${W}" height="${H - 900}" fill="#B9CDB4"/>`;
    s += `<rect x="0" y="895" width="${W}" height="10" fill="${C.sage}"/>`;
    for (let i = 0; i < 6; i++) {
      const x = 100 + i * 150, top = 260 + i * 110;
      s += `<rect x="${x}" y="${top}" width="150" height="${900 - top}" fill="${C.ink}" fill-opacity="${0.95 - i * 0.12}"/>`;
    }
    return canvas('#ECE7DA', 83, s);
  },

  wealthquest(r) {
    let s = '';
    const cols = [C.teal, '#3F8577', C.sage, C.ochre, '#D29B3A', C.gold];
    for (let i = 0; i < 6; i++) {
      const y = 1250 - i * 125, half = 470 - i * 70;
      const halfTop = half - 50;
      s += `<path d="M${600 - half},${y} L${600 + half},${y} L${600 + halfTop},${y - 115} L${600 - halfTop},${y - 115} Z" fill="${cols[i]}"/>`;
    }
    const peakY = 1250 - 5 * 125 - 115;
    s += `<path d="M530,${peakY + 2} L670,${peakY + 2} L600,${peakY - 150} Z" fill="${C.gold}"/>`;
    for (let i = 0; i < 26; i++) {
      const x = 200 + r() * 800, y = 140 + r() * 260, rad = 4 + r() * 9;
      s += `<circle cx="${x}" cy="${y}" r="${rad}" fill="${C.gold}"/>`;
    }
    return canvas('#18223A', 97, s);
  },

  gainstracker() {
    let s = `<rect x="70" y="735" width="1060" height="30" rx="15" fill="${C.ink}"/>`;
    const plates = [[520, C.oxide], [440, C.ink], [360, C.ochre], [260, C.teal]];
    plates.forEach(([h, col], i) => {
      const lx = 330 - i * 62, rx = 816 + i * 62;
      s += `<rect x="${lx}" y="${750 - h / 2}" width="54" height="${h}" rx="18" fill="${col}"/>`;
      s += `<rect x="${rx}" y="${750 - h / 2}" width="54" height="${h}" rx="18" fill="${col}"/>`;
    });
    s += `<rect x="380" y="715" width="30" height="70" fill="${C.grey}"/><rect x="790" y="715" width="30" height="70" fill="${C.grey}"/>`;
    return canvas('#E8D6C8', 101, s);
  },

  'gym-tracker'() {
    let s = '';
    for (let i = 0; i < 10; i++) {
      s += `<rect x="${150 + i * 92}" y="430" width="56" height="640" rx="10" fill="${C.ink}" fill-opacity="${1 - i * 0.085}"/>`;
    }
    s += `<rect x="120" y="1120" width="960" height="10" fill="${C.oxide}"/>`;
    return canvas(C.cream, 113, s);
  },

  'clinical-data'(r) {
    let s = '';
    for (let i = 0; i < 230; i++) {
      const x = 130 + r() * 940;
      const t = (x - 130) / 940;
      const curve = 1200 - 800 / (1 + Math.exp(-10 * (t - 0.5)));
      const y = curve + (r() - 0.5) * 380;
      const col = r() < 0.5 + (t - 0.5) * 0.8 ? C.teal : C.oxide;
      s += `<circle cx="${x}" cy="${y}" r="${7 + r() * 7}" fill="${col}" fill-opacity="0.85"/>`;
    }
    let d = '';
    for (let x = 130; x <= 1070; x += 20) {
      const t = (x - 130) / 940;
      d += `${x === 130 ? 'M' : 'L'}${x},${1200 - 800 / (1 + Math.exp(-10 * (t - 0.5)))} `;
    }
    s += `<path d="${d}" fill="none" stroke="${C.ink}" stroke-width="16" stroke-linecap="round"/>`;
    return canvas('#EEF0EA', 127, s);
  },

  'eskom-inflation'(r) {
    let s = '', glow = '';
    for (let row = 0; row < 15; row++) {
      for (let col = 0; col < 11; col++) {
        const x = 130 + col * 88, y = 180 + row * 80;
        const lit = r() > 0.42 - row * 0.012;
        if (lit) glow += `<rect x="${x}" y="${y}" width="66" height="58" fill="${C.gold}"/>`;
        s += `<rect x="${x}" y="${y}" width="66" height="58" rx="4" fill="${lit ? '#E6A94A' : '#2B2F38'}"/>`;
      }
    }
    let d = '';
    for (let i = 0; i <= 20; i++) {
      const x = 100 + i * 50, y = 1360 - i * 52 - (r() - 0.5) * 40;
      d += `${i ? 'L' : 'M'}${x},${y} `;
    }
    s += `<path d="${d}" fill="none" stroke="${C.cream}" stroke-width="9" stroke-linejoin="round"/>`;
    const svg = canvas('#14161C', 131, s);
    return svg.replace('<g filter="url(#brush)">', `<g filter="url(#soft)" opacity="0.5">${glow}</g><g filter="url(#brush)">`);
  },
};

await mkdir(OUT, { recursive: true });
const only = process.argv[2];
for (const [slug, paint] of Object.entries(pieces)) {
  if (only && slug !== only) continue;
  const svg = Buffer.from(paint(rng(slug)));
  const base = sharp(svg, { density: 72 });
  await base.clone().resize(1200).webp({ quality: 80 }).toFile(path.join(OUT, `${slug}.webp`));
  await base.clone().resize(600).webp({ quality: 78 }).toFile(path.join(OUT, `${slug}-600.webp`));
  if (process.env.KEEP_SVG) await writeFile(path.join(OUT, `${slug}.svg`), svg);
  console.log('painted', slug);
}
