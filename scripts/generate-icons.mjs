#!/usr/bin/env node
/**
 * Generate crisp Android & iOS app icons and splash screens matching the
 * Web header logo (blue-to-indigo diagonal gradient + white Lucide BookOpen icon).
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function buildFullBleedIconSvg(size = 1024, roundedRadius = 0) {
  const rxAttr = roundedRadius > 0 ? `rx="${roundedRadius}"` : '';
  const iconScale = size * 0.0235;
  const tx = (size - 24 * iconScale) / 2;
  const ty = (size - 24 * iconScale) / 2 + size * 0.012;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#3b82f6"/>
      <stop offset="52%" stop-color="#2563eb"/>
      <stop offset="100%" stop-color="#4f46e5"/>
    </linearGradient>
    <linearGradient id="sheen" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>
      <stop offset="48%" stop-color="#ffffff" stop-opacity="0.03"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" ${rxAttr} fill="url(#bg)"/>
  <rect width="${size}" height="${size}" ${rxAttr} fill="url(#sheen)"/>
  <g transform="translate(${tx}, ${ty}) scale(${iconScale})" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 7v14"/>
    <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>
  </g>
</svg>`.trim();
}

function buildRoundIconSvg(size = 512) {
  const half = size / 2;
  const iconScale = size * 0.022;
  const tx = (size - 24 * iconScale) / 2;
  const ty = (size - 24 * iconScale) / 2 + size * 0.012;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#3b82f6"/>
      <stop offset="52%" stop-color="#2563eb"/>
      <stop offset="100%" stop-color="#4f46e5"/>
    </linearGradient>
    <linearGradient id="sheen" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>
      <stop offset="48%" stop-color="#ffffff" stop-opacity="0.03"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <circle cx="${half}" cy="${half}" r="${half}" fill="url(#bg)"/>
  <circle cx="${half}" cy="${half}" r="${half}" fill="url(#sheen)"/>
  <g transform="translate(${tx}, ${ty}) scale(${iconScale})" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 7v14"/>
    <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>
  </g>
</svg>`.trim();
}

function buildForegroundSvg(size = 432) {
  const iconScale = size * 0.02;
  const tx = (size - 24 * iconScale) / 2;
  const ty = (size - 24 * iconScale) / 2 + size * 0.01;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <g transform="translate(${tx}, ${ty}) scale(${iconScale})" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 7v14"/>
    <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>
  </g>
</svg>`.trim();
}

function buildSplashSvg(width, height) {
  const badgeSize = Math.round(Math.min(width, height) * 0.24);
  const bx = (width - badgeSize) / 2;
  const by = (height - badgeSize) / 2;
  const br = Math.round(badgeSize * 0.25);
  const iconScale = badgeSize * 0.0235;
  const ix = bx + (badgeSize - 24 * iconScale) / 2;
  const iy = by + (badgeSize - 24 * iconScale) / 2 + badgeSize * 0.012;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <linearGradient id="pageBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#f0f6ff"/>
      <stop offset="50%" stop-color="#eef2ff"/>
      <stop offset="100%" stop-color="#f5f3ff"/>
    </linearGradient>
    <linearGradient id="badgeBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#3b82f6"/>
      <stop offset="52%" stop-color="#2563eb"/>
      <stop offset="100%" stop-color="#4f46e5"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#pageBg)"/>
  <rect x="${bx}" y="${by}" width="${badgeSize}" height="${badgeSize}" rx="${br}" fill="url(#badgeBg)"/>
  <g transform="translate(${ix}, ${iy}) scale(${iconScale})" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 7v14"/>
    <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>
  </g>
</svg>`.trim();
}

async function renderSvgToPng(svg, outPath, width, height = width) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await sharp(Buffer.from(svg))
    .resize(width, height)
    .png({ compressionLevel: 9 })
    .toFile(outPath);
}

async function main() {
  // 1. iOS AppIcon (1024x1024 full-bleed opaque square per Apple HIG)
  const iosIconPath = path.join(
    ROOT,
    'ios',
    'App',
    'App',
    'Assets.xcassets',
    'AppIcon.appiconset',
    'AppIcon-512@2x.png'
  );
  await renderSvgToPng(buildFullBleedIconSvg(1024, 0), iosIconPath, 1024, 1024);

  // 2. iOS Splash images (2732x2732)
  const iosSplashDir = path.join(
    ROOT,
    'ios',
    'App',
    'App',
    'Assets.xcassets',
    'Splash.imageset'
  );
  const iosSplashSvg = buildSplashSvg(2732, 2732);
  for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
    await renderSvgToPng(iosSplashSvg, path.join(iosSplashDir, name), 2732, 2732);
  }

  // 3. Android mipmap icons (legacy square, round, and adaptive foreground)
  const androidRes = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
  const mipmaps = [
    { dir: 'mipmap-mdpi', icon: 48, fg: 108 },
    { dir: 'mipmap-hdpi', icon: 72, fg: 162 },
    { dir: 'mipmap-xhdpi', icon: 96, fg: 216 },
    { dir: 'mipmap-xxhdpi', icon: 144, fg: 324 },
    { dir: 'mipmap-xxxhdpi', icon: 192, fg: 432 },
  ];

  for (const m of mipmaps) {
    const dir = path.join(androidRes, m.dir);
    await renderSvgToPng(
      buildFullBleedIconSvg(512, 112),
      path.join(dir, 'ic_launcher.png'),
      m.icon,
      m.icon
    );
    await renderSvgToPng(
      buildRoundIconSvg(512),
      path.join(dir, 'ic_launcher_round.png'),
      m.icon,
      m.icon
    );
    await renderSvgToPng(
      buildForegroundSvg(432),
      path.join(dir, 'ic_launcher_foreground.png'),
      m.fg,
      m.fg
    );
  }

  // 4. Android splash screens
  const splashes = [
    { dir: 'drawable', w: 480, h: 320 },
    { dir: 'drawable-port-mdpi', w: 320, h: 480 },
    { dir: 'drawable-port-hdpi', w: 480, h: 800 },
    { dir: 'drawable-port-xhdpi', w: 720, h: 1280 },
    { dir: 'drawable-port-xxhdpi', w: 960, h: 1600 },
    { dir: 'drawable-port-xxxhdpi', w: 1280, h: 1920 },
    { dir: 'drawable-land-mdpi', w: 480, h: 320 },
    { dir: 'drawable-land-hdpi', w: 800, h: 480 },
    { dir: 'drawable-land-xhdpi', w: 1280, h: 720 },
    { dir: 'drawable-land-xxhdpi', w: 1600, h: 960 },
    { dir: 'drawable-land-xxxhdpi', w: 1920, h: 1280 },
  ];

  for (const s of splashes) {
    await renderSvgToPng(
      buildSplashSvg(s.w, s.h),
      path.join(androidRes, s.dir, 'splash.png'),
      s.w,
      s.h
    );
  }

  // 5. Web / PWA 512x512 & 192x192 PNG icons
  await renderSvgToPng(buildFullBleedIconSvg(512, 120), path.join(ROOT, 'public', 'icon-512.png'), 512, 512);
  await renderSvgToPng(buildFullBleedIconSvg(512, 120), path.join(ROOT, 'public', 'icon-192.png'), 192, 192);

  console.log('[generate-icons] Successfully generated all Web, Android, and iOS icons & splashes!');
}

main().catch((err) => {
  console.error('[generate-icons] Error:', err);
  process.exit(1);
});
