const { cmd, readBody, sendJson, CODE_RE } = require('./_kv.js');

// KPI용 방문 기록: 프론트에서 모임 링크를 처음 연 브라우저당 1회 호출
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'POST만 지원해요' });
  let body;
  try { body = await readBody(req); } catch (e) { return sendJson(res, 400, { error: '잘못된 요청이에요' }); }

  const code = String(body.code || '').trim().toUpperCase();
  const event = String(body.event || '');
  if (!CODE_RE.test(code) || event !== 'visit') return sendJson(res, 400, { error: '잘못된 요청이에요' });

  try {
    const exists = await cmd('EXISTS', 'meetup:' + code);
    if (!exists) return sendJson(res, 404, { error: '모임이 없어요' });
    await cmd('HINCRBY', 'stats:' + code, 'visits', 1);
    return sendJson(res, 200, { ok: true });
  } catch (e) {
    return sendJson(res, 200, { ok: false }); // 통계 실패는 사용자 흐름을 막지 않음
  }
};
