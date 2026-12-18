import { createServer } from 'node:http';
import { backup } from 'node:sqlite';
import { readFileSync, mkdirSync, readdirSync, unlinkSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { openStore, requireValue } from './store.js';

const demo = process.argv.includes('--demo');
const port = Number(process.env.PORT || (demo ? 4174 : 4173));
const host = '127.0.0.1:' + port;
const directory = process.env.PROP_DATA || join(homedir(), '.propmanager2');
if (!demo) mkdirSync(directory, { recursive: true, mode: 0o700 });
const store = openStore(demo ? ':memory:' : join(directory, 'portfolio.sqlite'));
if (demo) (await import('./sample.js')).seed(store.change);

const files = new Map(['index.html', 'style.css', 'app.js', 'schema.js'].map(name =>
  [name === 'index.html' ? '/' : '/' + name, [
    name.endsWith('js') ? 'text/javascript' : name.endsWith('css') ? 'text/css' : 'text/html',
    readFileSync(new URL(name, import.meta.url))
  ]]));

let lastBackup;
function snapshot() {
  const day = new Date().toISOString().slice(0, 10);
  if (demo || day === lastBackup) return;
  const name = 'backup-' + day + '.sqlite';
  const names = readdirSync(directory).filter(f => /^backup-\d{4}-\d\d-\d\d\.sqlite$/.test(f)).sort();
  if (!names.includes(name)) {
    const path = join(directory, name);
    const temp = path + '.' + Date.now() + '.tmp';
    store.db.prepare('VACUUM INTO ?').run(temp);
    renameSync(temp, path);
    names.push(name);
  }
  for (const old of names.slice(0, -14)) unlinkSync(join(directory, old));
  lastBackup = day;
}

createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', 'application/json');
  try {
    requireValue(req.headers.host === host && (!req.headers.origin || req.headers.origin === 'http://' + host)
      && (!req.headers['sec-fetch-site'] || ['none','same-origin'].includes(req.headers['sec-fetch-site'])), 'Local access only.', 403);
    if (req.method === 'GET' && files.has(req.url)) {
      const [type, content] = files.get(req.url);
      res.setHeader('Content-Type', type + '; charset=utf-8');
      return res.end(content);
    }
    if (req.url === '/api/data' && req.method === 'GET') return res.end(JSON.stringify({ demo, data: store.read() }));
    requireValue(req.headers.origin === 'http://' + host && req.headers['content-type'] === 'application/json', 'Invalid request.', 403);
    if (req.method === 'POST' && req.url === '/api/backup' && !demo) {
      const name = 'manual-' + Date.now() + '.sqlite';
      await backup(store.db, join(directory, name));
      return res.end(JSON.stringify({ path: join(directory, name) }));
    }
    const match = req.url.match(/^\/api\/([a-z]+)$/);
    requireValue(match && ['POST','DELETE'].includes(req.method), 'Unknown route.', 404);
    let body = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      body += chunk;
      requireValue(body.length <= 64000, 'Request too large.', 413);
    }
    snapshot();
    store.change(match[1], JSON.parse(body), req.method === 'DELETE');
    res.end(JSON.stringify({ demo, data: store.read() }));
  } catch (error) {
    res.statusCode = error.status || (error instanceof SyntaxError ? 400 : 500);
    if (res.statusCode === 500) console.error(error);
    res.end(JSON.stringify({ error: error.status ? error.message : 'Request failed. Refresh and verify your records.' }));
  }
}).listen(port, '127.0.0.1', () => console.log('PropManager ' + (demo ? 'demo' : 'local') + ' http://' + host));
