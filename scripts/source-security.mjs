import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

const SELF = 'scripts/source-security.mjs';
const TEXT_EXTENSIONS = new Set([
  '', '.astro', '.css', '.html', '.js', '.json', '.md', '.mjs', '.ts', '.tsx', '.yaml', '.yml',
]);
const FORBIDDEN_PATHS = [
  { rule: 'pocketbase-runtime', test: (path) => path.startsWith('pocketbase/') },
  { rule: 'database-runtime', test: (path) => /\.(?:db|sqlite)(?:-(?:shm|wal))?$/.test(path) },
  { rule: 'private-key', test: (path) => /(?:^|\/)(?:id_rsa|id_ed25519|.*\.pem)$/.test(path) },
  {
    rule: 'environment-file',
    test: (path) => /(?:^|\/)\.env(?:\..+)?$/.test(path) && !path.endsWith('.env.example'),
  },
];
const CONTENT_RULES = [
  { rule: 'private-key-material', pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { rule: 'documented-basic-auth-value', pattern: /Basic Auth\s*:\s*[^<\s]+:[^<\s]+/i },
  { rule: 'documented-login-value', pattern: /PB 登录\s*:\s*[^<\s]+\s*\/\s*[^<\s]+/i },
  {
    rule: 'literal-webhook-secret',
    pattern: /X-Webhook-Secret\s*:\s*(?!<|\$|process\.env)[A-Za-z0-9._~-]{12,}/i,
  },
];

function trackedFiles() {
  return execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter(Boolean);
}

const issues = [];
for (const path of trackedFiles()) {
  for (const check of FORBIDDEN_PATHS) {
    if (check.test(path)) issues.push({ path, line: 1, rule: check.rule });
  }
  if (path === SELF || !TEXT_EXTENSIONS.has(extname(path))) continue;
  let content;
  try {
    content = readFileSync(path, 'utf8');
  } catch {
    continue;
  }
  if (content.includes('\0')) continue;
  const lines = content.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    for (const check of CONTENT_RULES) {
      if (check.pattern.test(lines[index])) {
        issues.push({ path, line: index + 1, rule: check.rule });
      }
    }
  }
}

console.log(JSON.stringify({ status: issues.length ? 'failed' : 'passed', issueCount: issues.length, issues }, null, 2));
if (issues.length) process.exitCode = 2;
