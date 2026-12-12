// Копирует 39 визуальных файлов из ../visuals в public/assets и сверяет их
// по размеру и SHA-256. Запускается перед dev и build.
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const source = resolve(root, '..', 'visuals');
const target = join(root, 'public', 'assets');

const manifest = JSON.parse(await readFile(join(here, 'assets.json'), 'utf8'));

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// Без папки visuals (например, в CI) работаем в режиме проверки:
// ресурсы уже лежат в public/assets, их достаточно сверить с манифестом.
if (!existsSync(source)) {
  const missing = [];
  for (const [rel, meta] of Object.entries(manifest)) {
    const file = join(target, rel);
    if (!existsSync(file)) {
      missing.push(`${rel}: нет в public/assets`);
      continue;
    }
    const buf = await readFile(file);
    if (meta.bytes !== undefined && buf.length !== meta.bytes) missing.push(`${rel}: размер ${buf.length} вместо ${meta.bytes}`);
    else if (meta.sha256 && sha256(buf) !== meta.sha256) missing.push(`${rel}: SHA-256 не совпал`);
  }
  if (missing.length) {
    console.error(`Нет папки ${source}, и ресурсы в public/assets не сошлись:`);
    for (const m of missing) console.error(` - ${m}`);
    console.error('Локально выполните из корня проекта: python3 tools/sync-visuals.py --apply');
    process.exit(1);
  }
  console.log(`ресурсы: ${Object.keys(manifest).length}, проверены в public/assets (папки visuals нет — режим проверки)`);
  process.exit(0);
}

let copied = 0;
let same = 0;
const problems = [];
const wanted = new Set();

for (const [rel, meta] of Object.entries(manifest)) {
  const from = join(source, rel);
  const to = join(target, rel);
  wanted.add(rel);
  if (!existsSync(from)) {
    problems.push(`${rel}: нет в visuals/`);
    continue;
  }
  const buf = await readFile(from);
  if (meta.bytes !== undefined && buf.length !== meta.bytes) {
    problems.push(`${rel}: размер ${buf.length} вместо ${meta.bytes}`);
    continue;
  }
  const hash = sha256(buf);
  if (meta.sha256 && hash !== meta.sha256) {
    problems.push(`${rel}: SHA-256 не совпал`);
    continue;
  }
  if (existsSync(to)) {
    const old = await readFile(to);
    if (sha256(old) === hash) { same += 1; continue; }
  }
  await mkdir(dirname(to), { recursive: true });
  await writeFile(to, buf);
  copied += 1;
}

// убираем из public/assets то, чего нет в манифесте
if (existsSync(target)) {
  for (const sub of await readdir(target)) {
    const dir = join(target, sub);
    if (!(await stat(dir)).isDirectory()) continue;
    for (const name of await readdir(dir)) {
      if (!wanted.has(`${sub}/${name}`)) await rm(join(dir, name));
    }
  }
}

console.log(`ресурсы: ${Object.keys(manifest).length}, скопировано ${copied}, без изменений ${same}`);
if (problems.length) {
  console.error('Проблемы с материалами:');
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}
