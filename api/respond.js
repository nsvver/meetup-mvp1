const { cmd, readBody, sendJson, isValidDate, CODE_RE } = require('./_kv.js');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'POST만 지원해요' });
  let body;
  try { body = await readBody(req); } catch (e) { return sendJson(res, 400, { error: '잘못된 요청이에요' }); }

  const code = String(body.code || '').trim().toUpperCase();
  const name = String(body.name || '').trim().slice(0, 20);
  const dates = Array.isArray(body.dates) ? Array.from(new Set(body.dates.filter(isValidDate))) : [];

  if (!CODE_RE.test(code)) return sendJson(res, 400, { error: '코드 형식이 올바르지 않아요' });
  if (!name) return sendJson(res, 400, { error: '이름을 입력해주세요' });
  if (dates.length === 0) return sendJson(res, 400, { error: '가능한 날짜를 1개 이상 선택해주세요' });

  try {
    const raw = await cmd('GET', 'meetup:' + code);
    if (!raw) return sendJson(res, 404, { error: '해당 코드의 모임을 찾을 수 없어요' });
    const meetup = JSON.parse(raw);
    const valid = dates.filter((d) => meetup.dates.indexOf(d) !== -1);
    if (valid.length === 0) return sendJson(res, 400, { error: '선택한 날짜가 모임 후보에 없어요' });

    // 같은 이름이면 덮어쓰기 (본인 수정 허용)
    await cmd('HSET', 'responses:' + code, name, JSON.stringify({ dates: valid, at: Date.now() }));
    return sendJson(res, 200, { ok: true });
  } catch (e) {
    return sendJson(res, 500, { error: e.code === 'NO_STORAGE' ? e.message : '제출에 실패했어요. 잠시 후 다시 시도해주세요.' });
  }
};
