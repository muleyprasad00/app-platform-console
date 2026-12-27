const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');

if (process.env.CREATE_BUILD_TAG === 'false') {
  console.log('Build tag creation is disabled by CREATE_BUILD_TAG=false.');
  process.exit(0);
}

try {
  execFileSync('git', ['config', '--get', 'user.name'], { cwd: root, stdio: 'ignore' });
} catch (_) {
  execFileSync('git', ['config', 'user.name', 'App Platform Build'], { cwd: root, stdio: 'inherit' });
}

try {
  execFileSync('git', ['config', '--get', 'user.email'], { cwd: root, stdio: 'ignore' });
} catch (_) {
  execFileSync('git', ['config', 'user.email', 'build@app-platform-console.local'], { cwd: root, stdio: 'inherit' });
}

const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = process.env.BUILD_VERSION || packageJson.version;
const tag = `v${version}`;

if (!fs.existsSync(path.join(root, '.git'))) {
  console.log('Build tag skipped because this is not a Git checkout.');
  process.exit(0);
}

try {
  execFileSync('git', ['rev-parse', '-q', '--verify', `refs/tags/${tag}`], { cwd: root, stdio: 'ignore' });
  console.log(`Build tag ${tag} already exists.`);
  process.exit(0);
} catch (_) {
  // Tag does not exist.
}

execFileSync('git', ['tag', '-a', tag, '-m', `Release ${tag} (build)`], { cwd: root, stdio: 'inherit' });

if (process.env.CREATE_BUILD_TAG_PUSH === 'true') {
  execFileSync('git', ['push', 'origin', tag], { cwd: root, stdio: 'inherit' });
}

console.log(`Build tag ${tag} created${process.env.CREATE_BUILD_TAG_PUSH === 'true' ? ' and pushed' : ''}.`);
