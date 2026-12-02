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

/** Wait until the server prints that it is listening; false if it exits or times out first. */
async function waitListening(child, getOutput) {
  let exited = false;
  child.once('exit', /** Remember that the process ended. */ function onExit() { exited = true; });
  for (let i = 0; i < 100 && !exited; i++) {
    if (getOutput().includes('listening')) return true;
    await new Promise(function wait(r) { setTimeout(r, 50); });
  }
  return false;
}

/**
 * Start the real server process on a free port. The port is released before the server binds it,
 * so another process may take it in between; in that case the server does not start and we retry with a new port.
 */
async function startServer(t) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    const port = await freePort();
    const child = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', LOG_REQUESTS: 'true' },
    });
    let output = '';
    /** Collect what the server prints, to detect when it is listening. */
    function collect(chunk) { output += chunk; }
    child.stdout.on('data', collect);
    t.teardown(/** Make sure no server process is left running. */ function stop() { child.kill('SIGKILL'); });
    if (await waitListening(child, /** Current server output. */ function getOutput() { return output; })) {
      return { port, child, getOutput: /** Current server output. */ function getOutput() { return output; } };
    }
    child.kill('SIGKILL');
  }
  throw new Error('server.js did not start on any free port');
}

/** Start the real server process, answer a request with request logging on, and stop it cleanly. */
test('server.js starts on PORT and HOST, serves the API and stops on SIGTERM', async function realServer(t) {
  const { port, child, getOutput } = await startServer(t);
  t.regex(getOutput(), /listening on http:\/\/127\.0\.0\.1:/);
  const response = await send(`http://127.0.0.1:${port}/games`, { responseType: 'json', retry: { limit: 2 } });
  t.is(response.statusCode, 200);
  t.is(response.body.success, true);
  const exited = once(child, 'exit');
  child.kill('SIGTERM');
  const [code, signal] = await exited;
  // On Windows SIGTERM cannot be handled: the process is terminated at once (code null), so a clean exit code is Linux/macOS only.
  if (process.platform === 'win32') t.true(code === 0 || signal === 'SIGTERM' || code === null);
  else t.is(code, 0);
  t.regex(getOutput(), /GET \/games 200/);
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
