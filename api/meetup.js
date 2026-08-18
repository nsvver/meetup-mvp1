const { cmd, sendJson, CODE_RE } = require('./_kv.js');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'GET만 지원해요' });
  const url = new URL(req.url, 'http://localhost');
  const code = String(url.searchParams.get('code') || '').trim().toUpperCase();
  if (!CODE_RE.test(code)) return sendJson(res, 400, { error: '코드 형식이 올바르지 않아요' });

  try {
    const raw = await cmd('GET', 'meetup:' + code);
    if (!raw) return sendJson(res, 404, { error: '해당 코드의 모임을 찾을 수 없어요' });
    const meetup = JSON.parse(raw);

    const flat = (await cmd('HGETALL', 'responses:' + code)) || [];
    const responses = [];
    for (let i = 0; i < flat.length; i += 2) {
      try {
        responses.push(Object.assign({ name: flat[i] }, JSON.parse(flat[i + 1])));
      } catch (e) { /* skip */ }
    }
    return sendJson(res, 200, { code, meetup, responses });
  } catch (e) {
    return sendJson(res, 500, { error: e.code === 'NO_STORAGE' ? e.message : '불러오기에 실패했어요. 잠시 후 다시 시도해주세요.' });
  }
};
