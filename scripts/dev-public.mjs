// npm run dev:public
//
// Runs everything over the internet instead of the local network, for when a
// phone cannot reach the computer (router isolation, VPN, school Wi-Fi):
//   1. the relay on this computer (or the one already running),
//   2. a free Cloudflare quick tunnel to it (no account),
//   3. Expo in --tunnel mode, with the app pointed at the relay's tunnel.
// Phones only need internet; they do not have to share a network with the computer.

import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT) || 8787;
const LOCAL = `http://127.0.0.1:${PORT}`;
/** Background programs, each in its own process group so stopping kills its whole tree. */
const children = [];

const say = (msg) => console.log(`\x1b[36m[dev:public]\x1b[0m ${msg}`);
const fail = (msg) => {
  console.error(`\x1b[31m[dev:public]\x1b[0m ${msg}`);
  stopAll();
  process.exit(1);
};

function background(cmd, args, options) {
  const child = spawn(cmd, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  children.push(child);
  return child;
}

function stopAll() {
  for (const c of children) {
    if (c.exitCode !== null || c.signalCode !== null) continue;
    try {
      process.kill(-c.pid, 'SIGTERM');
    } catch {
      // Already gone.
    }
  }
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopAll();
    process.exit(0);
  });
}
process.on('exit', stopAll);

async function healthy(base, ms = 3000) {
  try {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(ms) });
    return res.ok && (await res.json()).ok === true;
  } catch {
    return false;
  }
}

async function waitFor(check, totalMs, stepMs = 1000) {
  const end = Date.now() + totalMs;
  while (Date.now() < end) {
    if (await check()) return true;
    await new Promise((r) => setTimeout(r, stepMs));
  }
  return false;
}

/** Prefixes a child's output so the three programs stay readable in one terminal. */
function pipeOutput(child, tag, onLine) {
  let buffer = '';
  const onData = (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      onLine?.(line);
      if (line.trim()) console.log(`\x1b[2m[${tag}]\x1b[0m ${line}`);
    }
  };
  child.stdout?.on('data', onData);
  child.stderr?.on('data', onData);
}

// 1. Relay ------------------------------------------------------------------
if (await healthy(LOCAL)) {
  say(`relay already running on port ${PORT}, using it`);
} else {
  say('starting the relay');
  const relay = background(process.execPath, ['--import', 'tsx', 'apps/server/src/main.ts'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT) },
  });
  pipeOutput(relay, 'relay');
  relay.on('exit', (code) => code && fail(`relay stopped (exit ${code})`));
  if (!(await waitFor(() => healthy(LOCAL), 30_000))) fail('relay did not start; see the [relay] lines above');
}

// 2. Cloudflare quick tunnel to the relay -------------------------------------
const hasCloudflared = spawnSync('cloudflared', ['--version'], { stdio: 'ignore' }).status === 0;
const [cmd, prefix] = process.env.PICTOCONNECT_CLOUDFLARED
  ? [process.env.PICTOCONNECT_CLOUDFLARED, []]
  : hasCloudflared
    ? ['cloudflared', []]
    : ['npx', ['--yes', 'cloudflared@0.7.3']];
say(cmd === 'npx' ? 'opening a Cloudflare tunnel (the first time this downloads cloudflared, about 30 s)' : 'opening a Cloudflare tunnel');

const tunnelUrl = await new Promise((resolve) => {
  const tunnel = background(cmd, [...prefix, 'tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`], { cwd: ROOT });
  let found = false;
  pipeOutput(tunnel, 'tunnel', (line) => {
    const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(line);
    if (m && !found) {
      found = true;
      resolve(m[0]);
    }
  });
  tunnel.on('exit', (code) => !found && fail(`cloudflared exited (code ${code}) before giving a URL; see the [tunnel] lines above`));
  setTimeout(() => !found && fail('no tunnel URL after 120 s; check the [tunnel] lines above'), 120_000);
});

say(`relay is public at ${tunnelUrl}, waiting for it to answer`);
if (await waitFor(() => healthy(tunnelUrl, 5000), Number(process.env.PICTOCONNECT_TUNNEL_WAIT_MS) || 90_000, 2000)) {
  say('relay reachable through the tunnel');
} else {
  say('the tunnel is not answering yet; starting Expo anyway (new tunnels can take a minute)');
}

// 3. Expo over its own tunnel, with the app pointed at the relay tunnel ------
say('starting Expo in tunnel mode; scan the QR code below with the iPhone camera or Expo Go');
// Expo stays in the foreground so it gets the keyboard (r = reload, Ctrl+C = stop all).
const expo = spawn('npx', ['expo', 'start', '--tunnel', '--clear'], {
  cwd: `${ROOT}apps/mobile`,
  env: { ...process.env, EXPO_PUBLIC_SERVER_URL: tunnelUrl },
  stdio: 'inherit',
});
expo.on('exit', (code) => {
  stopAll();
  process.exit(code ?? 0);
});
