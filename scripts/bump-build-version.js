const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const packagePath = path.join(root, 'package.json');
const packageLockPath = path.join(root, 'package-lock.json');
const versionFilePath = path.join(root, 'src', 'environments', 'build-version.ts');

const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
let baseVersion = String(packageJson.version || '0.0.0');

try {
  const tags = execFileSync(
    'git',
    ['tag', '--list', 'v[0-9]*.[0-9]*.[0-9]*', '--sort=-v:refname'],
    { cwd: root, encoding: 'utf8' },
  ).trim().split(/\r?\n/).filter(Boolean);

  if (tags.length) baseVersion = tags[0].slice(1);
} catch (_) {
  // Use package.json when this is a Docker build or a non-Git checkout.
}

const parts = baseVersion.split('.').map((part) => Number.parseInt(part, 10));
if (parts.length !== 3 || parts.some((part) => !Number.isInteger(part) || part < 0)) {
  throw new Error(`Invalid base version: ${baseVersion}`);
}

parts[2] += 1;
const nextVersion = parts.join('.');

packageJson.version = nextVersion;
fs.writeFileSync(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`);

if (fs.existsSync(packageLockPath)) {
  const packageLock = JSON.parse(fs.readFileSync(packageLockPath, 'utf8'));
  packageLock.version = nextVersion;
  if (packageLock.packages?.['']) packageLock.packages[''].version = nextVersion;
  fs.writeFileSync(packageLockPath, `${JSON.stringify(packageLock, null, 2)}\n`);
}

fs.writeFileSync(versionFilePath, `export const APP_VERSION = '${nextVersion}';\n`);
console.log(`Build version updated to ${nextVersion}`);
