#!/usr/bin/env node
/**
 * Helper to bump version, commit, create git tag vX.Y.Z, and push to GitHub
 * to automatically trigger the OTA Release workflow on vuxhenry/VNDictionary.
 *
 * Usage:
 *   npm run release:ota -- 1.2.0
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const input = (process.argv[2] || '').trim().replace(/^v/i, '');
if (!/^\d+\.\d+\.\d+(-[A-Za-z0-9.-]+)?$/.test(input)) {
  console.error('Vui lòng truyền phiên bản hợp lệ (vd: npm run release:ota -- 1.2.0)');
  process.exit(1);
}

const tag = `v${input}`;

// 1. Update package.json
const pkgPath = path.join(ROOT, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
pkg.version = input;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');

// 2. Update src/config/appMeta.ts
const metaPath = path.join(ROOT, 'src', 'config', 'appMeta.ts');
let metaSrc = fs.readFileSync(metaPath, 'utf8');
metaSrc = metaSrc.replace(
  /export const APP_VERSION = '[^']+';/,
  `export const APP_VERSION = '${input}';`
);
fs.writeFileSync(metaPath, metaSrc);

// 3. Update android/app/build.gradle versionName & versionCode
const gradlePath = path.join(ROOT, 'android', 'app', 'build.gradle');
if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, 'utf8');
  gradle = gradle.replace(/versionName "[^"]+"/, `versionName "${input}"`);
  gradle = gradle.replace(/versionCode (\d+)/, (_, code) => `versionCode ${Number(code) + 1}`);
  fs.writeFileSync(gradlePath, gradle);
}

console.log(`[release:ota] Updated version to ${tag}. Running tests and build...`);
execSync('npm test && npm run build', { cwd: ROOT, stdio: 'inherit' });

console.log(`[release:ota] Committing and pushing tag ${tag}...`);
execSync(`git add package.json src/config/appMeta.ts android/app/build.gradle`, {
  cwd: ROOT,
  stdio: 'inherit',
});
execSync(`git commit -m "chore(release): ${tag}"`, { cwd: ROOT, stdio: 'inherit' });
execSync(`git tag -a ${tag} -m "Release ${tag}"`, { cwd: ROOT, stdio: 'inherit' });
execSync(`git push origin main && git push origin ${tag}`, { cwd: ROOT, stdio: 'inherit' });

console.log(`[release:ota] Done! GitHub Actions is now building OTA & APK for ${tag}.`);
