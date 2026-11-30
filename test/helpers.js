import { once } from 'node:events';
import got from 'got';
import Ajv from 'ajv';
import { createApp } from '../app.js';
import { GameService } from '../services/gameService.js';
import { spec } from '../config/openapi.js';

const ajv = new Ajv({ strict: false, allErrors: true });
ajv.addFormat('binary', true);
ajv.addSchema(spec, 'degrid');

/** Send an HTTP request with got, returning the response whatever its status (no retries, no thrown HTTP errors). */
export function send(url, options = {}) {
  return got(url, { throwHttpErrors: false, retry: { limit: 0 }, ...options });
}

/** Start a real loopback HTTP server with a deterministic clock and isolated seed. */
export async function fixture(t, options = {}) {
  let time = 1_800_000_000_000;
  /** Supply the test-controlled wall clock to the game service. */
  function now() { return time; }
  const service = new GameService({ now, ...options });
  const app = createApp({ service, logRequests: false });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  /** Close sockets even when an assertion fails. */
  t.teardown(async function close() {
    server.closeAllConnections();
    server.close();
    await once(server, 'close');
  });
  /** Send an actual HTTP request and decode the expected response envelope. */
  async function request(method, path, body, expected = 200, raw = false) {
    const init = { method: method.toUpperCase() };
    let response;
    if (body instanceof FormData) {
      // got cannot send the platform FormData, so multipart uploads use the built-in fetch.
      const fetched = await fetch(base + path, { ...init, body });
      response = { statusCode: fetched.status, body: await fetched.text() };
    } else {
      if (body !== undefined) {
        init.headers = { 'Content-Type': 'application/json' };
        init.body = raw ? body : JSON.stringify(body);
      }
      response = await send(base + path, init);
    }
    const json = JSON.parse(response.body);
    t.is(response.statusCode, expected, `${method} ${path}: ${JSON.stringify(json)}`);
    t.deepEqual(Object.keys(json).sort(), ['data', 'error', 'message', 'success']);
    t.is(json.success, expected < 400);
    if (expected >= 400) {
      t.is(json.data, null); t.is(typeof json.error, 'string');
    } else t.is(json.error, null);
    return json;
  }
  /** Advance simulated time without waiting in real time. */
  function elapse(seconds) { time += seconds * 1000; }
  return { app, service, base, request, elapse };
}

/** Check an HTTP result against its untouched OpenAPI response schema. */
export function assertResponse(t, method, path, status, response) {
  const schema = spec.paths[path][method].responses[status].content['application/json'].schema;
  const root = { ...schema, components: spec.components };
  const validate = ajv.compile(root);
  t.truthy(validate(response), JSON.stringify(validate.errors));
}

/** Ensure public responses contain no internal fields at any depth. */
export function assertNoSecrets(t, value) {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    t.falsy(['answer', 'correctAnswer', 'expiresAt', 'startedAt', 'lastSeen', 'pendingChallengeId', 'challenges'].includes(key), `Leaked ${key}`);
    assertNoSecrets(t, child);
  }
}
