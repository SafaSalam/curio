import { domainColors, palette } from '@curio/design-tokens';

/**
 * Generative editorial cover art.
 *
 * Every article gets a deterministic SVG illustration derived from its slug
 * and domain — no external image hosting, no licensing questions, and the
 * same picture on every platform (web/desktop render it as an image, mobile
 * via react-native-svg).
 */

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: string) {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mix(hexA: string, hexB: string, t: number): string {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ch = (shift: number) =>
    Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

type Motif = 'colonnade' | 'orbits' | 'network' | 'horizon' | 'strata' | 'script';

const MOTIF_BY_DOMAIN: Record<string, Motif> = {
  history: 'colonnade',
  religion: 'colonnade',
  'art-culture': 'strata',
  'current-affairs': 'network',
  'computer-science': 'network',
  'artificial-intelligence': 'network',
  'physics-mathematics': 'orbits',
  'political-science': 'strata',
  philosophy: 'orbits',
  'psychology-sociology': 'network',
  linguistics: 'script',
  'geography-anthropology': 'horizon',
  curiosities: 'horizon',
};

const W = 1200;
const H = 675; // 16:9

const f = (n: number) => Math.round(n * 10) / 10;

export function heroSvg(slug: string, domain: string): string {
  const r = rng(slug);
  const accent = domainColors[domain] ?? palette.oxblood[700];
  const deep = mix(accent, palette.ink[950], 0.72);
  const mid = mix(accent, palette.ink[950], 0.35);
  const light = mix(accent, palette.paper[100], 0.78);
  const paper = palette.paper[100];
  const sunX = f(W * (0.25 + r() * 0.5));
  const sunY = f(H * (0.22 + r() * 0.25));
  const sunR = f(70 + r() * 90);
  const motif = MOTIF_BY_DOMAIN[domain] ?? 'horizon';
  const parts: string[] = [];

  parts.push(
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${deep}"/><stop offset="1" stop-color="${mid}"/></linearGradient>` +
      `<radialGradient id="s"><stop offset="0" stop-color="${paper}"/><stop offset="1" stop-color="${light}"/></radialGradient></defs>`,
    `<rect width="${W}" height="${H}" fill="url(#g)"/>`,
  );
  // faint stars / dust
  for (let i = 0; i < 40; i++) {
    parts.push(
      `<circle cx="${f(r() * W)}" cy="${f(r() * H * 0.6)}" r="${f(0.6 + r() * 1.6)}" fill="${paper}" opacity="${f(0.15 + r() * 0.35)}"/>`,
    );
  }
  parts.push(`<circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="url(#s)" opacity="0.92"/>`);

  switch (motif) {
    case 'colonnade': {
      const cols = 5 + Math.floor(r() * 4);
      const gap = W / cols;
      const top = H * (0.38 + r() * 0.12);
      for (let i = 0; i < cols; i++) {
        const x = i * gap + gap * 0.18;
        const w = gap * 0.64;
        parts.push(
          `<path d="M${f(x)} ${H} V${f(top + w / 2)} A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(x + w)} ${f(top + w / 2)} V${H} Z" fill="${deep}" opacity="0.9"/>`,
        );
        parts.push(
          `<path d="M${f(x + w * 0.18)} ${H} V${f(top + w / 2 + 12)} A${f(w * 0.32)} ${f(w * 0.32)} 0 0 1 ${f(x + w * 0.82)} ${f(top + w / 2 + 12)} V${H} Z" fill="${accent}" opacity="0.35"/>`,
        );
      }
      parts.push(`<rect y="${f(H * 0.93)}" width="${W}" height="${f(H * 0.07)}" fill="${deep}"/>`);
      break;
    }
    case 'orbits': {
      const cx = W * (0.3 + r() * 0.4);
      const cy = H * (0.5 + r() * 0.2);
      for (let i = 0; i < 7; i++) {
        const rx = 90 + i * (55 + r() * 25);
        const ry = rx * (0.28 + r() * 0.2);
        const rot = f(-25 + r() * 50);
        parts.push(
          `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" transform="rotate(${rot} ${f(cx)} ${f(cy)})" fill="none" stroke="${light}" stroke-opacity="${f(0.25 + r() * 0.4)}" stroke-width="${f(1 + r() * 2)}"/>`,
        );
        const a = r() * Math.PI * 2;
        parts.push(
          `<circle cx="${f(cx + Math.cos(a) * rx)}" cy="${f(cy + Math.sin(a) * ry)}" r="${f(4 + r() * 8)}" fill="${paper}" transform="rotate(${rot} ${f(cx)} ${f(cy)})"/>`,
        );
      }
      break;
    }
    case 'network': {
      const nodes = Array.from(
        { length: 14 },
        () => [W * (0.08 + r() * 0.84), H * (0.3 + r() * 0.62)] as const,
      );
      for (let i = 0; i < nodes.length; i++) {
        const [x1, y1] = nodes[i]!;
        const j = (i + 1 + Math.floor(r() * 3)) % nodes.length;
        const [x2, y2] = nodes[j]!;
        parts.push(
          `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${light}" stroke-opacity="0.45" stroke-width="1.5"/>`,
        );
      }
      for (const [x, y] of nodes) {
        parts.push(
          `<circle cx="${f(x)}" cy="${f(y)}" r="${f(5 + r() * 9)}" fill="${r() > 0.6 ? paper : accent}" stroke="${deep}" stroke-width="2"/>`,
        );
      }
      break;
    }
    case 'horizon': {
      for (let i = 0; i < 9; i++) {
        const y = H * (0.55 + i * 0.055);
        const amp = 6 + r() * 14;
        const len = 120 + r() * 120;
        let d = `M0 ${f(y)}`;
        for (let x = 0; x <= W; x += len / 2) {
          d += ` Q${f(x + len / 4)} ${f(y - amp)} ${f(x + len / 2)} ${f(y)}`;
        }
        parts.push(
          `<path d="${d}" fill="none" stroke="${i % 2 ? light : accent}" stroke-opacity="${f(0.35 + i * 0.06)}" stroke-width="${f(2 + i * 0.4)}"/>`,
        );
      }
      break;
    }
    case 'strata': {
      let y = H * 0.5;
      for (let i = 0; i < 6; i++) {
        const h = 30 + r() * 50;
        const shade = mix(accent, palette.ink[950], 0.2 + i * 0.12);
        parts.push(
          `<path d="M0 ${f(y)} C${f(W * 0.3)} ${f(y - 40 + r() * 80)} ${f(W * 0.7)} ${f(y - 40 + r() * 80)} ${W} ${f(y)} V${H} H0 Z" fill="${shade}" opacity="0.85"/>`,
        );
        y += h;
      }
      break;
    }
    case 'script': {
      const glyphs = ['ㄱ', 'ㅎ', 'ω', 'ʃ', 'ŋ', 'א', 'ع', 'ᚠ', 'θ', 'ç', 'ð', 'ñ'];
      for (let i = 0; i < 9; i++) {
        const g = glyphs[Math.floor(r() * glyphs.length)]!;
        parts.push(
          `<text x="${f(W * (0.05 + r() * 0.85))}" y="${f(H * (0.45 + r() * 0.5))}" font-family="Georgia, serif" font-size="${f(60 + r() * 120)}" fill="${i % 3 ? light : paper}" fill-opacity="${f(0.25 + r() * 0.5)}">${g}</text>`,
        );
      }
      break;
    }
  }
  // paper grain border
  parts.push(
    `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" fill="none" stroke="${paper}" stroke-opacity="0.08"/>`,
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img">${parts.join('')}</svg>`;
}

export function heroDataUri(slug: string, domain: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(heroSvg(slug, domain))}`;
}

export function heroPath(slug: string): string {
  return `/heroes/${slug}.svg`;
}
