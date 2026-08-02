import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('static project metadata remains the source of the online experience action', () => {
  const projectDisplay = readFileSync(
    new URL('../src/lib/project-display.ts', import.meta.url),
    'utf8',
  );

  assert.match(projectDisplay, /deployType === 'static-deployed'/);
  assert.match(projectDisplay, /return project\.data\.demoUrl \?\? null/);
  assert.match(projectDisplay, /label: .*'在线体验'/);
});

test('Nginx confines HLMGraph to its own reverse-proxy prefix', () => {
  const nginx = readFileSync(
    new URL('../infra/nginx/hlmgraph-location.conf.example', import.meta.url),
    'utf8',
  );

  assert.match(nginx, /location \^~ \/HLMGraph\//);
  assert.match(nginx, /proxy_pass https:\/\/RENDER_WEB_HOST;/);
  assert.match(nginx, /X-Forwarded-Prefix \/HLMGraph/);
  assert.doesNotMatch(nginx, /location .*\/api\//);
});
