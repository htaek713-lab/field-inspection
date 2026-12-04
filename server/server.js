'use strict';
/*
 * 정비안전팀 현장점검 관리시스템 — 사내 공유 서버
 * 설치 없이 Node.js 기본 기능만 사용합니다.
 * 실행: node server/server.js  [포트]   (기본 8080)
 * 데이터: ../data/db.json, ../data/photos/
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = +(process.argv[2] || process.env.PORT || 8080);
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data');
const PHOTOS = path.join(DATA, 'photos');
const DB_FILE = path.join(DATA, 'db.json');
const MAX_BODY = 200 * 1024 * 1024; // 요청 1건 최대 200MB

fs.mkdirSync(PHOTOS, { recursive: true });

/* ---------- 데이터 ---------- */
let db = { inspections: {}, photos: {}, accidents: {} };
if (fs.existsSync(DB_FILE)) {
  try { db = { ...db, ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }; }
  catch (e) { console.error('db.json을 읽지 못했습니다. 백업 후 새로 시작합니다.', e.message); fs.copyFileSync(DB_FILE, DB_FILE + '.broken-' + Date.now()); }
}
function save() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}
const safeId = id => (typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id) ? id : null);
const photoPath = (id, kind) => path.join(PHOTOS, `${id}${kind === 'thumb' ? '_t' : ''}.jpg`);

function writeDataURL(file, dataURL) {
  const m = /^data:[^;]+;base64,(.*)$/.exec(dataURL || '');
  if (!m) return false;
  fs.writeFileSync(file, Buffer.from(m[1], 'base64'));
  return true;
}
function rmPhoto(id) {
  delete db.photos[id];
  for (const k of ['full', 'thumb']) { try { fs.unlinkSync(photoPath(id, k)); } catch (e) { /* 없음 */ } }
}
/** 사진 저장: {meta..., blob?:dataURL, thumb?:dataURL} */
function putPhoto(p) {
  const id = safeId(p && p.id);
  if (!id) return;
  const { blob, thumb, __remote, ...meta } = p;
  if (blob) writeDataURL(photoPath(id, 'full'), blob);
  if (thumb) writeDataURL(photoPath(id, 'thumb'), thumb);
  else if (blob && !fs.existsSync(photoPath(id, 'thumb'))) writeDataURL(photoPath(id, 'thumb'), blob);
  if (!fs.existsSync(photoPath(id, 'full'))) return; // 파일 없는 메타는 저장하지 않음
  db.photos[id] = { ...meta, id };
}

