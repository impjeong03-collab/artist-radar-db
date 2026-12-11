import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Bookmark,
  Database, FileSearch, LayoutDashboard, Newspaper, Radar, Search, Settings,
  SlidersHorizontal, Workflow
} from 'lucide-react';
import './style.css';

const repo = 'https://github.com/impjeong03-collab/artist-radar-db';
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
const tabs = [
  ['dashboard', '대시보드', LayoutDashboard], ['issues', '통합 이슈 탐색', Search],
  ['analysis', '추가 자료 분석', FileSearch], ['artists', '아티스트 DB', Database],
  ['saved', '저장한 이슈', Bookmark], ['settings', '설정', Settings]
];
const groups = { ranked: '평가 완료', pending: '평가 보류', excluded: '제외' };
const text = value => typeof value === 'string' ? value : '';
const label = (row, ...keys) => keys.map(key => text(row[key])).find(Boolean) || '';
const issueKey = (issue, run) => JSON.stringify([run, String(issue.issue_id)]);
function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem('radar.saved') || '[]');
    return Array.isArray(saved) ? saved.filter(row => typeof row?.key === 'string' && row.issue && Array.isArray(row.candidates)) : [];
  } catch { return []; }
}
function getUser() {
  let id = localStorage.getItem('radar.device');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('radar.device', id);
  }
  return id;
}
async function request(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '요청을 처리하지 못했습니다.');
  return data;
}
function safeUrl(value) {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; }
  catch { return null; }
}
function Source({ value }) {
  const url = safeUrl(value);
  return url ? <a href={url} target="_blank" rel="noreferrer">{value} <ArrowUpRight size={13}/></a> : <span>{value}</span>;
}
function Values({ title, values, links = false }) {
  const items = (Array.isArray(values) ? values : [values]).filter(item => typeof item === 'string' && item.trim());
  if (!items.length) return null;
  return <div className="values"><strong>{title}</strong><ul>{items.map((item, i) =>
    <li key={i}>{links ? <Source value={item}/> : item}</li>)}</ul></div>;
}
function Empty({ icon: Icon = Search, title, description, children }) {
  return <div className="empty"><span className="empty-icon"><Icon size={22}/></span><strong>{title}</strong><p>{description}</p>{children}</div>;
}
function Section({ title, icon: Icon, action, children }) {
  return <section className="panel"><div className="panel-title"><h2>{Icon && <Icon size={18}/>} {title}</h2>{action}</div>{children}</section>;
}
function IssueList({ entries, onOpen }) {
  return <div className="issue-list">{entries.map(entry => <button className="issue-row" key={entry.key} onClick={() => onOpen(entry)}>
    <span><small>{entry.issue.category || '분야 미분류'}</small><strong>{entry.issue.issue_title}</strong>
      {entry.issue.summary && <em>{entry.issue.summary}</em>}</span><span className="row-end">{entry.candidates.length}개 후보 <ArrowRight size={17}/></span>
  </button>)}</div>;
}
function Candidate({ candidate: row }) {
  const score = row.link_index ?? row.total_score ?? row.artist_link_index ?? row.score;
  return <article className="candidate">
    <div className="candidate-head"><h3>{row.artist_name}</h3><span className="badge">{groups[row.group]}</span></div>
    <div className="candidate-facts">
      <div><small>관련성 점수</small><strong>{typeof row.relevance === 'number' ? `${row.relevance} / 5` : '평가 보류'}</strong></div>
      <div><small>실제 영향</small><strong>{text(row.actual_impact) || '미확인'}</strong></div>
      <div><small>종합 점수</small><strong>{typeof score === 'number' ? score : '평가 보류'}</strong></div>
    </div>
    {row.connection_type && <p>연결 유형 · {row.connection_type}</p>}
    {row.decision_reason && <p>{row.decision_reason}</p>}
    <Values title="연결 경로" values={row.connection_path}/>
    <Values title="기사 요약에서 확인된 내용" values={row.confirmed_facts}/>
    <Values title="미확인 정보" values={row.unconfirmed_information}/>
    <Values title="추가 확인 질문" values={row.verification_questions}/>
    <Values title="추가 확인 대상" values={row.verification_targets}/>
    <Values title="보도 출처" values={row.news_sources} links/>
    <Values title="관계 근거" values={row.relation_sources} links/>
  </article>;
}
function App() {
  const [tab, setTab] = useState('dashboard');
  const [selected, setSelected] = useState(null);
  const [keyword, setKeyword] = useState('');
  const [result, setResult] = useState(null);
  const [configured, setConfigured] = useState(null);
  const [statusError, setStatusError] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(loadSaved);
  const [storageError, setStorageError] = useState('');
  const [filter, setFilter] = useState('');
  const [category, setCategory] = useState('');
  const [group, setGroup] = useState('');
  const [artists, setArtists] = useState(null);
  const [artistError, setArtistError] = useState('');
  const [artistLoading, setArtistLoading] = useState(false);
  const [artistQuery, setArtistQuery] = useState('');

  async function checkStatus() {
    setStatusError(false);
    try { setConfigured((await request('/api/status')).configured); }
    catch { setConfigured(null); setStatusError(true); }
  }
  useEffect(() => { void checkStatus(); }, []);
  async function loadArtists() {
    setArtistLoading(true);
    setArtistError('');
    try { setArtists(await request('/api/artists')); }
    catch (e) { setArtistError(e.message); }
    finally { setArtistLoading(false); }
  }
  function navigate(next) {
    setSelected(null);
    setTab(next);
    if (next === 'artists' && !artists && !artistLoading) void loadArtists();
  }
  async function run(event) {
    event.preventDefault();
    if (!keyword.trim() || running) return;
    setError('');
    setRunning(true);
    try {
      const data = await request('/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: keyword.trim(), start_date: day, end_date: day, user: getUser() }) });
      setResult({ ...data, displayId: data.runId || crypto.randomUUID() });
      setCategory('');
      setGroup('');
      setFilter('');
    } catch (e) { setError(e.message); }
    finally { setRunning(false); }
  }
  const entries = result?.issues.map(issue => ({
    key: issueKey(issue, result.displayId), issue,
    candidates: result.candidates.filter(row => String(row.issue_id) === String(issue.issue_id))
  })) || [];
  const categories = [...new Set(entries.map(entry => text(entry.issue.category)).filter(Boolean))].sort((a,b) => a.localeCompare(b,'ko'));
  const filtered = entries.filter(({ issue, candidates }) =>
    (!category || issue.category === category) && (!group || candidates.some(row => row.group === group)) &&
    [issue.issue_title, issue.summary, ...candidates.map(row => row.artist_name)].join(' ').toLowerCase().includes(filter.trim().toLowerCase())
  );
  const orphanCount = result?.candidates.filter(row => !entries.some(entry => String(entry.issue.issue_id) === String(row.issue_id))).length || 0;
  const isSaved = selected && saved.some(row => row.key === selected.key);
  function toggleSaved() {
    setStorageError('');
    const next = isSaved ? saved.filter(row => row.key !== selected.key) : [selected, ...saved];
    try { localStorage.setItem('radar.saved', JSON.stringify(next)); setSaved(next); }
    catch { setStorageError('이 브라우저에 이슈를 저장할 수 없습니다.'); }
  }
  const status = result ? '실제 응답 검증 완료' : statusError ? '서버 확인 실패' : configured === null ? '설정 확인 중'
    : configured ? '실행 검증 대기' : 'Secrets 미설정';
  const page = tabs.find(item => item[0] === tab)[1];
  const visibleArtists = (artists?.relations || []).filter(row => [row.artist_name, row.relation_type,
    artists.types[row.relation_type], row.related_entity?.name, row.related_entity]
    .filter(value => typeof value === 'string').join(' ').toLowerCase().includes(artistQuery.trim().toLowerCase()));
  const artistGroups = Map.groupBy(visibleArtists, row => row.artist_name);

  return <div className="shell">
    <aside className="sidebar">
      <button className="brand" onClick={() => navigate('dashboard')}><span className="brand-icon"><Radar size={26}/></span>
        <span>ARTIST <b>RADAR</b><small>취재 지원 워크스페이스</small></span></button>
      <nav aria-label="주 메뉴">{tabs.map(([id, title, Icon]) =>
        <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => navigate(id)}>
          <Icon size={18}/>{title}{tab === id && <span className="nav-dot"/>}
        </button>)}</nav>
      <div className="sidebar-bottom"><Activity size={16}/> Dify Workflow <span className={result ? 'dot good' : 'dot'}/></div>
    </aside>
    <div className="body">
      <header className="topbar"><span>워크스페이스 <ArrowDownRight size={13}/> <strong>{selected ? '사건 상세' : page}</strong></span>
        <button className="status" onClick={() => navigate('settings')}><span className={result ? 'dot good' : 'dot'}/>{status}</button></header>
      <main>
        {selected ? <>
          <button className="link back" onClick={() => setSelected(null)}><ArrowLeft size={16}/> {page}</button>
          <div className="heading detail-heading"><div><small>{selected.issue.category || '분야 미분류'}</small>
            <h1>{selected.issue.issue_title}</h1><p>{selected.issue.summary}</p></div>
            <button className="secondary" onClick={toggleSaved}><Bookmark size={17} fill={isSaved ? 'currentColor' : 'none'}/>{isSaved ? '저장 해제' : '이슈 저장'}</button></div>
          {storageError && <p className="notice error" role="alert">{storageError}</p>}
          <p className="notice">연결 분석은 기사 요약과 공개 관계 자료를 바탕으로 합니다. 실제 영향은 각 후보에서 별도로 표시합니다.</p>
          <Section title="보도 정보" icon={Newspaper}>
            <div className="pad"><p>{label(selected.issue, 'published_at', 'published_date', 'pub_date', 'date', 'news_date') || '보도일 미제공'}</p>
              <Values title="출처" values={selected.issue.source_urls ?? selected.issue.news_sources ?? selected.issue.sources ?? label(selected.issue, 'source_url', 'url', 'link', 'source')} links/></div>
          </Section>
          <Section title="아티스트 연결 후보" icon={Workflow}>{selected.candidates.length ?
            <div className="cards">{selected.candidates.map((row, i) => <Candidate key={i} candidate={row}/>)}</div>
            : <Empty title="연결 후보가 없습니다" description="이 사건에 연결된 후보가 응답에 없습니다."/>}</Section>
        </> : <>
          <div className="heading"><h1>{page}</h1><p>{{
            dashboard: '최신 기사와 아티스트 연결 후보를 한곳에서 살펴보세요.',
            issues: '수집한 사건을 분야, 후보 상태, 검색어로 좁혀보세요.',
            analysis: '기사 외의 공개 자료를 취재에 활용하는 공간입니다.',
            artists: '아티스트의 공개 활동과 사업 관계를 검색하세요.',
            saved: '이 브라우저에 보관한 취재 이슈입니다.',
            settings: 'Dify 워크플로우와 데이터 소스 상태를 확인하세요.'
          }[tab]}</p></div>
          {tab === 'dashboard' && <>
            <div className="run-card">
              <div className="radar-decoration" aria-hidden="true"><i/><i/><i/></div>
              <div className="run-content"><div className="run-title"><Radar size={19}/> 워크플로우 검색</div>
                <form onSubmit={run}><label className="query"><Search size={19}/><input aria-label="분석 키워드" placeholder="검색할 키워드를 입력하세요" value={keyword} onChange={e => setKeyword(e.target.value)} maxLength={100} required/></label>
                  <button className="primary" disabled={running || !keyword.trim()}>{running ? '분석 중…' : '분석 실행'} <ArrowRight size={17}/></button></form>
                <small>날짜 필터 미구현 · 워크플로우에는 오늘 날짜를 입력값으로 전달합니다.</small>
              </div>
            </div>
            {error && <p role="alert" className="notice error">{error}{result && ` · 직전 결과(${result.keyword})를 표시합니다.`}</p>}
            {result && <p className="notice">검색 키워드 · <strong>{result.keyword}</strong><br/>이 결과는 기사 요약을 기반으로 합니다.{orphanCount > 0 && ` 연결할 사건 ID가 없는 후보 ${orphanCount}건이 있습니다.`}</p>}
            <div className="metrics">{[
              ['수집 뉴스', result?.counts.news, Newspaper], ['분석 사건', result?.issues.length, FileSearch],
              ['전체 연결 후보', result?.counts.total, Workflow], ['평가 보류', result?.counts.pending, Activity]
            ].map(([name, value, Icon]) => <div className="metric" key={name}><span>{name}<Icon size={17}/></span><strong>{value ?? '—'}</strong><small>{result ? '건' : '실행 결과 대기'}</small></div>)}</div>
            {result && <p className="notice">후보 분류 · 평가 완료 {result.counts.ranked}건 / 평가 보류 {result.counts.pending}건 / 제외 {result.counts.excluded}건</p>}
            <div className="dashboard-grid">
              <Section title="주요 연결 이슈" icon={Workflow} action={<button className="link" onClick={() => navigate('issues')}>전체 보기 <ArrowRight size={15}/></button>}>
                {entries.length ? <IssueList entries={[...entries].sort((a,b) => b.candidates.filter(row => row.group === 'ranked').length - a.candidates.filter(row => row.group === 'ranked').length).slice(0, 5)} onOpen={setSelected}/>
                  : <Empty icon={Radar} title={result ? '분석된 사건이 없습니다' : '아직 분석 결과가 없습니다'} description={result ? '워크플로우가 사건 0건을 반환했습니다.' : '키워드 분석을 실행하면 사건과 연결 후보가 나타납니다.'}/>}
              </Section>
              <Section title="최신 뉴스" icon={Newspaper}>
                {result?.news.length ? <div className="news-list">{[...result.news].sort((a,b) => {
                  const date = row => Date.parse(label(row, 'pubDate', 'published_at', 'pub_date', 'date')) || 0;
                  return date(b) - date(a);
                }).map((row,i) => {
                  const url = safeUrl(label(row, 'originallink', 'url', 'link', 'source_url'));
                  const headline = label(row, 'title', 'news_title').replace(/<\/?b>/gi, '') || '제목 미제공';
                  return <article key={i}>{url ? <a href={url} target="_blank" rel="noreferrer">{headline} <ArrowUpRight size={13}/></a> : <strong>{headline}</strong>}
                    <small>{label(row, 'pubDate', 'published_at', 'pub_date', 'date')}</small></article>;
                })}</div> : <Empty icon={Newspaper} title="표시할 뉴스가 없습니다" description={result ? '워크플로우가 기사 0건을 반환했습니다.' : '수집한 기사와 원문 링크가 이곳에 표시됩니다.'}/>}
              </Section>
            </div>
            {result?.report && <details className="panel report"><summary>종합 취재 지원 보고서</summary><pre>{result.report}</pre></details>}
          </>}
          {tab === 'issues' && <Section title="사건 목록" icon={SlidersHorizontal}>
            <div className="filters"><input aria-label="이슈 검색" placeholder="사건 또는 아티스트 검색" value={filter} onChange={e => setFilter(e.target.value)}/>
              <select aria-label="분야" value={category} onChange={e => setCategory(e.target.value)}><option value="">전체 분야</option>{categories.map(item => <option key={item}>{item}</option>)}</select>
              <select aria-label="후보 상태" value={group} onChange={e => setGroup(e.target.value)}><option value="">전체 후보 상태</option>{Object.entries(groups).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></div>
            {filtered.length ? <IssueList entries={filtered} onOpen={setSelected}/> :
              <Empty title={result ? '조건에 맞는 사건이 없습니다' : '분석 결과가 없습니다'} description={result ? '검색어 또는 필터를 조정해 보세요.' : '대시보드에서 키워드 분석을 실행하세요.'}/>}
          </Section>}
          {tab === 'analysis' && <Section title="추가 자료 분석" icon={FileSearch}><Empty icon={FileSearch} title="미구현" description="자료 입력, 업로드 및 분석은 준비 중입니다."/></Section>}
          {tab === 'saved' && <Section title={`저장한 이슈 · ${saved.length}건`} icon={Bookmark}>{saved.length ?
            <IssueList entries={saved} onOpen={setSelected}/> : <Empty icon={Bookmark} title="저장한 이슈가 없습니다" description="사건 상세에서 이슈를 저장할 수 있습니다."/>}</Section>}
          {tab === 'artists' && <Section title="공개 관계 데이터" icon={Database} action={<a className="link" href={repo} target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={15}/></a>}>
            <div className="filters"><input aria-label="아티스트 검색" placeholder="아티스트, 관계 유형 또는 대상 검색" value={artistQuery} onChange={e => setArtistQuery(e.target.value)}/></div>
            {artists && <p className="pad">공개 관계 {visibleArtists.length}건{artists.asOf && ` · DB 기준일 ${artists.asOf}`}</p>}
            {artistLoading ? <p className="pad" role="status">공개 DB를 불러오는 중입니다…</p> : artistError ?
              <Empty icon={Database} title="공개 DB 조회 실패" description={artistError}><button className="secondary" onClick={loadArtists}>다시 시도</button></Empty>
              : !artistGroups.size ? <Empty icon={Database} title="표시할 관계가 없습니다" description="검색어를 확인해 주세요."/>
              : <div className="cards">{[...artistGroups].sort(([a],[b]) => a.localeCompare(b, 'ko')).map(([name, rows]) =>
                <details className="candidate" key={name}><summary>{name} · {rows.length}건</summary>{rows.map((row, index) =>
                  <div className="relation" key={row.relation_id || index}><strong>{artists.types[row.relation_type] || row.relation_type || '관계 유형 미제공'}</strong>
                    <p>{text(row.related_entity) || text(row.related_entity?.name) || '관계 대상 미제공'}</p>
                    {row.summary && <p>{row.summary}</p>}
                    <small>{[artists.statuses[row.status]?.label || row.status, row.start_date, row.end_date].filter(item => typeof item === 'string' && item).join(' · ')}</small>
                    <Values title="공개 출처" values={Array.isArray(row.evidence) && row.evidence.length ? row.evidence.map(entry => entry?.url) : row.source_url} links/></div>)}</details>)}</div>}
          </Section>}
          {tab === 'settings' && <>
            <Section title="Dify API 연결" icon={Activity} action={<button className="link" onClick={checkStatus}>설정 다시 확인</button>}>
              <div className="pad"><p><strong>{status}</strong></p><p>Google AI Studio 프로젝트의 Settings → Secrets에서 서버 환경변수를 등록하세요.</p>
                <dl><dt>DIFY_API_BASE_URL</dt><dd>Dify 액세스 지점에 표시된 API 엔드포인트</dd><dt>DIFY_API_KEY</dt><dd>게시된 워크플로우의 API 키</dd></dl>
                <p>등록 후 대시보드에서 검색을 한 번 실행하면 실제 응답 구조를 검사합니다.</p></div>
            </Section>
            <Section title="언론사 맞춤 URL" icon={Settings}><p className="pad">추후 지원</p></Section>
          </>}
        </>}
        <footer>ARTIST RADAR <span>기사 요약 기반 취재 지원</span></footer>
      </main>
    </div>
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
