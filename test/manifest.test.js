import { test } from 'node:test';
import assert from 'node:assert/strict';
import source from '../openapi.js';
import reference from '../openapi.json' with { type: 'json' };
import manifest from '../plugin.json' with { type: 'json' };

test('isolated reference retains every operation and limits changes to optional routes', () => {
  const [http, secrets] = manifest.permissions.required;
  assert.equal(http.type, 'network.http');
  assert.deepEqual(secrets, { type: 'secrets.read', name: 'session' });
  assert.equal(http.rules[0].adapter.requests.every(request => request.url.startsWith('https://')), true);
  assert.deepEqual(Object.keys(reference.paths), Object.keys(source.paths));
  const options = manifest.permissions.optional.flatMap(option => option.grants[0].rules);
  const optional = new Set(options.map(rule => rule.path));
  for (const [path, methods] of Object.entries(source.paths)) {
    assert.deepEqual(Object.keys(reference.paths[path]), Object.keys(methods));
    for (const [verb, operation] of Object.entries(methods)) {
      const shown = reference.paths[path][verb];
      assert.equal(shown.operationId, operation.operationId);
      assert.equal(shown.summary, operation.summary);
      if (verb === 'get') continue;
      assert.ok(shown.requestBody);
      const full = http.rules[0].adapter.base + path.slice(1);
      const pattern = full.replace(/\{\w+\}/g, '{}');
      const pathOnly = (value) => value.replace(/\{\w+\}/g, '{}');
      const enabled = options.some(rule => pathOnly(rule.path) === pattern && rule.methods.includes(verb.toUpperCase()));
      const required = http.rules.some(rule => rule.path === full && rule.methods.includes(verb.toUpperCase()));
      assert.equal(enabled, true);
      assert.equal(required, false);
    }
  }
  assert.equal(optional.size, options.length);
});