/* ---------- HTTP ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.md': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };

function send(res, code, data, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
}
function body(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(new Error('요청이 너무 큽니다.')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null); } catch (e) { reject(new Error('잘못된 요청 형식')); } });
    req.on('error', reject);
  });
}

async function api(req, res, parts, query) {
  const [, , res1, id, sub] = parts; // ['', 'api', resource, id, sub]
  const M = req.method;

  if (res1 === 'ping') return send(res, 200, { ok: true, app: '정비안전팀 현장점검 관리시스템', time: new Date().toISOString(),
    counts: { inspections: Object.keys(db.inspections).length, photos: Object.keys(db.photos).length } });

  if (res1 === 'info') return send(res, 200, { ok: true, port: PORT, host: os.hostname(), ips: lanIPs(),
    counts: { inspections: Object.keys(db.inspections).length, photos: Object.keys(db.photos).length, accidents: Object.keys(db.accidents || {}).length } });

  /* 점검결과 */
  if (res1 === 'inspections') {
    if (M === 'GET' && !id) return send(res, 200, Object.values(db.inspections));
    const sid = safeId(id);
    if (!sid) return send(res, 400, { error: 'id 오류' });
    if (M === 'GET') return db.inspections[sid] ? send(res, 200, db.inspections[sid]) : send(res, 404, null);
    if (M === 'PUT') { const r = await body(req); db.inspections[sid] = { ...r, id: sid }; save(); return send(res, 200, { ok: true }); }
    if (M === 'DELETE') {
      delete db.inspections[sid];
      Object.values(db.photos).filter(p => p.inspectionId === sid).forEach(p => rmPhoto(p.id));
      save(); return send(res, 200, { ok: true });
    }
  }
  /* 점검결과 + 사진 일괄 저장 */
  if (res1 === 'save' && M === 'POST') {
    const { rec, photos = [], deleteIds = [] } = await body(req);
    const sid = safeId(rec && rec.id);
    if (!sid) return send(res, 400, { error: 'id 오류' });
    db.inspections[sid] = rec;
    photos.forEach(putPhoto);
    deleteIds.forEach(d => { const pid = safeId(d); if (pid) rmPhoto(pid); });
    save(); return send(res, 200, { ok: true });
  }
  /* 사진 */
  if (res1 === 'photos') {
    if (M === 'GET' && !id) {
      const list = Object.values(db.photos).filter(p => !query.inspectionId || p.inspectionId === query.inspectionId);
      return send(res, 200, list);
    }
    if (M === 'POST' && !id) { const arr = await body(req); (arr || []).forEach(putPhoto); save(); return send(res, 200, { ok: true }); }
    const sid = safeId(id);
    if (!sid) return send(res, 400, { error: 'id 오류' });
    if (M === 'GET') {
      const f = photoPath(sid, sub === 'thumb' ? 'thumb' : 'full');
      if (!fs.existsSync(f)) return send(res, 404, null);
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable' });
      return fs.createReadStream(f).pipe(res);
    }
    if (M === 'DELETE') { rmPhoto(sid); save(); return send(res, 200, { ok: true }); }
  }
  if (res1 === 'photo-counts' && M === 'GET') {
    const c = {}; Object.values(db.photos).forEach(p => { c[p.inspectionId] = (c[p.inspectionId] || 0) + 1; });
    return send(res, 200, c);
  }
  /* 산업재해 사고 */
  if (res1 === 'accidents') {
    if (M === 'GET' && !id) return send(res, 200, Object.values(db.accidents));
    if (M === 'POST' && id === 'bulk') { const arr = await body(req); (arr || []).forEach(a => { const aid = safeId(a && a.id); if (aid) db.accidents[aid] = a; }); save(); return send(res, 200, { ok: true }); }
    if (M === 'POST' && id === 'clear') { db.accidents = {}; save(); return send(res, 200, { ok: true }); }
    const sid = safeId(id);
    if (!sid) return send(res, 400, { error: 'id 오류' });
    if (M === 'PUT') { const a = await body(req); db.accidents[sid] = { ...a, id: sid }; save(); return send(res, 200, { ok: true }); }
    if (M === 'DELETE') { delete db.accidents[sid]; save(); return send(res, 200, { ok: true }); }
  }
  /* 일괄 등록·복원 */
  if (res1 === 'bulk' && M === 'POST') {
    const { inspections = [], photos = [] } = await body(req);
    inspections.forEach(r => { const rid = safeId(r && r.id); if (rid) db.inspections[rid] = r; });
    photos.forEach(putPhoto);
    save(); return send(res, 200, { ok: true });
  }
  if (res1 === 'clear' && M === 'POST') {
    Object.keys(db.photos).forEach(rmPhoto);
    db.inspections = {}; db.photos = {};
    save(); return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: '알 수 없는 요청' });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const parts = url.pathname.split('/');
  try {
    if (parts[1] === 'api') return await api(req, res, parts, Object.fromEntries(url.searchParams));
    // 정적 파일 (data·server 폴더는 제외)
    let p = decodeURIComponent(url.pathname);
    if (p === '/') p = '/index.html';
    const file = path.normalize(path.join(ROOT, p));
    const rel = path.relative(ROOT, file);
    if (rel.startsWith('..') || /^(data|server)([\\/]|$)/.test(rel) || path.basename(file).startsWith('.')) return send(res, 403, '접근할 수 없습니다.', 'text/plain; charset=utf-8');
    fs.readFile(file, (err, data) => {
      if (err) return send(res, 404, '파일을 찾을 수 없습니다.', 'text/plain; charset=utf-8');
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: e.message || '서버 오류' });
  }
});

server.on('error', e => {
  if (e.code === 'EADDRINUSE') console.error(`\n[오류] ${PORT}번 포트를 이미 사용 중입니다. 다른 포트로 실행하세요: node server/server.js 8081\n`);
  else console.error(e);
  process.exit(1);
});

function lanIPs() {
  return Object.values(os.networkInterfaces()).flat().filter(n => n && n.family === 'IPv4' && !n.internal).map(n => n.address);
}

server.listen(PORT, '0.0.0.0', () => {
  const ips = lanIPs();
  console.log('\n==============================================');
  console.log(' 정비안전팀 현장점검 관리시스템 — 공유 서버 실행 중');
  console.log('==============================================');
  console.log(` 이 PC에서 접속 : http://localhost:${PORT}`);
  ips.forEach(ip => console.log(` 동료 접속 주소 : http://${ip}:${PORT}`));
  console.log(` 동료 안내 페이지: http://localhost:${PORT}/share.html (접속 주소·QR코드)`);
  console.log(` 데이터 저장 위치: ${DATA}`);
  console.log('\n 이 창을 닫으면 서버가 종료됩니다. (Ctrl+C)\n');
});
