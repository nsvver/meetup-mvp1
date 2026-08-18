const { cmd, readBody, sendJson, isValidDate } = require('./_kv.js');

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateCode() {
  let out = '';
  for (let i = 0; i < 5; i++) out += CHARS[Math.floor(Math.random() * CHARS.length)];
  return out;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'POST만 지원해요' });
  let body;
  try { body = await readBody(req); } catch (e) { return sendJson(res, 400, { error: '잘못된 요청이에요' }); }

  const title = String(body.title || '').trim().slice(0, 40);
  const dates = Array.isArray(body.dates) ? body.dates.filter(isValidDate) : [];
  const uniqueDates = Array.from(new Set(dates)).sort();

  if (!title) return sendJson(res, 400, { error: '모임 이름을 입력해주세요' });
  if (uniqueDates.length < 2 || uniqueDates.length > 6) {
    return sendJson(res, 400, { error: '날짜는 2~6개 사이로 등록해주세요' });
  }

  try {
    // 코드 충돌 시 재시도 (SET NX)
    let code = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateCode();
      const meetup = { title, dates: uniqueDates, createdAt: Date.now() };
      const ok = await cmd('SET', 'meetup:' + candidate, JSON.stringify(meetup), 'NX');
      if (ok) { code = candidate; break; }
    }
    if (!code) return sendJson(res, 500, { error: '코드 생성에 실패했어요. 다시 시도해주세요.' });
    await cmd('SADD', 'codes', code);
    return sendJson(res, 200, { code });
  } catch (e) {
    return sendJson(res, 500, { error: e.code === 'NO_STORAGE' ? e.message : '저장에 실패했어요. 잠시 후 다시 시도해주세요.' });
  }
};
