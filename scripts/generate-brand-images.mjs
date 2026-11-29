// Renders the social preview (Open Graph) image and the favicon from the
// Crestfield Global brand SVG. Run: node scripts/generate-brand-images.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const GOLD = '#D4AF37';
const GOLD_DEEP = '#76520D';
const GOLD_DARK = '#5A3D08';
const CREAM = '#FCF8EB';

const interPath = '/tmp/brandfonts/inter-extrabold.ttf';
const playfairPath = '/tmp/brandfonts/playfair.ttf';

// ── 1. Open Graph image (1200x630) ──────────────────────────────────────────
const ogSvg = `
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1200" y2="630" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${GOLD_DARK}"/>
      <stop offset="50%" stop-color="${GOLD_DEEP}"/>
      <stop offset="100%" stop-color="#3D2A05"/>
    </linearGradient>
    <linearGradient id="goldline" x1="0" y1="0" x2="1200" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${GOLD}" stop-opacity="0"/>
      <stop offset="50%" stop-color="${GOLD}"/>
      <stop offset="100%" stop-color="${GOLD}" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="42%" r="62%">
      <stop offset="0%" stop-color="#FFFDF5" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="#FFFDF5" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="mark" x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${GOLD}"/>
      <stop offset="100%" stop-color="#8A6210"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>

  <!-- faint grid texture -->
  ${Array.from({ length: 23 }, (_, i) => `<line x1="${i * 52 + 8}" y1="0" x2="${i * 52 + 8}" y2="630" stroke="#FFFFFF" stroke-opacity="0.015" stroke-width="1"/>`).join('\n  ')}
  ${Array.from({ length: 13 }, (_, i) => `<line x1="0" y1="${i * 52 + 8}" x2="1200" y2="${i * 52 + 8}" stroke="#FFFFFF" stroke-opacity="0.015" stroke-width="1"/>`).join('\n  ')}

  <!-- top and bottom gold rails -->
  <rect x="0" y="0" width="1200" height="6" fill="url(#goldline)"/>
  <rect x="0" y="624" width="1200" height="6" fill="url(#goldline)"/>

  <!-- corner ticks -->
  ${[['70', '70', '1'], ['1130', '70', '-1'], ['70', '560', '1,-1'], ['1130', '560', '-1,-1']].map(([x, y, f]) => {
    const [sx, sy] = f.split(',').map(Number);
    return `<g transform="translate(${x},${y}) scale(${sx},${sy})" stroke="${GOLD}" stroke-opacity="0.55" stroke-width="2" fill="none">
      <line x1="-16" y1="-26" x2="-16" y2="-16"/><line x1="-26" y1="-16" x2="-16" y2="-16"/>
    </g>`;
  }).join('\n  ')}

  <!-- brand mark -->
  <g transform="translate(540,96)">
    <rect x="0" y="0" width="120" height="120" rx="28" fill="url(#mark)"/>
    <path d="M89 36.5A27.5 27.5 0 1 0 89 83.5" fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round"/>
    <path d="M93 54l14-14 14 14M107 40v33" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  </g>

  <!-- company name -->
  <text x="600" y="304" text-anchor="middle" font-family="Playfair Display" font-weight="700" font-size="76" fill="${CREAM}" letter-spacing="1">Crestfield Global</text>

  <!-- thin gold divider with diamond -->
  <g stroke="${GOLD}" stroke-width="2" fill="${GOLD}">
    <line x1="440" y1="344" x2="576" y2="344"/>
    <line x1="624" y1="344" x2="760" y2="344"/>
    <rect x="594" y="338" width="12" height="12" transform="rotate(45 600 344)" stroke="none"/>
  </g>

  <!-- eyebrow -->
  <text x="600" y="402" text-anchor="middle" font-family="Inter" font-weight="600" font-size="24" fill="${GOLD}" letter-spacing="8">INTERVIEW INVITATION</text>

  <!-- description -->
  <text x="600" y="470" text-anchor="middle" font-family="Inter" font-weight="400" font-size="27" fill="#FAF4E3" opacity="0.85">Confirm your email and interview passcode to receive</text>
  <text x="600" y="508" text-anchor="middle" font-family="Inter" font-weight="400" font-size="27" fill="#FAF4E3" opacity="0.85">your personal interview letter</text>

  <!-- bottom tag -->
  <text x="600" y="584" text-anchor="middle" font-family="Inter" font-weight="500" font-size="17" fill="${GOLD}" opacity="0.8" letter-spacing="4">CRESTFIELDGLOBAL · OFFICIAL INTERVIEW PORTAL</text>
</svg>`;

// ── 2. Favicon / site icon (512x512) ────────────────────────────────────────
const iconSvg = `
<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="m" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${GOLD}"/>
      <stop offset="100%" stop-color="#76520D"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#m)"/>
  <path d="M204 148A108 108 0 1 0 204 364" fill="none" stroke="#FFFFFF" stroke-width="38" stroke-linecap="round"/>
  <path d="M218 216l58-58 58 58M276 158v130" fill="none" stroke="#FFFFFF" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const renderPng = (svg, width, height) =>
  new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: { fontFiles: [interPath, playfairPath], loadSystemFonts: true },
  }).render().asPng();

writeFileSync('/home/project/public/og-image.png', renderPng(ogSvg, 1200, 630));
writeFileSync('/home/project/public/icon-512.png', renderPng(iconSvg, 512, 512));
writeFileSync('/home/project/public/icon-192.png', renderPng(iconSvg, 192, 192));
writeFileSync('/home/project/public/icon-32.png', renderPng(iconSvg, 32, 32));
writeFileSync('/home/project/public/icon-16.png', renderPng(iconSvg, 16, 16));
writeFileSync('/home/project/public/apple-touch-icon.png', renderPng(iconSvg, 180, 180));
console.log('Generated og-image.png and site icons');
