const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = String(packageJson.version);

if (!/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error(`package.json must contain a stable semantic version (MAJOR.MINOR.PATCH); got "${version}".`);
}

const tag = `v${version}`;
const existingTag = execFileSync('git', ['tag', '--list', tag], {
  cwd: root,
  encoding: 'utf8',
}).trim();
const shouldDeploy = existingTag.length === 0;

if (!process.env.GITHUB_OUTPUT) {
  throw new Error('GITHUB_OUTPUT is not set; this script must run as a GitHub Actions step.');
}

fs.appendFileSync(
  process.env.GITHUB_OUTPUT,
  `version=${version}\ndeploy=${shouldDeploy}\n`,
);

console.log(
  shouldDeploy
    ? `Version ${version} has not been released; deployment is enabled.`
    : `Tag ${tag} already exists; deployment is skipped. Update package.json to release a new version.`,
);
