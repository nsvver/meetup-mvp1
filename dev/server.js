// 로컬 테스트 전용 서버 (배포에는 사용되지 않음)
// - 8079 포트: Upstash REST API를 흉내내는 인메모리 저장소
// - 8080 포트: 정적 파일 + /api/* 서버리스 함수 라우팅
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

// ---------- mock upstash ----------
const store = new Map(); // key -> string | Map(hash) | Set
function redisExec(args) {
  const [cmd, ...rest] = args;
  switch ((cmd || '').toUpperCase()) {
    case 'SET': {
      const [key, value, flag] = rest;
      if (flag === 'NX' && store.has(key)) return null;
      store.set(key, value);
      return 'OK';
    }
    case 'GET': {
      const v = store.get(rest[0]);
      return typeof v === 'string' ? v : null;
    }
    case 'EXISTS':
      return store.has(rest[0]) ? 1 : 0;
    case 'SADD': {
      let s = store.get(rest[0]);
      if (!(s instanceof Set)) { s = new Set(); store.set(rest[0], s); }
      const before = s.size; s.add(rest[1]);
      return s.size - before;
    }
    case 'SMEMBERS': {
      const s = store.get(rest[0]);
      return s instanceof Set ? Array.from(s) : [];
    }
    case 'HSET': {
      let h = store.get(rest[0]);
      if (!(h instanceof Map)) { h = new Map(); store.set(rest[0], h); }
      const isNew = !h.has(rest[1]);
      h.set(rest[1], rest[2]);
      return isNew ? 1 : 0;
    }
    case 'HGET': {
      const h = store.get(rest[0]);
      return h instanceof Map ? (h.get(rest[1]) ?? null) : null;
    }
    case 'HGETALL': {
      const h = store.get(rest[0]);
      if (!(h instanceof Map)) return [];
      const out = [];
      for (const [k, v] of h) out.push(k, v);
      return out;
    }
    case 'HLEN': {
      const h = store.get(rest[0]);
      return h instanceof Map ? h.size : 0;
    }
    case 'HINCRBY': {
      let h = store.get(rest[0]);
      if (!(h instanceof Map)) { h = new Map(); store.set(rest[0], h); }
      const cur = parseInt(h.get(rest[1]) || '0', 10) + parseInt(rest[2], 10);
      h.set(rest[1], String(cur));
      return cur;
    }
    default:
      throw new Error('mock: unsupported command ' + cmd);
  }
}

http.createServer((req, res) => {
  let data = '';
  req.on('data', (c) => (data += c));
  req.on('end', () => {
    try {
      const args = JSON.parse(data);
      const result = redisExec(args);
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ result }));
    } catch (e) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: e.message }));
    }
  });
}).listen(8079, () => console.log('mock upstash on :8079'));

process.env.REDIS_REST_URL = 'http://127.0.0.1:8079';
process.env.REDIS_REST_TOKEN = 'local';

// ---------- app server ----------
const handlers = {
  '/api/create': require(path.join(ROOT, 'api', 'create.js')),
  '/api/meetup': require(path.join(ROOT, 'api', 'meetup.js')),
  '/api/respond': require(path.join(ROOT, 'api', 'respond.js')),
  '/api/track': require(path.join(ROOT, 'api', 'track.js')),
  '/api/stats': require(path.join(ROOT, 'api', 'stats.js')),
};
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const route = u.pathname;
  if (handlers[route]) {
    try { await handlers[route](req, res); }
    catch (e) { res.statusCode = 500; res.end(JSON.stringify({ error: e.message })); }
    return;
  }
  let file = route === '/' ? '/index.html' : route;
  if (!path.extname(file)) file += '.html'; // cleanUrls 흉내
  const fp = path.join(ROOT, file);
  if (fp.startsWith(ROOT) && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
    res.setHeader('Content-Type', MIME[path.extname(fp)] || 'application/octet-stream');
    res.end(fs.readFileSync(fp));
  } else {
    res.statusCode = 404;
    res.end('not found');
  }
}).listen(8080, () => console.log('app on :8080'));
