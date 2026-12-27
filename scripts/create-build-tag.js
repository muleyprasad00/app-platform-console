const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');

if (process.env.CREATE_BUILD_TAG !== 'true') {
  console.log('Build tag creation is disabled. Set CREATE_BUILD_TAG=true to enable it.');
  process.exit(0);
}

const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const tag = `v${packageJson.version}`;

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
