import net from 'node:net';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import test from 'ava';
import { send } from './helpers.js';

/** Ask the operating system for an unused TCP port. */
async function freePort() {
  const probe = net.createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  return port;
}

/** Start the real server process, answer a request with request logging on, and stop it cleanly. */
test('server.js starts on PORT and HOST, serves the API and stops on SIGTERM', async function realServer(t) {
  const port = await freePort();
  const child = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', LOG_REQUESTS: 'true' },
  });
  let output = '';
  /** Collect what the server prints, to detect when it is listening. */
  function collect(chunk) { output += chunk; }
  child.stdout.on('data', collect);
  t.teardown(/** Make sure no server process is left running. */ function stop() { child.kill('SIGKILL'); });
  for (let i = 0; i < 100 && !output.includes('listening'); i++) await new Promise(function wait(r) { setTimeout(r, 50); });
  t.regex(output, /listening on http:\/\/127\.0\.0\.1:/);
  const response = await send(`http://127.0.0.1:${port}/games`, { responseType: 'json' });
  t.is(response.statusCode, 200);
  t.is(response.body.success, true);
  const exited = once(child, 'exit');
  child.kill('SIGTERM');
  const [code] = await exited;
  t.is(code, 0);
  t.regex(output, /GET \/games 200/);
});

/** An invalid PORT makes the process stop with an error instead of listening. */
test('server.js rejects an invalid PORT', async function invalidPort(t) {
  const child = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '70000', HOST: '127.0.0.1' } });
  let errors = '';
  /** Collect the error output. */
  function collect(chunk) { errors += chunk; }
  child.stderr.on('data', collect);
  const [code] = await once(child, 'exit');
  t.not(code, 0);
  t.regex(errors, /PORT must be between 1 and 65535/);
});
