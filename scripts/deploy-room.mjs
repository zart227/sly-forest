import { spawn } from 'node:child_process';
import { readFile, rename, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const esbuild = require('esbuild');

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const roomDir = resolve(root, 'supabase/functions/room');
const source = resolve(roomDir, 'index.ts');
const parked = resolve(roomDir, 'index.source.ts');
const bundle = resolve(roomDir, '_bundle.ts');

function run(command, args) {
  return new Promise((resolveRun, reject) => {
    const child = spawn(command, args, { cwd: root, stdio: 'inherit', shell: true });
    child.on('exit', (code) => {
      if (code === 0) {
        resolveRun();
        return;
      }
      reject(new Error(`${command} ${args.join(' ')} exited ${code ?? 'null'}`));
    });
  });
}

await rm(bundle, { force: true });
await esbuild.build({
  entryPoints: [source],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  outfile: bundle,
  external: ['@supabase/supabase-js', 'postgres'],
  alias: {
    '@/engine': resolve(root, 'src/engine/index.ts'),
    '@/bots': resolve(root, 'src/bots/index.ts'),
  },
});

const bundled = await readFile(bundle, 'utf8');
if (/from ['"](?:\.|@\/)/.test(bundled)) {
  throw new Error('room bundle still imports local files; deploy aborted');
}

await rename(source, parked);
await rename(bundle, source);
try {
  await run('npx', ['supabase', 'functions', 'deploy', 'room', '--use-api', '--yes']);
} finally {
  await rm(source, { force: true });
  await rename(parked, source);
}
