import express from 'express';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseWorkflow } from './workflow.mjs';

const app = express();
const root = fileURLToPath(new URL('.', import.meta.url));
const key = process.env.DIFY_API_KEY?.trim();
const base = process.env.DIFY_API_BASE_URL?.trim();
const repository = 'https://raw.githubusercontent.com/impjeong03-collab/artist-radar-db/main/ARTIST_RELATIONS.json';
let endpoint;
try {
  const url = new URL(base);
  if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash) {
    url.pathname = url.pathname.replace(/\/+$/, '') + '/workflows/run';
    endpoint = url;
  }
} catch {}

app.disable('x-powered-by');
app.use('/api', express.json({ limit: '8kb' }), (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.get('/api/status', (_req, res) => res.json({ configured: Boolean(endpoint && key) }));

let running = false;
const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

app.post('/api/run', async (req, res) => {
  if (!endpoint || !key) return res.status(503).json({ error: '서버 Secrets에 Dify 연결 정보를 등록해 주세요.' });
  if (!req.is('application/json') || req.get('sec-fetch-site') === 'cross-site') {
    return res.status(415).json({ error: '지원하지 않는 요청입니다.' });
  }
  const { keyword, start_date, end_date, user } = req.body ?? {};
  if (typeof keyword !== 'string' || !keyword.trim() || keyword.trim().length > 100 ||
      !isDate(start_date) || !isDate(end_date) || start_date > end_date ||
      typeof user !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(user)) {
    return res.status(400).json({ error: '검색어, 입력 날짜 또는 브라우저 식별자를 확인해 주세요.' });
  }
  if (running) return res.status(429).json({ error: '진행 중인 분석이 있습니다. 완료 후 다시 실행해 주세요.' });
  running = true;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        inputs: { keyword: keyword.trim(), start_date, end_date },
        response_mode: 'blocking',
        user: 'radar-' + createHash('sha256').update(user).digest('hex').slice(0, 32)
      }),
      signal: AbortSignal.timeout(95000)
    });
    if (!response.ok) return res.status(502).json({ error: `Dify 요청 실패 (HTTP ${response.status}). API 주소, 키 또는 게시 상태를 확인해 주세요.` });
    const result = parseWorkflow(await response.json());
    return res.json(result);
  } catch (error) {
    const message = error.code === 'WORKFLOW_RESPONSE' ? error.message
      : error.name === 'TimeoutError' ? 'Dify 응답 시간이 초과되었습니다. Dify 실행 기록을 확인해 주세요.'
      : 'Dify 응답을 읽을 수 없습니다. 연결 상태와 blocking 응답 설정을 확인해 주세요.';
    return res.status(502).json({ error: message });
  } finally {
    running = false;
  }
});

app.get('/api/artists', async (_req, res) => {
  try {
    const result = await fetch(repository, { signal: AbortSignal.timeout(12000) });
    if (!result.ok) throw new Error(`GitHub HTTP ${result.status}`);
    const json = await result.json();
    const relations = Array.isArray(json) ? json : json?.relations ?? json?.artist_relations ?? json?.ARTIST_RELATIONS;
    if (!Array.isArray(relations) || relations.some(row => typeof row?.artist_name !== 'string')) {
      throw new Error('공개 DB의 JSON 구조를 확인해 주세요.');
    }
    return res.json({
      relations,
      asOf: typeof json.as_of_date === 'string' ? json.as_of_date : null,
      types: json.relation_types ?? {},
      statuses: json.status_definitions ?? {}
    });
  } catch (error) {
    const detail = /^GitHub HTTP |^공개 DB/.test(error.message) ? ` (${error.message})` : '';
    return res.status(502).json({ error: `아티스트 DB를 불러오지 못했습니다.${detail}` });
  }
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'API 경로를 확인해 주세요.' }));
app.use('/api', (error, _req, res, _next) => res.status(error.status || 500).json({ error: '요청 형식을 확인해 주세요.' }));

if (process.argv.includes('--production') || process.env.NODE_ENV === 'production') {
  app.use(express.static(root + 'dist'));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    root, appType: 'spa',
    server: { middlewareMode: true, fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/server.mjs', '**/workflow.mjs'] } }
  });
  app.use(vite.middlewares);
}

const port = Number(process.env.PORT || 3000);
app.listen(port, process.env.HOST || '0.0.0.0', () => console.log(`ARTIST RADAR · port ${port}`));
