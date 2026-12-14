import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const port = 8082;
const url = `http://127.0.0.1:${port}`;
const root = join(import.meta.dirname, '..');
const phoneWidth = 390;
const phoneHeight = 844;
// --window-size задаёт всё окно вместе с рамкой. Рамка Chrome в режиме --app на Windows — 16×8.
const frameWidth = 16;
const frameHeight = 8;

function readPlayers(argv) {
  const flag = argv.indexOf('--players');
  if (flag === -1) {
    return 1;
  }
  const value = Number(argv[flag + 1]);
  if (!Number.isInteger(value) || value < 1 || value > 6) {
    console.error('Укажите число окон от 1 до 6: --players 2');
    process.exit(1);
  }
  return value;
}

function browserPath() {
  const local = process.env.LOCALAPPDATA ?? '';
  const programFiles = process.env.PROGRAMFILES ?? '';
  const programFilesX86 = process.env['PROGRAMFILES(X86)'] ?? '';
  const candidates = [
    join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ];
  return candidates.find((path) => existsSync(path)) ?? null;
}

async function serverIsUp() {
  try {
    const response = await fetch(url);
    return response.status < 500;
  } catch {
    return false;
  }
}

function openPlayer(browser, index) {
  const profile = join(tmpdir(), 'sly-forest-phone', `player-${index + 1}`);
  const child = spawn(
    browser,
    [
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-sync',
      `--app=${url}`,
      `--window-size=${phoneWidth + frameWidth},${phoneHeight + frameHeight}`,
      `--window-position=${16 + index * (phoneWidth + frameWidth + 24)},16`,
    ],
    { stdio: 'ignore', detached: true },
  );
  child.unref();
}

function openPlayers(count) {
  const browser = browserPath();
  if (!browser) {
    console.error(
      `Не нашёл Chrome или Edge. Откройте ${url} и сожмите окно примерно до ${phoneWidth}×${phoneHeight}.`,
    );
    return;
  }
  for (let index = 0; index < count; index += 1) {
    openPlayer(browser, index);
  }
  if (count === 1) {
    console.log(`Окно телефона ${phoneWidth}×${phoneHeight}: ${url}`);
    return;
  }
  console.log(`${count} окон телефона. В первом создайте комнату, в остальных войдите по коду и паролю.`);
}

async function waitForServer(child) {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error('Сервер остановился, окно не открыто.');
    }
    if (await serverIsUp()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Сервер не ответил на ${url}`);
}

async function main() {
  const players = readPlayers(process.argv.slice(2));
  if (await serverIsUp()) {
    openPlayers(players);
    return;
  }

  const expoCli = join(root, 'node_modules', 'expo', 'bin', 'cli');
  const child = spawn(process.execPath, [expoCli, 'start', '--web', '--localhost', '--port', String(port)], {
    cwd: root,
    env: { ...process.env, BROWSER: 'none' },
    stdio: 'inherit',
  });

  const stop = () => {
    child.kill();
  };
  child.on('exit', (code) => {
    process.exit(code ?? 0);
  });
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  try {
    await waitForServer(child);
  } catch (error) {
    stop();
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
  openPlayers(players);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
