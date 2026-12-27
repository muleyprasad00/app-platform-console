const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const packagePath = path.join(root, 'package.json');
const versionFilePath = path.join(root, 'src', 'environments', 'build-version.ts');

const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
const parts = String(packageJson.version || '0.0.0').split('.').map((part) => Number.parseInt(part, 10));

if (parts.length !== 3 || parts.some((part) => !Number.isInteger(part) || part < 0)) {
  throw new Error(`Invalid package version: ${packageJson.version}`);
}

parts[2] += 1;
const nextVersion = parts.join('.');
packageJson.version = nextVersion;

fs.writeFileSync(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`);

const packageLockPath = path.join(root, 'package-lock.json');
if (fs.existsSync(packageLockPath)) {
  const packageLock = JSON.parse(fs.readFileSync(packageLockPath, 'utf8'));
  packageLock.version = nextVersion;
  if (packageLock.packages?.['']) packageLock.packages[''].version = nextVersion;
  fs.writeFileSync(packageLockPath, `${JSON.stringify(packageLock, null, 2)}\n`);
}

fs.writeFileSync(versionFilePath, `export const APP_VERSION = '${nextVersion}';\n`);

console.log(`Build version updated to ${nextVersion}`);
