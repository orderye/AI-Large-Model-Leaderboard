// Post-build SEO sync: targets GitHub Pages project-site subpath.
// Vite `base: './'` emits relative asset URLs; canonical/og/sitemap use the
// absolute Pages URL below. If a custom domain is bound later, update BASE
// here and in index.html + scripts/seo_generate.py together.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const BASE = 'https://orderye.github.io/AI-Large-Model-Leaderboard/';
const distIndex = new URL('../dist/index.html', import.meta.url);
const distSitemap = new URL('../dist/sitemap.xml', import.meta.url);

if (!existsSync(distIndex)) {
  console.warn('[seo] dist/index.html not found, skip postbuild step');
  process.exit(0);
}

let html = readFileSync(distIndex, 'utf8');
const original = html;

// Vite replaces %BASE_URL% only when using import.meta.env; with base './'
// the favicon link href="./favicon.svg" is already relative and correct.
// Ensure canonical/og absolute URLs stay aligned with BASE (no-op safeguard).
html = html.replace(
  /https:\/\/orderye\.github\.io\/AI-Large-Model-Leaderboard\//g,
  BASE,
);
if (html !== original) {
  writeFileSync(distIndex, html);
  console.log('[seo] dist/index.html canonical URLs aligned');
} else {
  console.log('[seo] dist/index.html already aligned');
}

// Sitemap is copied from public/ by Vite; verify it shipped.
if (existsSync(distSitemap)) {
  const xml = readFileSync(distSitemap, 'utf8');
  const n = (xml.match(/<url>/g) ?? []).length;
  console.log(`[seo] dist/sitemap.xml present (${n} urls)`);
} else {
  console.warn('[seo] WARNING: dist/sitemap.xml missing — run npm run seo:data first');
}
