const { readFile } = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const previousEnhancer = config.server.enhanceMiddleware;
const historyDir = path.join(__dirname, 'map-history');
const historyRoute = '/api/map/history';

function reply(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

config.server.enhanceMiddleware = (middleware, metroServer) => {
  const nextMiddleware = previousEnhancer ? previousEnhancer(middleware, metroServer) : middleware;
  return (req, res, next) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== historyRoute) return nextMiddleware(req, res, next);
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return reply(res, 405, '{"result":"error","code":"GET_REQUIRED"}');
    }

    const day = url.searchParams.get('date');
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day < '2020-01-01' || day > '2026-11-30') {
      return reply(res, 400, '{"result":"error","code":"INVALID_DATE"}');
    }

    readFile(path.join(historyDir, day + '.json'), (error, snapshot) => {
      if (error) {
        const status = error.code === 'ENOENT' ? 404 : 500;
        return reply(res, status, '{"result":"error","code":"HISTORY_UNAVAILABLE"}');
      }
      return reply(res, 200, snapshot);
    });
  };
};

module.exports = config;
