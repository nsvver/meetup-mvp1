// Upstash Redis REST 클라이언트 (의존성 없이 fetch만 사용)
// Vercel 마켓플레이스에서 Upstash Redis를 프로젝트에 연결하면
// 아래 환경변수가 자동으로 주입됩니다.
const BASE =
  process.env.KV_REST_API_URL ||
  process.env.UPSTASH_REDIS_REST_URL ||
  process.env.REDIS_REST_URL || // 로컬 테스트용
  '';
const TOKEN =
  process.env.KV_REST_API_TOKEN ||
  process.env.UPSTASH_REDIS_REST_TOKEN ||
  process.env.REDIS_REST_TOKEN ||
  '';

async function cmd(...args) {
  if (!BASE) {
    const e = new Error('저장소가 연결되지 않았어요 (Upstash Redis 환경변수 없음)');
    e.code = 'NO_STORAGE';
    throw e;
  }
  const res = await fetch(BASE, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args.map(String)),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error);
  return json.result;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body !== undefined && req.body !== null) {
      // Vercel이 이미 파싱해준 경우
      if (typeof req.body === 'string') {
        try { resolve(JSON.parse(req.body)); } catch (e) { reject(e); }
      } else {
        resolve(req.body);
      }
      return;
    }
    let data = '';
    req.on('data', (c) => { data += c; });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

function isValidDate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T00:00:00').getTime());
}

const CODE_RE = /^[A-Z2-9]{5}$/;

module.exports = { cmd, readBody, sendJson, isValidDate, CODE_RE };
