const { cmd, sendJson } = require('./_kv.js');

// KPI 대시보드용 집계. STATS_KEY 환경변수를 설정하면 ?key= 로만 열람 가능.
module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'GET만 지원해요' });
  const url = new URL(req.url, 'http://localhost');
  const adminKey = process.env.STATS_KEY || '';
  if (adminKey && url.searchParams.get('key') !== adminKey) {
    return sendJson(res, 403, { error: '열람 권한이 없어요 (?key= 를 확인해주세요)' });
  }

  try {
    const codes = (await cmd('SMEMBERS', 'codes')) || [];
    const rows = [];
    for (const code of codes) {
      const raw = await cmd('GET', 'meetup:' + code);
      if (!raw) continue;
      let meetup;
      try { meetup = JSON.parse(raw); } catch (e) { continue; }
      const respCount = Number(await cmd('HLEN', 'responses:' + code)) || 0;
      const visits = Number(await cmd('HGET', 'stats:' + code, 'visits')) || 0;
      rows.push({
        code,
        title: meetup.title,
        createdAt: meetup.createdAt || null,
        dateCount: (meetup.dates || []).length,
        visits,
        responses: respCount,
        completionRate: visits > 0 ? Math.round((respCount / visits) * 1000) / 10 : null,
      });
    }
    rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    const totalVisits = rows.reduce((s, r) => s + r.visits, 0);
    const totalResponses = rows.reduce((s, r) => s + r.responses, 0);
    return sendJson(res, 200, {
      rows,
      summary: {
        meetups: rows.length,
        totalVisits,
        totalResponses,
        overallCompletionRate: totalVisits > 0 ? Math.round((totalResponses / totalVisits) * 1000) / 10 : null,
      },
    });
  } catch (e) {
    return sendJson(res, 500, { error: e.code === 'NO_STORAGE' ? e.message : '집계에 실패했어요.' });
  }
};
