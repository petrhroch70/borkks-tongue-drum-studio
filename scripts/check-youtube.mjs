import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SONGS_DIR = path.join(ROOT, 'src', 'data', 'songs');
const TIMEOUT_MS = 10_000;
const STRICT = process.env.STRICT === '1';

const songs = fs
  .readdirSync(SONGS_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((file) => {
    try {
      return { file, data: JSON.parse(fs.readFileSync(path.join(SONGS_DIR, file), 'utf8')) };
    } catch (err) {
      console.warn(`⚠️  ${file}: Neplatný JSON, přeskočeno (${err.message})`);
      return null;
    }
  })
  .filter(Boolean)
  .filter(({ data }) => typeof data.youtubeId === 'string' && data.youtubeId !== '');

let problems = 0;

async function checkVideo(id) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`;
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (res.status === 401 || res.status === 404) {
      return { ok: false, msg: `video nedostupné (HTTP ${res.status})` };
    }
    if (!res.ok) {
      return { ok: false, msg: `neočekávaná odpověď (HTTP ${res.status})` };
    }
    const json = await res.json();
    return { ok: true, title: json.title ?? '(bez názvu)' };
  } catch (err) {
    const reason = err.name === 'AbortError' ? 'vypršel časový limit 10 s' : err.message;
    return { ok: false, msg: `chyba požadavku (${reason})` };
  } finally {
    clearTimeout(timer);
  }
}

console.log(`Kontrola YouTube videí: ${songs.length} skladeb s youtubeId`);

for (const { file, data } of songs) {
  const result = await checkVideo(data.youtubeId);
  if (result.ok) {
    console.log(`✅ OK ${file} (${data.youtubeId}): ${result.title}`);
  } else {
    problems++;
    console.warn(`⚠️  ${file} (${data.youtubeId}): ${result.msg}`);
  }
}

console.log(`Hotovo: ${songs.length - problems} v pořádku, ${problems} s varováním`);

if (STRICT && problems > 0) {
  process.exit(1);
}
process.exit(0);
