const http = require('node:http');
const { createReadStream, existsSync, statSync } = require('node:fs');
const path = require('node:path');

const [dataDir, webDir, ...options] = process.argv.slice(2);
if (!dataDir || !existsSync(path.join(dataDir, '2026-11-30.json'))) {
  console.error('用法：node serve_history.cjs <历史数据目录> <网页构建目录> [--lan]');
  process.exit(1);
}

const dataRoot = path.resolve(dataDir);
const webRoot = webDir ? path.resolve(webDir) : null;
const host = options.includes('--lan') ? '0.0.0.0' : '127.0.0.1';
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.ico': 'image/x-icon',
};

function sendError(res, status, code) {
  res.writeHead(status, { 'Content-Type': types['.json'] });
  res.end(JSON.stringify({ result: 'error', code }));
}

function sendFile(res, file) {
  let size;
  try {
    const info = statSync(file);
    if (!info.isFile()) return sendError(res, 404, 'NOT_FOUND');
    size = info.size;
  } catch (error) {
    return sendError(res, error.code === 'ENOENT' ? 404 : 500, 'FILE_UNAVAILABLE');
  }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream',
    'Content-Length': size });
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET') return sendError(res, 405, 'GET_REQUIRED');
  const url = new URL(req.url, 'http://localhost');
  if (req.headers.origin) {
    const hostname = String(req.headers.host || '').split(':')[0];
    if (req.headers.origin === 'http://' + hostname + ':8081') {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
      res.setHeader('Vary', 'Origin');
    }
  }
  if (url.pathname === '/api/map/history') {
    const day = url.searchParams.get('date');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '') || day < '2020-01-01' || day > '2026-11-30') {
      return sendError(res, 400, 'INVALID_DATE');
    }
    return sendFile(res, path.join(dataRoot, day + '.json'));
  }
  if (!webRoot || !/^\/(?:[A-Za-z0-9_.@/-]+)?$/.test(url.pathname)) {
    return sendError(res, 404, 'NOT_FOUND');
  }
  const file = path.resolve(webRoot, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
  if (!file.startsWith(webRoot + path.sep)) return sendError(res, 404, 'NOT_FOUND');
  return sendFile(res, file);
});
server.listen(8791, host, () => console.log('PowerInsight: http://localhost:8791'));
