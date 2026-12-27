const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = String(packageJson.version);

if (!/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error(`package.json must contain a stable semantic version (MAJOR.MINOR.PATCH); got "${version}".`);
}

const packageLockPath = path.join(root, 'package-lock.json');
if (fs.existsSync(packageLockPath)) {
  const packageLock = JSON.parse(fs.readFileSync(packageLockPath, 'utf8'));
  packageLock.version = version;
  if (packageLock.packages?.['']) packageLock.packages[''].version = version;
  fs.writeFileSync(packageLockPath, `${JSON.stringify(packageLock, null, 2)}\n`);
}

fs.writeFileSync(
  path.join(root, 'src', 'environments', 'build-version.ts'),
  `export const APP_VERSION = '${version}';\n`,
);
console.log(`Build UI version synced to ${version}`);
