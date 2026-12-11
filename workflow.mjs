const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const records = value => Array.isArray(value) && value.every(object);
const count = value => Number.isSafeInteger(value) && value >= 0;
const id = value => Number.isSafeInteger(value) || (typeof value === 'string' && value.trim() !== '');
const fail = message => { throw Object.assign(new Error(message), { code: 'WORKFLOW_RESPONSE' }); };

export function parseWorkflow(payload) {
  const data = payload?.data;
  if (!object(data)) fail('Dify 응답에서 data 객체를 찾지 못했습니다.');
  if (data.status !== 'succeeded') fail('Dify 실행이 완료되지 않았습니다. 워크플로우 실행 기록을 확인해 주세요.');
  const outputs = data.outputs;
  if (!object(outputs)) fail('Dify 응답에 data.outputs 객체가 없습니다.');
  const fields = {
    report: value => typeof value === 'string',
    keyword: value => typeof value === 'string',
    news_count: count,
    news_data: value => typeof value === 'string',
    issues: value => object(value) && records(value.issues) && value.issues.every(row =>
      id(row.issue_id) && typeof row.issue_title === 'string'),
    ranked_candidates: records,
    pending_candidates: records,
    excluded_candidates: records,
    ranked_count: count,
    pending_count: count,
    excluded_count: count,
    total_count: count
  };
  const invalid = Object.keys(fields).filter(field => !fields[field](outputs[field]));
  if (invalid.length) fail(`Dify 출력 스키마 불일치 · ${invalid.join(', ')}. OUTPUT 노드의 연결값과 타입을 확인해 주세요.`);

  let news;
  try { news = JSON.parse(outputs.news_data); }
  catch { fail('Dify 출력 스키마 불일치 · news_data가 유효한 JSON 문자열이어야 합니다.'); }
  const newsRows = Array.isArray(news) ? news : news?.items ?? news?.news ?? news?.articles;
  if (!records(newsRows)) fail('Dify 출력 스키마 불일치 · news_data에서 기사 객체 배열을 찾지 못했습니다.');

  const candidates = [];
  for (const group of ['ranked', 'pending', 'excluded']) {
    const rows = outputs[group + '_candidates'];
    if (rows.length !== outputs[group + '_count']) fail(`Dify 후보 배열과 건수가 일치하지 않습니다 · ${group}`);
    if (rows.some(row => !id(row.issue_id) || typeof row.artist_name !== 'string')) {
      fail(`Dify 후보의 issue_id 또는 artist_name 형식을 확인해 주세요 · ${group}`);
    }
    candidates.push(...rows.map(row => ({ ...row, group })));
  }
  if (outputs.total_count !== candidates.length) fail('Dify 전체 후보 건수가 배열과 일치하지 않습니다.');
  return {
    runId: typeof payload.workflow_run_id === 'string' ? payload.workflow_run_id : null,
    keyword: outputs.keyword,
    report: outputs.report,
    news: newsRows,
    issues: outputs.issues.issues,
    candidates,
    counts: {
      news: outputs.news_count, total: outputs.total_count,
      ranked: outputs.ranked_count, pending: outputs.pending_count, excluded: outputs.excluded_count
    }
  };
}
