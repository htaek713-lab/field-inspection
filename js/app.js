'use strict';
/* =====================================================================
 * 정비안전팀 현장점검 관리시스템 - 화면 및 기능
 * ===================================================================== */

/* ---------- 상수 ---------- */
const RESULTS = ['양호', '개선 필요', '개선 미흡', '개선 완료'];
const RESULT_KEY = { '양호': 'good', '개선 필요': 'need', '개선 미흡': 'poor', '개선 완료': 'done' };
const RESULT_DESC = {
  '양호': '별도 개선조치 불필요',
  '개선 필요': '개선계획 수립 필요',
  '개선 미흡': '추가 개선조치 필요',
  '개선 완료': '개선조치 완료',
};
const STATUSES = ['미조치', '개선 진행 중', '개선 완료', '개선 지연'];
const EDITABLE_STATUSES = ['미조치', '개선 진행 중', '개선 완료'];
const STATUS_KEY = { '미조치': 's-none', '개선 진행 중': 's-prog', '개선 완료': 's-done', '개선 지연': 's-delay', '해당 없음': 's-na' };
const COLOR = {
  good: '#16a34a', need: '#ea580c', poor: '#dc2626', done: '#2563eb',
  's-none': '#64748b', 's-prog': '#0d9488', 's-done': '#2563eb', 's-delay': '#991b1b', primary: '#1e3a5f',
};
const PHOTO_KINDS = { inspect: '현장 사진', before: '개선 전', after: '개선 후' };
const RESULT_RANK = { '개선 미흡': 0, '개선 필요': 1, '개선 완료': 2, '양호': 3 };
const STATUS_RANK = { '개선 지연': 0, '미조치': 1, '개선 진행 중': 2, '개선 완료': 3, '해당 없음': 4 };

/* ---------- 유틸 ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nl2br = (s) => esc(s).replace(/\n/g, '<br>');
const pad = (n) => String(n).padStart(2, '0');
const fmtDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => fmtDate(new Date());
const fmtDateTime = (iso) => { if (!iso) return ''; const d = new Date(iso); return `${fmtDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
const truncate = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
const fmtBytes = (b) => (b == null ? '-' : b < 1024 ** 2 ? `${(b / 1024).toFixed(0)} KB` : b < 1024 ** 3 ? `${(b / 1024 ** 2).toFixed(1)} MB` : `${(b / 1024 ** 3).toFixed(2)} GB`);
const pctOf = (v, t) => (t ? Math.round((v / t) * 1000) / 10 : 0);
function countBy(arr, fn) { const m = {}; for (const x of arr) { const k = fn(x); m[k] = (m[k] || 0) + 1; } return m; }
function stamp() { const d = new Date(); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`; }
function ddayText(due) {
  if (!due) return '';
  const n = daysBetween(todayStr(), due);
  return n === 0 ? 'D-Day' : n > 0 ? `D-${n}` : `D+${-n}`;
}
function store(key, val) { try { if (val === undefined) return localStorage.getItem(key); localStorage.setItem(key, val); } catch { return null; } return null; }

/* ---------- 상태 판정 (점검결과와 진행상태는 별도 관리) ---------- */
function progressStatus(r) {
  if (!r || r.result === '양호') return '해당 없음';
  const a = r.action || {};
  if (a.status === '개선 완료') return '개선 완료';
  if (a.dueDate && a.dueDate < todayStr()) return '개선 지연';
  return a.status || '미조치';
}
const isTarget = (r) => r.result !== '양호';
const isOpen = (r) => { const s = progressStatus(r); return s !== '개선 완료' && s !== '해당 없음'; };
function priority(r) {
  const s = progressStatus(r);
  if (s === '개선 완료' || s === '해당 없음') return -100;
  let p = 0;
  if (r.result === '개선 미흡') p += 100; else if (r.result === '개선 필요') p += 50;
  if (s === '개선 지연') p += 30;
  return p;
}

/* ---------- 표시 요소 ---------- */
const resultBadge = (r) => (r ? `<span class="badge ${RESULT_KEY[r]}">${esc(r)}</span>` : '');
const statusBadge = (s) => `<span class="badge ${STATUS_KEY[s] || ''}">${s === '개선 지연' ? '⚠ ' : ''}${esc(s)}</span>`;
function dueTag(r) {
  const a = r.action || {};
  if (!a.dueDate || !isOpen(r)) return '';
  const t = ddayText(a.dueDate);
  return `<span class="dday ${t.startsWith('D+') ? 'over' : ''}">${t}</span>`;
}

/* ---------- 사진 URL 관리 ---------- */
const urlPool = new Set();
function blobUrl(blob) { const u = URL.createObjectURL(blob); urlPool.add(u); return u; }
function releaseUrls() { urlPool.forEach((u) => URL.revokeObjectURL(u)); urlPool.clear(); }

/* =====================================================================
 * 공통 UI: 모달, 확인창, 토스트, 사진 확대
 * ===================================================================== */
const view = document.getElementById('view');
const modalRoot = document.getElementById('modal-root');
const modalStack = [];

function openModal({ title = '', body = '', footer = '', size = '', className = '', onClose, noBackdropClose = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal ${size} ${className}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    ${title ? `<div class="modal-head"><h3>${esc(title)}</h3><button type="button" class="icon-btn modal-x" aria-label="닫기">✕</button></div>` : ''}
    <div class="modal-body">${body}</div>
    ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
  </div>`;
  modalRoot.appendChild(wrap);
  document.body.classList.add('modal-open');
  const m = {
    el: wrap, closed: false, noBackdropClose,
    close() {
      if (m.closed) return;
      m.closed = true;
      wrap.remove();
      const i = modalStack.indexOf(m);
      if (i >= 0) modalStack.splice(i, 1);
      if (!modalStack.length) document.body.classList.remove('modal-open');
      if (onClose) onClose();
    },
  };
  modalStack.push(m);
  let downOnBackdrop = false;
  wrap.addEventListener('mousedown', (e) => { downOnBackdrop = e.target === wrap; });
  wrap.addEventListener('click', (e) => { if (e.target === wrap && downOnBackdrop && !m.noBackdropClose) m.close(); });
  $('.modal-x', wrap)?.addEventListener('click', () => (m.requestClose ? m.requestClose() : m.close()));
  return m;
}
function closeAllModals() { [...modalStack].reverse().forEach((m) => m.close()); }
document.addEventListener('keydown', (e) => {
  const top = modalStack[modalStack.length - 1];
  if (!top) return;
  if (e.key === 'Escape') { e.preventDefault(); top.requestClose ? top.requestClose() : top.close(); }
  else if (top.onKey) top.onKey(e);
});

function confirmDialog(message, { title = '확인', okText = '확인', cancelText = '취소', danger = false } = {}) {
  return new Promise((resolve) => {
    let result = false;
    const m = openModal({
      title, size: 'sm',
      body: `<p class="confirm-msg">${nl2br(message)}</p>`,
      footer: `${cancelText ? `<button type="button" class="btn" data-act="cancel">${esc(cancelText)}</button>` : ''}
               <button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-act="ok">${esc(okText)}</button>`,
      onClose: () => resolve(result),
    });
    $('[data-act=ok]', m.el).onclick = () => { result = true; m.close(); };
    $('[data-act=cancel]', m.el)?.addEventListener('click', () => m.close());
    setTimeout(() => $('[data-act=ok]', m.el)?.focus(), 30);
  });
}
const alertDialog = (message, title = '알림') => confirmDialog(message, { title, cancelText: '' });

function toast(msg, type = 'ok') {
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  $('#toast-root').appendChild(t);
  setTimeout(() => t.classList.add('hide'), 2600);
  setTimeout(() => t.remove(), 3100);
}

/** 사진 확대 보기 (좌우 이동, 키보드, 스와이프, 탭하여 원본 크기) */
function openLightbox(items, start = 0) {
  if (!items.length) return;
  let i = Math.max(0, Math.min(start, items.length - 1));
  const m = openModal({
    className: 'lightbox',
    body: `<button type="button" class="lb-close" aria-label="닫기">✕</button>
      <button type="button" class="lb-nav prev" aria-label="이전 사진">‹</button>
      <div class="lb-stage"><img alt="점검사진 확대"></div>
      <button type="button" class="lb-nav next" aria-label="다음 사진">›</button>
      <div class="lb-cap"></div>`,
  });
  const img = $('img', m.el), cap = $('.lb-cap', m.el), stage = $('.lb-stage', m.el);
  const show = () => {
    const it = items[i];
    img.src = it.url;
    stage.classList.remove('zoomed');
    cap.innerHTML = `<span class="lb-count">${i + 1} / ${items.length}</span>
      <span class="badge kind">${PHOTO_KINDS[it.kind] || '사진'}</span>
      <span>${esc(it.desc || '(설명 없음)')}</span>
      ${it.location ? `<span class="muted-light">· 촬영위치: ${esc(it.location)}</span>` : ''}`;
    $$('.lb-nav', m.el).forEach((b) => { b.hidden = items.length < 2; });
  };
  const move = (d) => { i = (i + d + items.length) % items.length; show(); };
  $('.prev', m.el).onclick = () => move(-1);
  $('.next', m.el).onclick = () => move(1);
  $('.lb-close', m.el).onclick = () => m.close();
  img.onclick = () => stage.classList.toggle('zoomed');
  stage.addEventListener('click', (e) => { if (e.target === stage) m.close(); });
  m.onKey = (e) => { if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1); };
  let sx = null;
  stage.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (sx == null || stage.classList.contains('zoomed')) return;
    const dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 50) move(dx < 0 ? 1 : -1);
    sx = null;
  });
  show();
}
/** container 안의 [data-lb] 요소 클릭 시 photos[index] 확대 */
function bindLightbox(container, photos) {
  container.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lb]');
    if (!b || !container.contains(b)) return;
    e.preventDefault();
    const list = JSON.parse(b.dataset.lbSet || 'null');
    if (list) openLightbox(list.map((k) => photos[k]), list.indexOf(Number(b.dataset.lb)));
    else openLightbox(photos, Number(b.dataset.lb));
  });
}

/* =====================================================================
 * 사진 처리
 * ===================================================================== */
async function compressImage(file, maxSize = 1600, quality = 0.82) {
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error(`이미지를 읽을 수 없습니다: ${file.name}`));
      im.src = src;
    });
    const w = img.naturalWidth, h = img.naturalHeight;
    const scale = Math.min(1, maxSize / Math.max(w, h));
    const cw = Math.round(w * scale), ch = Math.round(h * scale);
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
    if (!blob) throw new Error('사진 변환에 실패했습니다.');
    return (/jpe?g/i.test(file.type) && scale === 1 && file.size <= blob.size) ? file : blob;
  } finally {
    URL.revokeObjectURL(src);
  }
}

/**
 * 사진 편집기 (등록 화면·조치관리 공용)
 * state: { items: [{id?, blob, url, desc, location, kind}], removed: [id] }
 */
function PhotoEditor(host, state, { kinds, addKind, showKindSelect = false, emptyText = '등록된 사진이 없습니다.', onChange = () => {} }) {
  function render() {
    const list = state.items.map((p, idx) => ({ p, idx })).filter((x) => kinds.includes(x.p.kind));
    host.innerHTML = `
      <div class="photo-actions">
        <label class="btn"><input type="file" accept="image/*" capture="environment" class="sr-only" data-in="cam">📷 사진 촬영</label>
        <label class="btn"><input type="file" accept="image/*" multiple class="sr-only" data-in="pick">🖼 사진 선택(여러 장)</label>
        <span class="muted small photo-status">사진은 자동으로 용량이 최적화되어 저장됩니다.</span>
      </div>
      <div class="photo-edit-grid">${list.length ? list.map(({ p, idx }) => `
        <div class="photo-edit" data-idx="${idx}">
          <button type="button" class="thumb" data-view="${idx}" title="크게 보기"><img src="${p.url}" alt="${esc(p.desc || '점검사진')}"></button>
          <div class="photo-fields">
            ${showKindSelect ? `<select data-f="kind" aria-label="사진 구분">${Object.entries(PHOTO_KINDS).map(([k, v]) => `<option value="${k}" ${p.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`
              : `<span class="badge kind">${PHOTO_KINDS[p.kind]}</span>`}
            <input type="text" data-f="desc" placeholder="사진 설명" value="${esc(p.desc)}" aria-label="사진 설명">
            <input type="text" data-f="location" placeholder="촬영 위치" value="${esc(p.location)}" aria-label="촬영 위치">
          </div>
          <button type="button" class="icon-btn del" data-del="${idx}" title="사진 삭제" aria-label="사진 삭제">🗑</button>
        </div>`).join('') : `<p class="empty small">${esc(emptyText)}</p>`}
      </div>`;
  }
  host.addEventListener('change', async (e) => {
    const input = e.target.closest('input[type=file]');
    if (input) {
      const files = [...input.files];
      input.value = '';
      if (!files.length) return;
      const status = $('.photo-status', host);
      let added = 0;
      for (const [n, f] of files.entries()) {
        if (status) status.textContent = `사진 처리 중… (${n + 1}/${files.length})`;
        try {
          const blob = await compressImage(f);
          state.items.push({ blob, url: blobUrl(blob), desc: '', location: '', kind: addKind, createdAt: new Date().toISOString() });
          added++;
        } catch (err) {
          toast(err.message, 'err');
        }
      }
      render();
      onChange();
      if (added) toast(`사진 ${added}장이 추가되었습니다.`);
      return;
    }
    const sel = e.target.closest('select[data-f]');
    if (sel) {
      state.items[Number(sel.closest('.photo-edit').dataset.idx)].kind = sel.value;
      onChange();
    }
  });
  host.addEventListener('input', (e) => {
    const f = e.target.closest('input[data-f]');
    if (!f) return;
    state.items[Number(f.closest('.photo-edit').dataset.idx)][f.dataset.f] = f.value;
    onChange(true);
  });
  host.addEventListener('click', async (e) => {
    const v = e.target.closest('[data-view]');
    if (v) {
      const list = state.items.filter((p) => kinds.includes(p.kind));
      openLightbox(list, list.indexOf(state.items[Number(v.dataset.view)]));
      return;
    }
    const d = e.target.closest('[data-del]');
    if (d) {
      const ok = await confirmDialog('이 사진을 삭제하시겠습니까?\n(저장 버튼을 눌러야 최종 반영됩니다.)', { title: '사진 삭제', okText: '삭제', danger: true });
      if (!ok) return;
      const [p] = state.items.splice(Number(d.dataset.del), 1);
      if (p.id != null) state.removed.push(p.id);
      render();
      onChange();
    }
  });
  render();
  return { render };
}

function photoGallery(photos, filterKinds) {
  const list = photos.map((p, i) => ({ p, i })).filter(({ p }) => !filterKinds || filterKinds.includes(p.kind));
  if (!list.length) return '<p class="empty small">등록된 사진이 없습니다.</p>';
  return `<div class="gallery">${list.map(({ p, i }) => `
    <figure class="g-item">
      <button type="button" class="thumb" data-lb="${i}" title="크게 보기"><img src="${p.url}" alt="${esc(p.desc || '점검사진')}" loading="lazy"></button>
      <figcaption><span class="badge kind">${PHOTO_KINDS[p.kind] || '사진'}</span> ${esc(p.desc || '')}
        ${p.location ? `<div class="muted small">촬영위치: ${esc(p.location)}</div>` : ''}</figcaption>
    </figure>`).join('')}</div>`;
}

/** 개선 전·후 비교 (개선 전 사진이 없으면 점검 시 현장 사진 사용) */
function compareHtml(photos) {
  const idx = (k) => photos.map((p, i) => (p.kind === k ? i : -1)).filter((i) => i >= 0);
  const after = idx('after');
  let before = idx('before');
  const usingInspect = !before.length;
  if (usingInspect) before = idx('inspect');
  if (!after.length && !before.length) return '';
  const col = (ids, title, cls) => `<div class="cmp-col ${cls}"><div class="cmp-title">${title}</div>${ids.length
    ? ids.map((i) => `<figure><button type="button" class="thumb" data-lb="${i}" data-lb-set='${JSON.stringify([...before, ...after])}'><img src="${photos[i].url}" alt=""></button>
        <figcaption>${esc(photos[i].desc || '')}${photos[i].location ? ` <span class="muted">(${esc(photos[i].location)})</span>` : ''}</figcaption></figure>`).join('')
    : '<p class="empty small">사진 없음</p>'}</div>`;
  return `<section class="d-sec compare"><h4>개선 전·후 비교</h4>
    <div class="cmp-grid">${col(before, usingInspect ? '개선 전 (점검 시 현장 사진)' : '개선 전', 'before')}${col(after, '개선 후', 'after')}</div></section>`;
}

/* =====================================================================
 * 라우터
 * ===================================================================== */
let formDirty = false;
let skipNextRoute = false;
let currentHash = location.hash;
const routes = {
  dashboard: renderDashboard, new: renderForm, edit: renderForm, list: renderList,
  actions: renderActions, stats: renderStats, backup: renderBackup,
};
function parseHash() {
  const h = decodeURI(location.hash.replace(/^#\/?/, '')) || 'dashboard';
  const [path, qs] = h.split('?');
  const [name, param] = path.split('/');
  return { name, param, query: new URLSearchParams(qs || '') };
}
function go(hash) { if (location.hash === hash) router(); else location.hash = hash; }

async function router() {
  if (skipNextRoute) { skipNextRoute = false; return; }
  if (formDirty && location.hash !== currentHash) {
    if (!window.confirm('작성 중인 내용이 저장되지 않았습니다.\n이 화면을 벗어나시겠습니까?')) {
      skipNextRoute = true;
      location.hash = currentHash;
      return;
    }
  }
  formDirty = false;
  currentHash = location.hash;
  const r = parseHash();
  closeAllModals();
  releaseUrls();
  const navName = r.name === 'edit' ? 'list' : r.name;
  $$('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === navName));
  $(`#nav a[data-route="${navName}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  try {
    await (routes[r.name] || renderDashboard)(r);
  } catch (err) {
    console.error(err);
    view.innerHTML = `<div class="card error-box"><h3>화면을 표시하는 중 오류가 발생했습니다.</h3><p>${esc(err.message)}</p></div>`;
  }
  window.scrollTo(0, 0);
  updateNavBadge();
}
window.addEventListener('hashchange', router);
window.addEventListener('beforeunload', (e) => { if (formDirty) { e.preventDefault(); e.returnValue = ''; } });

async function updateNavBadge() {
  const all = await DB.getAllInspections();
  const n = all.filter((r) => progressStatus(r) === '개선 지연').length;
  const b = $('#badge-delay');
  b.textContent = n ? n : '';
  b.hidden = !n;
}

/* =====================================================================
 * 1. 메인 대시보드
 * ===================================================================== */
function miniRow(r) {
  const st = progressStatus(r);
  return `<li class="mini-row ${RESULT_KEY[r.result]}" data-open="${r.id}" tabindex="0">
    <div class="mini-main">${resultBadge(r.result)}<b>${esc(r.location)}</b><span class="muted"> · ${esc(truncate(r.target, 24))}</span>
      <div class="muted small">${r.date} · ${esc(truncate(r.item, 36))}</div></div>
    <div class="mini-side">${isTarget(r) ? statusBadge(st) : ''}${dueTag(r)}</div>
  </li>`;
}
function bindOpenRows(container) {
  container.addEventListener('click', (e) => {
    const row = e.target.closest('[data-open]');
    if (row && !e.target.closest('a,button')) openDetail(Number(row.dataset.open));
  });
  container.addEventListener('keydown', (e) => {
    const row = e.target.closest('[data-open]');
    if (row && e.key === 'Enter') openDetail(Number(row.dataset.open));
  });
}

async function renderDashboard() {
  const all = await DB.getAllInspections();
  const rc = countBy(all, (r) => r.result);
  const targets = all.filter(isTarget);
  const sc = countBy(targets, progressStatus);
  const delayed = sc['개선 지연'] || 0;
  const needPoor = (rc['개선 필요'] || 0) + (rc['개선 미흡'] || 0);
  const openList = targets.filter(isOpen).sort((a, b) => priority(b) - priority(a) || (a.action?.dueDate || '9999').localeCompare(b.action?.dueDate || '9999'));
  const recent = [...all].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || b.id - a.id).slice(0, 5);
  const card = (label, n, key, href, sub = '') => `<a class="stat-card ${key}" href="${href}">
      <span class="stat-label">${label}</span><span class="stat-num">${n}<small>건</small></span>${sub ? `<span class="stat-sub">${sub}</span>` : ''}</a>`;
  const listHref = (res) => `#/list?result=${encodeURIComponent(res)}`;

  view.innerHTML = `
    <div class="page-head"><h2>메인 대시보드</h2><a class="btn primary" href="#/new">＋ 점검결과 등록</a></div>
    ${delayed ? `<a class="alert alert-delay" href="#/actions?status=${encodeURIComponent('개선 지연')}">
        <span class="alert-ico">⚠</span><span>개선 예정일이 지난 <b>개선 지연</b> 항목이 <b>${delayed}건</b> 있습니다. 즉시 조치 현황을 확인하세요.</span><span class="alert-go">확인 →</span></a>` : ''}
    <div class="stat-grid">
      ${card('전체 점검', all.length, 'total', '#/list')}
      ${card('양호', rc['양호'] || 0, 'good', listHref('양호'), RESULT_DESC['양호'])}
      ${card('개선 필요', rc['개선 필요'] || 0, 'need emph', listHref('개선 필요'), RESULT_DESC['개선 필요'])}
      ${card('개선 미흡', rc['개선 미흡'] || 0, 'poor emph', listHref('개선 미흡'), RESULT_DESC['개선 미흡'])}
      ${card('개선 완료', rc['개선 완료'] || 0, 'done', listHref('개선 완료'), RESULT_DESC['개선 완료'])}
    </div>
    <section class="card focus-card">
      <div class="focus-head"><h3>개선 관리 대상 (개선 필요 + 개선 미흡)</h3><a href="#/actions" class="link">이행관리 바로가기 →</a></div>
      <div class="focus-grid">
        <a href="#/actions?status=${encodeURIComponent('미완료')}" class="focus-item main"><span>${needPoor}</span>관리 대상 합계</a>
        <a href="#/actions?status=${encodeURIComponent('미조치')}" class="focus-item s-none"><span>${sc['미조치'] || 0}</span>미조치</a>
        <a href="#/actions?status=${encodeURIComponent('개선 진행 중')}" class="focus-item s-prog"><span>${sc['개선 진행 중'] || 0}</span>개선 진행 중</a>
        <a href="#/actions?status=${encodeURIComponent('개선 지연')}" class="focus-item s-delay ${delayed ? 'blink' : ''}"><span>${delayed}</span>개선 지연</a>
        <a href="#/actions?status=${encodeURIComponent('개선 완료')}" class="focus-item s-done"><span>${sc['개선 완료'] || 0}</span>조치 완료</a>
      </div>
    </section>
    <div class="grid-2">
      <section class="card"><h3>점검결과별 현황</h3>
        ${Charts.donut(RESULTS.map((r) => ({ label: r, value: rc[r] || 0, color: COLOR[RESULT_KEY[r]], href: listHref(r) })), { centerLabel: '전체 점검' })}
      </section>
      <section class="card"><h3>개선조치 진행상태</h3>
        ${Charts.bars(STATUSES.map((s) => ({ label: s, value: sc[s] || 0, color: COLOR[STATUS_KEY[s]], href: `#/actions?status=${encodeURIComponent(s)}` })), { height: 180 })}
      </section>
    </div>
    <div class="grid-2">
      <section class="card"><div class="card-head"><h3>우선 조치 대상</h3><a class="link" href="#/actions">전체 보기 →</a></div>
        ${openList.length ? `<ul class="mini-list">${openList.slice(0, 5).map(miniRow).join('')}</ul>` : '<p class="empty">조치가 필요한 미완료 항목이 없습니다.</p>'}
      </section>
      <section class="card"><div class="card-head"><h3>최근 등록된 점검결과</h3><a class="link" href="#/list">전체 보기 →</a></div>
        ${recent.length ? `<ul class="mini-list">${recent.map(miniRow).join('')}</ul>` : `<div class="empty">아직 등록된 점검결과가 없습니다.<br><a class="btn primary" href="#/new" style="margin-top:12px">첫 점검결과 등록하기</a></div>`}
      </section>
    </div>`;
  bindOpenRows(view);
}

/* =====================================================================
 * 2. 현장점검 결과 등록 / 수정
 * ===================================================================== */
async function renderForm({ name, param }) {
  const isEdit = name === 'edit';
  const all = await DB.getAllInspections();
  let rec = { date: todayStr(), result: '', action: { status: '미조치' } };
  const state = { items: [], removed: [] };
  if (isEdit) {
    rec = await DB.getInspection(Number(param));
    if (!rec) { view.innerHTML = '<div class="card empty">해당 점검결과를 찾을 수 없습니다. <a href="#/list">목록으로</a></div>'; return; }
    state.items = (await DB.getPhotos(rec.id)).map((p) => ({ ...p, url: blobUrl(p.blob) }));
  } else {
    rec.dept = store('last.dept') || '';
    rec.inspector = store('last.inspector') || '';
  }
  const a = rec.action || {};
  const dl = (id, values) => `<datalist id="${id}">${uniq(values).map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`;
  const field = (label, html, { req = false, cls = '', hint = '' } = {}) =>
    `<div class="field ${cls}"><label>${label}${req ? ' <em class="req">*</em>' : ''}</label>${html}${hint ? `<small class="hint">${hint}</small>` : ''}<small class="err-msg"></small></div>`;
  const inp = (n, v, extra = '') => `<input name="${n}" value="${esc(v)}" ${extra}>`;
  const ta = (n, v, ph = '', rows = 3) => `<textarea name="${n}" rows="${rows}" placeholder="${esc(ph)}">${esc(v)}</textarea>`;

  view.innerHTML = `
    <div class="page-head"><h2>${isEdit ? `점검결과 수정 <small class="muted">No.${rec.id}</small>` : '현장점검 결과 등록'}</h2>
      ${isEdit ? `<a class="btn" href="#/list">목록으로</a>` : ''}</div>
    <div class="form-error card" hidden></div>
    <form id="insp-form" class="insp-form" novalidate autocomplete="off">
      ${dl('dl-dept', all.map((r) => r.dept))}${dl('dl-inspector', all.map((r) => r.inspector))}
      ${dl('dl-location', all.map((r) => r.location))}${dl('dl-manager', all.map((r) => r.action?.manager))}
      <section class="card form-sec"><h3><span class="sec-no">①</span>기본정보</h3>
        <div class="form-grid">
          ${field('점검일자', inp('date', rec.date, 'type="date"'), { req: true })}
          ${field('점검부서', inp('dept', rec.dept, 'list="dl-dept" placeholder="예) 정비안전팀"'), { req: true })}
          ${field('점검자', inp('inspector', rec.inspector, 'list="dl-inspector" placeholder="성명"'), { req: true })}
          ${field('점검장소', inp('location', rec.location, 'list="dl-location" placeholder="예) 제2공장 압연라인"'), { req: true })}
          ${field('대상 설비 및 작업명', inp('target', rec.target, 'placeholder="예) 천장크레인 와이어로프 교체작업"'), { req: true, cls: 'full' })}
        </div>
      </section>
      <section class="card form-sec"><h3><span class="sec-no">②</span>점검내용</h3>
        <div class="form-grid">
          ${field('점검 항목', inp('item', rec.item, 'placeholder="예) 방호장치 설치상태"'), { req: true, cls: 'full' })}
          ${field('세부 점검내용', ta('detail', rec.detail, '점검한 세부 내용을 입력하세요.'), { cls: 'full' })}
          ${field('발견된 위험요인', ta('hazard', rec.hazard, '예) 회전체 덮개 미설치로 협착 위험', 2), { cls: 'full' })}
          ${field('현장 상황 및 특이사항', ta('note', rec.note, '현장 상황, 특이사항', 2), { cls: 'full' })}
        </div>
      </section>
      <section class="card form-sec"><h3><span class="sec-no">③</span>점검결과 <em class="req">*</em></h3>
        <div class="result-pick" data-field="result">
          ${RESULTS.map((x) => `<label class="pick ${RESULT_KEY[x]}"><input type="radio" name="result" value="${x}" ${rec.result === x ? 'checked' : ''}>
            <span class="pick-title">${x}</span><small>${RESULT_DESC[x]}</small></label>`).join('')}
        </div>
        <small class="err-msg result-err"></small>
      </section>
      <section class="card form-sec"><h3><span class="sec-no">④</span>점검사진</h3>
        <div id="photo-editor"></div>
      </section>
      <section class="card form-sec" id="action-sec"><h3><span class="sec-no">⑤</span>개선방안</h3>
        <p class="good-note" hidden>점검결과가 <b>양호</b>이므로 별도 개선조치가 필요하지 않습니다.</p>
        <div class="form-grid action-fields">
          ${field('개선조치 내용', ta('a_content', a.content, '개선조치 계획 및 내용'), { cls: 'full' })}
          ${field('개선 담당자', inp('a_manager', a.manager, 'list="dl-manager" placeholder="담당자 성명"'))}
          ${field('개선 완료 예정일', inp('a_due', a.dueDate, 'type="date"'), { hint: '예정일이 지나면 자동으로 \'개선 지연\' 처리됩니다.' })}
          ${field('개선 진행상태', `<select name="a_status">${EDITABLE_STATUSES.map((s) => `<option ${(a.status || '미조치') === s ? 'selected' : ''}>${s}</option>`).join('')}</select>`)}
          ${field('개선 완료일', inp('a_done', a.doneDate, 'type="date"'))}
        </div>
      </section>
      <div class="form-actions sticky-actions">
        <a class="btn" href="${isEdit ? '#/list' : '#/dashboard'}">취소</a>
        <button type="submit" class="btn primary lg">${isEdit ? '수정 내용 저장' : '점검결과 등록'}</button>
      </div>
    </form>`;

  const form = $('#insp-form');
  const markDirty = () => { formDirty = true; };
  PhotoEditor($('#photo-editor'), state, {
    kinds: ['inspect', 'before', 'after'], addKind: 'inspect', showKindSelect: true,
    emptyText: '현장 사진을 촬영하거나 선택해 첨부하세요. 여러 장 등록할 수 있습니다.', onChange: markDirty,
  });
  form.addEventListener('input', markDirty);
  form.addEventListener('change', markDirty);

  const syncResult = () => {
    const res = form.result.value;
    const good = res === '양호';
    $('.action-fields', form).hidden = good;
    $('.good-note', form).hidden = !good;
    $('#action-sec').classList.toggle('muted-sec', good);
    if (res === '개선 완료') {
      form.a_status.value = '개선 완료';
      if (!form.a_done.value) form.a_done.value = todayStr();
    }
  };
  $$('input[name=result]', form).forEach((r) => r.addEventListener('change', syncResult));
  form.a_status.addEventListener('change', () => {
    if (form.a_status.value === '개선 완료' && !form.a_done.value) form.a_done.value = todayStr();
  });
  syncResult();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    // 주의: form.elements['item']은 컬렉션의 item() 메서드를 반환하므로 name 속성으로 직접 조회
    const el = (n) => form.querySelector(`[name="${n}"]`);
    const g = (n) => (el(n)?.value || '').trim();
    const data = {
      date: g('date'), dept: g('dept'), inspector: g('inspector'), location: g('location'), target: g('target'),
      item: g('item'), detail: g('detail'), hazard: g('hazard'), note: g('note'),
      result: form.result.value || '',
      action: { content: g('a_content'), manager: g('a_manager'), dueDate: g('a_due'), doneDate: g('a_done'), status: g('a_status') || '미조치' },
    };
    // 필수 항목 검사
    const required = { date: '점검일자', dept: '점검부서', inspector: '점검자', location: '점검장소', target: '대상 설비 및 작업명', item: '점검 항목' };
    const missing = [];
    $$('.field', form).forEach((f) => { f.classList.remove('invalid'); $('.err-msg', f).textContent = ''; });
    $('.result-pick', form).classList.remove('invalid');
    $('.result-err', form).textContent = '';
    for (const [k, label] of Object.entries(required)) {
      if (!data[k]) {
        missing.push(label);
        const f = el(k).closest('.field');
        f.classList.add('invalid');
        $('.err-msg', f).textContent = `${label}을(를) 입력하세요.`;
      }
    }
    if (!data.result) {
      missing.push('점검결과');
      $('.result-pick', form).classList.add('invalid');
      $('.result-err', form).textContent = '점검결과를 선택하세요.';
    }
    const errBox = $('.form-error');
    if (missing.length) {
      errBox.hidden = false;
      errBox.innerHTML = `<b>필수 입력항목이 누락되어 저장할 수 없습니다.</b><br>누락 항목: ${missing.map(esc).join(', ')}`;
      (form.querySelector('.invalid input, .invalid textarea') || $('.result-pick.invalid', form) || errBox).scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast('필수 입력항목을 확인하세요.', 'err');
      return;
    }
    errBox.hidden = true;

    if (data.result === '양호') {
      data.action.status = '';
    } else {
      if (data.result === '개선 완료') data.action.status = '개선 완료';
      if ((data.result === '개선 필요' || data.result === '개선 미흡') && (!data.action.manager || !data.action.dueDate)) {
        const ok = await confirmDialog(`'${data.result}' 항목은 개선 담당자와 개선 완료 예정일 지정이 권장됩니다.\n비어 있는 상태로 저장하시겠습니까?`, { title: '개선계획 확인', okText: '그대로 저장', cancelText: '입력하기' });
        if (!ok) { form.a_manager.focus(); return; }
      }
      if (data.action.status === '개선 완료' && data.result !== '개선 완료') {
        const ch = await confirmDialog(`개선 진행상태가 '개선 완료'입니다.\n점검결과도 '개선 완료'로 변경할까요?`, { title: '점검결과 변경', okText: '개선 완료로 변경', cancelText: '그대로 유지' });
        if (ch) data.result = '개선 완료';
      }
      if (data.action.status === '개선 완료' && !data.action.doneDate) data.action.doneDate = todayStr();
    }

    const ok = await confirmDialog(isEdit ? `No.${rec.id} 점검결과를 수정하시겠습니까?` : '입력한 점검결과를 등록하시겠습니까?', { title: isEdit ? '수정 확인' : '등록 확인', okText: isEdit ? '수정' : '등록' });
    if (!ok) return;
    const now = new Date().toISOString();
    const saveRec = {
      ...(isEdit ? rec : {}), ...data,
      photoCount: state.items.length, photoCounts: countBy(state.items, (p) => p.kind),
      createdAt: isEdit ? rec.createdAt : now, updatedAt: now,
    };
    try {
      const id = await DB.saveInspection(saveRec, { put: state.items, del: state.removed });
      store('last.dept', data.dept);
      store('last.inspector', data.inspector);
      formDirty = false;
      toast(isEdit ? '수정되었습니다.' : '등록되었습니다.');
      go(`#/list?open=${id}`);
    } catch (err) {
      console.error(err);
      alertDialog(`저장 중 오류가 발생했습니다.\n${err.message}\n(저장공간이 부족하면 사진 수를 줄이거나 백업 후 정리하세요.)`, '저장 실패');
    }
  });
}

/* =====================================================================
 * 상세보기 / 삭제 / 인쇄
 * ===================================================================== */
const kvT = (label, text, multi = false, cls = '') =>
  `<div class="${cls}"><dt>${label}</dt><dd>${text ? (multi ? nl2br(text) : esc(text)) : '<span class="muted">-</span>'}</dd></div>`;
const kvH = (label, html, cls = '') => `<div class="${cls}"><dt>${label}</dt><dd>${html}</dd></div>`;

function detailHtml(r, photos) {
  const st = progressStatus(r);
  const a = r.action || {};
  return `
    <div class="detail-status ${RESULT_KEY[r.result]}">
      ${resultBadge(r.result)}<span>${RESULT_DESC[r.result] || ''}</span>
      ${isTarget(r) ? `<span class="ds-right">진행상태 ${statusBadge(st)} ${dueTag(r)}</span>` : ''}
    </div>
    <section class="d-sec"><h4>① 기본정보</h4><dl class="kv">
      ${kvT('점검일자', r.date)}${kvT('점검부서', r.dept)}${kvT('점검자', r.inspector)}${kvT('점검장소', r.location)}
      ${kvT('대상 설비 및 작업명', r.target, false, 'full')}</dl></section>
    <section class="d-sec"><h4>② 점검내용</h4><dl class="kv">
      ${kvT('점검 항목', r.item, false, 'full')}${kvT('세부 점검내용', r.detail, true, 'full')}
      ${kvT('발견된 위험요인', r.hazard, true, 'full')}${kvT('현장 상황 및 특이사항', r.note, true, 'full')}</dl></section>
    ${isTarget(r) ? `<section class="d-sec"><h4>⑤ 개선방안</h4><dl class="kv">
      ${kvT('개선조치 내용', a.content, true, 'full')}
      ${kvT('개선 담당자', a.manager || '미지정')}
      ${kvH('개선 완료 예정일', a.dueDate ? `${esc(a.dueDate)} ${dueTag(r)}` : '<span class="muted">미지정</span>')}
      ${kvT('개선 완료일', a.doneDate)}
      ${kvH('개선 진행상태', statusBadge(st))}</dl></section>` : ''}
    <section class="d-sec"><h4>④ 점검사진 <small class="muted">(${photos.length}장)</small></h4>${photoGallery(photos)}</section>
    ${photos.some((p) => p.kind === 'after') ? compareHtml(photos) : ''}
    <p class="meta muted small">등록 ${fmtDateTime(r.createdAt)} · 최종 수정 ${fmtDateTime(r.updatedAt)}</p>`;
}

async function openDetail(id) {
  const rec = await DB.getInspection(id);
  if (!rec) { toast('해당 자료를 찾을 수 없습니다.', 'err'); return; }
  const photos = (await DB.getPhotos(id)).map((p) => ({ ...p, url: blobUrl(p.blob) }));
  const m = openModal({
    title: `점검결과 상세 (No.${rec.id})`, size: 'lg',
    body: detailHtml(rec, photos),
    footer: `<button type="button" class="btn" data-act="print">🖨 인쇄</button>
      <button type="button" class="btn danger-outline" data-act="del">삭제</button>
      ${isTarget(rec) ? '<button type="button" class="btn" data-act="action">🛠 조치 관리</button>' : ''}
      <a class="btn primary" href="#/edit/${rec.id}">수정</a>`,
  });
  bindLightbox($('.modal-body', m.el), photos);
  $('[data-act=print]', m.el).onclick = () => printRecord(rec, photos);
  $('[data-act=del]', m.el).onclick = async () => { if (await deleteRecord(rec.id)) { m.close(); router(); } };
  $('[data-act=action]', m.el)?.addEventListener('click', () => { m.close(); openActionModal(rec.id); });
}

async function deleteRecord(id) {
  const ok = await confirmDialog(`No.${id} 점검결과를 삭제하시겠습니까?\n첨부된 사진도 함께 삭제되며 되돌릴 수 없습니다.`, { title: '삭제 확인', okText: '삭제', danger: true });
  if (!ok) return false;
  await DB.deleteInspection(id);
  toast('삭제되었습니다.');
  return true;
}

async function printHtml(html) {
  const area = $('#print-area');
  area.innerHTML = html;
  await Promise.all($$('img', area).map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))));
  const cleanup = () => { area.innerHTML = ''; window.removeEventListener('afterprint', cleanup); };
  window.addEventListener('afterprint', cleanup);
  window.print();
}
function printRecord(rec, photos) {
  printHtml(`<div class="print-doc">
    <div class="print-head"><h1>현장점검 결과서</h1><div>정비안전팀 현장점검 관리시스템 · No.${rec.id} · 출력일 ${todayStr()}</div></div>
    ${detailHtml(rec, photos)}
    <table class="sign-table"><tr><th>점검자</th><th>개선 담당자</th><th>확인자</th></tr><tr><td>${esc(rec.inspector)}</td><td>${esc(rec.action?.manager || '')}</td><td></td></tr></table>
  </div>`);
}

/* =====================================================================
 * 3. 점검결과 목록 및 조회
 * ===================================================================== */
function applyFilters(all, q) {
  const get = (k) => (q.get(k) || '').trim();
  const from = get('from'), to = get('to'), dept = get('dept'), loc = get('location'), insp = get('inspector');
  const res = get('result'), mgr = get('manager'), st = get('status'), kw = get('q');
  const has = (v, s) => String(v || '').toLowerCase().includes(s.toLowerCase());
  return all.filter((r) =>
    (!from || r.date >= from) && (!to || r.date <= to) && (!dept || r.dept === dept) &&
    (!loc || has(r.location, loc)) && (!insp || has(r.inspector, insp)) && (!res || r.result === res) &&
    (!mgr || has(r.action?.manager, mgr)) &&
    (!st || (st === '미완료' ? isOpen(r) : progressStatus(r) === st)) &&
    (!kw || [r.item, r.detail, r.hazard, r.note, r.target, r.location, r.dept, r.inspector, r.action?.content].some((v) => has(v, kw))));
}
function sortRecords(list, key = 'date', dir = 'desc') {
  const val = {
    id: (r) => r.id, date: (r) => r.date, location: (r) => r.location || '',
    result: (r) => RESULT_RANK[r.result] ?? 9, status: (r) => STATUS_RANK[progressStatus(r)] ?? 9,
    manager: (r) => r.action?.manager || '￿', due: (r) => (isOpen(r) && r.action?.dueDate) || '9999-99-99',
    priority: (r) => priority(r),
  }[key] || ((r) => r.date);
  const sign = dir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    const x = val(a), y = val(b);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ko');
    return c * sign || (b.date || '').localeCompare(a.date || '') || b.id - a.id;
  });
}
const SORT_OPTIONS = [
  ['date:desc', '점검일자 최신순'], ['date:asc', '점검일자 오래된순'], ['priority:desc', '조치 우선순위순'],
  ['id:desc', '등록번호 역순'], ['due:asc', '개선 예정일 임박순'], ['result:asc', '점검결과(미흡→양호)'],
];

async function renderList({ query }) {
  const all = await DB.getAllInspections();
  const key = query.get('sort') || 'date', dir = query.get('dir') || 'desc';
  const rows = sortRecords(applyFilters(all, query), key, dir);
  const q = (k) => esc(query.get(k) || '');
  const filterKeys = ['from', 'to', 'dept', 'location', 'inspector', 'result', 'manager', 'status', 'q'];
  const active = filterKeys.filter((k) => query.get(k)).length;
  const sel = (n, opts, cur, all = '전체') => `<select name="${n}"><option value="">${all}</option>${opts.map((o) => `<option ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  const th = (label, k) => {
    const on = key === k;
    const nd = on && dir === 'desc' ? 'asc' : 'desc';
    return `<th class="sortable ${on ? 'on' : ''}" data-sort="${k}" data-dir="${nd}" title="정렬">${label}<span class="arr">${on ? (dir === 'desc' ? '▼' : '▲') : '↕'}</span></th>`;
  };
  const openFilter = active > 0 || window.matchMedia('(min-width: 960px)').matches;

  view.innerHTML = `
    <div class="page-head"><h2>점검결과 목록 및 조회</h2>
      <div class="head-actions"><button type="button" class="btn" id="btn-csv">⬇ 검색결과 CSV</button><a class="btn primary" href="#/new">＋ 등록</a></div></div>
    <form class="card filter-card" id="filter">
      <details ${openFilter ? 'open' : ''}><summary>🔍 검색 조건 ${active ? `<span class="chip-count">${active}개 적용</span>` : ''}</summary>
      <div class="filter-grid">
        <div class="field span2"><label>점검기간</label><div class="range"><input type="date" name="from" value="${q('from')}" aria-label="시작일"><span>~</span><input type="date" name="to" value="${q('to')}" aria-label="종료일"></div></div>
        <div class="field"><label>점검부서</label>${sel('dept', uniq(all.map((r) => r.dept)), query.get('dept'))}</div>
        <div class="field"><label>점검장소</label><input name="location" value="${q('location')}" placeholder="장소명 일부"></div>
        <div class="field"><label>점검자</label><input name="inspector" value="${q('inspector')}" placeholder="성명"></div>
        <div class="field"><label>점검결과</label>${sel('result', RESULTS, query.get('result'))}</div>
        <div class="field"><label>개선 담당자</label><input name="manager" value="${q('manager')}" placeholder="성명"></div>
        <div class="field"><label>개선 진행상태</label>${sel('status', ['미완료', ...STATUSES, '해당 없음'], query.get('status'))}</div>
        <div class="field span2"><label>키워드</label><input name="q" value="${q('q')}" placeholder="점검항목·위험요인·개선조치 등 내용 검색"></div>
      </div>
      <div class="filter-actions"><a class="btn" href="#/list">초기화</a><button type="submit" class="btn primary">검색</button></div>
      </details>
    </form>
    <div class="list-toolbar">
      <span>검색결과 <b>${rows.length}</b>건 <span class="muted">/ 전체 ${all.length}건</span></span>
      <label class="sort-label">정렬 <select id="sort-sel">${SORT_OPTIONS.map(([v, l]) => `<option value="${v}" ${v === `${key}:${dir}` ? 'selected' : ''}>${l}</option>`).join('')}
        ${SORT_OPTIONS.some(([v]) => v === `${key}:${dir}`) ? '' : `<option selected value="${key}:${dir}">사용자 정렬</option>`}</select></label>
    </div>
    ${rows.length ? `<div class="table-wrap"><table class="data-table rec-table">
      <thead><tr>${th('번호', 'id')}${th('점검일자', 'date')}${th('점검장소', 'location')}<th>점검내용</th>${th('점검결과', 'result')}<th>개선방안</th>${th('개선 담당자', 'manager')}${th('개선 진행상태', 'status')}<th>관리</th></tr></thead>
      <tbody>${rows.map((r) => {
        const st = progressStatus(r);
        return `<tr class="rrow ${RESULT_KEY[r.result]} ${st === '개선 지연' ? 'delay' : ''}" data-open="${r.id}" tabindex="0">
          <td data-label="번호" class="c-no">${r.id}</td>
          <td data-label="점검일자">${r.date}</td>
          <td data-label="점검장소">${esc(r.location)}<div class="muted small">${esc(r.dept)} · ${esc(r.inspector)}</div></td>
          <td data-label="점검내용" class="c-content"><b>${esc(truncate(r.item, 40))}</b><div class="muted small">${esc(truncate(r.target, 40))}</div>
            ${r.photoCount ? `<button type="button" class="photo-chip" data-photos="${r.id}" title="사진 보기">📷 ${r.photoCount}</button>` : ''}</td>
          <td data-label="점검결과">${resultBadge(r.result)}</td>
          <td data-label="개선방안">${isTarget(r) ? esc(truncate(r.action?.content, 40)) || '<span class="muted">미입력</span>' : '<span class="muted">-</span>'}</td>
          <td data-label="개선 담당자">${isTarget(r) ? esc(r.action?.manager) || '<span class="muted">미지정</span>' : '<span class="muted">-</span>'}</td>
          <td data-label="개선 진행상태">${statusBadge(st)} ${dueTag(r)}</td>
          <td data-label="관리" class="c-act"><button type="button" class="btn sm" data-act="view">상세</button><a class="btn sm" href="#/edit/${r.id}">수정</a><button type="button" class="btn sm danger-outline" data-act="del">삭제</button></td>
        </tr>`;
      }).join('')}</tbody></table></div>`
    : `<div class="card empty">${all.length ? '검색 조건에 맞는 점검결과가 없습니다.' : '아직 등록된 점검결과가 없습니다. <a href="#/new">점검결과 등록하기</a>'}</div>`}`;

  const buildHash = (extra = {}) => {
    const p = new URLSearchParams();
    new FormData($('#filter')).forEach((v, k) => { if (String(v).trim()) p.set(k, String(v).trim()); });
    p.set('sort', extra.sort || key); p.set('dir', extra.dir || dir);
    return `#/list?${p.toString()}`;
  };
  $('#filter').addEventListener('submit', (e) => { e.preventDefault(); go(buildHash()); });
  $('#sort-sel').addEventListener('change', (e) => { const [s, d] = e.target.value.split(':'); go(buildHash({ sort: s, dir: d })); });
  $$('th[data-sort]').forEach((t) => t.addEventListener('click', () => go(buildHash({ sort: t.dataset.sort, dir: t.dataset.dir }))));
  $('#btn-csv').onclick = () => exportDetailCsv(rows, `점검결과_검색결과_${stamp()}.csv`);

  const tbody = $('.rec-table tbody');
  if (tbody) {
    tbody.addEventListener('click', async (e) => {
      const tr = e.target.closest('tr[data-open]');
      if (!tr) return;
      const id = Number(tr.dataset.open);
      const pc = e.target.closest('[data-photos]');
      if (pc) {
        const photos = (await DB.getPhotos(id)).map((p) => ({ ...p, url: blobUrl(p.blob) }));
        openLightbox(photos, 0);
        return;
      }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'del') { if (await deleteRecord(id)) router(); return; }
      if (e.target.closest('a')) return;
      openDetail(id);
    });
    tbody.addEventListener('keydown', (e) => { const tr = e.target.closest('tr[data-open]'); if (tr && e.key === 'Enter' && e.target === tr) openDetail(Number(tr.dataset.open)); });
  }
  const openId = query.get('open');
  if (openId) {
    query.delete('open');
    const qs = query.toString();
    history.replaceState(null, '', `#/list${qs ? `?${qs}` : ''}`);
    currentHash = location.hash;
    openDetail(Number(openId));
  }
}

/* =====================================================================
 * 4. 개선조치 이행관리
 * ===================================================================== */
async function renderActions({ query }) {
  const all = await DB.getAllInspections();
  const targets = all.filter(isTarget);
  const filt = query.get('status') || '미완료';
  const sc = countBy(targets, progressStatus);
  const chips = [['미완료', targets.filter(isOpen).length], ['미조치', sc['미조치'] || 0], ['개선 진행 중', sc['개선 진행 중'] || 0],
    ['개선 지연', sc['개선 지연'] || 0], ['개선 완료', sc['개선 완료'] || 0], ['전체', targets.length]];
  let list = targets.filter((r) => filt === '전체' || (filt === '미완료' ? isOpen(r) : progressStatus(r) === filt));
  list = list.sort((a, b) => priority(b) - priority(a)
    || (a.action?.dueDate || '9999').localeCompare(b.action?.dueDate || '9999')
    || (b.action?.doneDate || '').localeCompare(a.action?.doneDate || '') || b.id - a.id);

  view.innerHTML = `
    <div class="page-head"><h2>개선조치 이행관리</h2></div>
    <p class="page-desc">점검결과가 <b class="t-need">개선 필요</b>·<b class="t-poor">개선 미흡</b>·<b class="t-done">개선 완료</b>인 항목의 조치 이행을 관리합니다. 개선 미흡 항목이 가장 먼저 표시되며, 예정일이 지난 미완료 항목은 자동으로 <b class="t-delay">개선 지연</b> 처리됩니다.</p>
    <div class="chips">${chips.map(([s, n]) => `<a class="chip ${STATUS_KEY[s] || ''} ${filt === s ? 'on' : ''}" href="#/actions?status=${encodeURIComponent(s)}">${s}<b>${n}</b></a>`).join('')}</div>
    ${list.length ? `<div class="action-list">${list.map((r) => {
      const st = progressStatus(r);
      const a = r.action || {};
      const pc = r.photoCounts || {};
      return `<article class="action-card ${RESULT_KEY[r.result]} ${st === '개선 지연' ? 'delay' : ''}">
        <div class="ac-top">${resultBadge(r.result)}${statusBadge(st)}${dueTag(r)}<span class="muted small ac-no">No.${r.id} · ${r.date}</span></div>
        <h4>${esc(r.location)} <span class="muted">· ${esc(r.target)}</span></h4>
        <div class="ac-item">${esc(r.item)}</div>
        ${r.hazard ? `<div class="ac-hazard">⚠ ${esc(truncate(r.hazard, 90))}</div>` : ''}
        <dl class="ac-kv">
          <div><dt>개선조치</dt><dd>${esc(truncate(a.content, 80)) || '<span class="muted">미입력</span>'}</dd></div>
          <div><dt>담당자</dt><dd>${esc(a.manager) || '<span class="warn-text">미지정</span>'}</dd></div>
          <div><dt>예정일</dt><dd>${esc(a.dueDate) || '<span class="warn-text">미지정</span>'}</dd></div>
          <div><dt>완료일</dt><dd>${esc(a.doneDate) || '-'}</dd></div>
          <div><dt>사진</dt><dd>현장 ${pc.inspect || 0} · 개선 전 ${pc.before || 0} · 개선 후 ${pc.after || 0}</dd></div>
        </dl>
        <div class="ac-btns"><button type="button" class="btn sm" data-view="${r.id}">상세</button><button type="button" class="btn sm primary" data-manage="${r.id}">🛠 조치 관리</button></div>
      </article>`;
    }).join('')}</div>` : `<div class="card empty">${targets.length ? `'${esc(filt)}' 상태의 항목이 없습니다.` : '개선 관리 대상 항목이 없습니다.'}</div>`}`;

  view.querySelector('.action-list')?.addEventListener('click', (e) => {
    const v = e.target.closest('[data-view]');
    if (v) return openDetail(Number(v.dataset.view));
    const mg = e.target.closest('[data-manage]');
    if (mg) openActionModal(Number(mg.dataset.manage));
  });
}

async function openActionModal(id) {
  const rec = await DB.getInspection(id);
  if (!rec) return;
  const all = await DB.getAllInspections();
  const state = { items: (await DB.getPhotos(id)).map((p) => ({ ...p, url: blobUrl(p.blob) })), removed: [] };
  const a = rec.action || {};
  let dirty = false;
  const m = openModal({
    title: `개선조치 관리 (No.${rec.id})`, size: 'lg', noBackdropClose: true,
    body: `
      <div class="action-summary ${RESULT_KEY[rec.result]}">
        <div>${resultBadge(rec.result)} ${statusBadge(progressStatus(rec))} ${dueTag(rec)}</div>
        <div class="as-title"><b>${esc(rec.location)}</b> · ${esc(rec.target)}</div>
        <div class="muted small">${rec.date} · ${esc(rec.dept)} ${esc(rec.inspector)} · ${esc(rec.item)}</div>
        ${rec.hazard ? `<div class="ac-hazard">⚠ 위험요인: ${esc(rec.hazard)}</div>` : ''}
      </div>
      <datalist id="dl-manager2">${uniq(all.map((r) => r.action?.manager)).map((v) => `<option value="${esc(v)}">`).join('')}</datalist>
      <form id="action-form" class="form-grid" novalidate autocomplete="off">
        <div class="field full"><label>개선조치 내용</label><textarea name="content" rows="3" placeholder="개선조치 계획 및 내용">${esc(a.content)}</textarea></div>
        <div class="field"><label>개선 담당자</label><input name="manager" list="dl-manager2" value="${esc(a.manager)}" placeholder="담당자 성명"></div>
        <div class="field"><label>개선 완료 예정일</label><input type="date" name="dueDate" value="${esc(a.dueDate)}"><small class="hint">예정일 경과 시 '개선 지연' 자동 표시</small></div>
        <div class="field"><label>개선 진행상태</label><select name="status">${EDITABLE_STATUSES.map((s) => `<option ${(a.status || '미조치') === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        <div class="field"><label>개선 완료일</label><input type="date" name="doneDate" value="${esc(a.doneDate)}"><small class="err-msg"></small></div>
      </form>
      <div class="pe-sec"><h4>개선 전 사진</h4><div id="pe-before"></div></div>
      <div class="pe-sec"><h4>개선 후 사진</h4><div id="pe-after"></div></div>
      <div id="cmp-area"></div>`,
    footer: `<button type="button" class="btn" data-act="cancel">닫기</button><button type="button" class="btn primary" data-act="save">조치 내용 저장</button>`,
  });
  const form = $('#action-form', m.el);
  const cmp = $('#cmp-area', m.el);
  const refreshCompare = (textOnly) => {
    if (textOnly === true) return;
    cmp.innerHTML = compareHtml(state.items) || '';
  };
  const onChange = (textOnly) => { dirty = true; refreshCompare(textOnly); };
  bindLightbox(cmp, state.items);
  PhotoEditor($('#pe-before', m.el), state, { kinds: ['before'], addKind: 'before', emptyText: '개선 전 사진이 없으면 점검 시 현장 사진이 비교 기준으로 사용됩니다.', onChange });
  PhotoEditor($('#pe-after', m.el), state, { kinds: ['after'], addKind: 'after', emptyText: '개선 완료 후 현장 사진을 등록하세요.', onChange });
  refreshCompare();
  form.addEventListener('input', () => { dirty = true; });
  form.status.addEventListener('change', () => { if (form.status.value === '개선 완료' && !form.doneDate.value) form.doneDate.value = todayStr(); });

  m.requestClose = async () => {
    if (dirty && !(await confirmDialog('저장하지 않은 변경 내용이 있습니다. 닫으시겠습니까?', { okText: '닫기', danger: true }))) return;
    m.close();
  };
  $('[data-act=cancel]', m.el).onclick = () => m.requestClose();
  $('[data-act=save]', m.el).onclick = async () => {
    const g = (n) => (form.elements[n].value || '').trim();
    const act = { content: g('content'), manager: g('manager'), dueDate: g('dueDate'), doneDate: g('doneDate'), status: g('status') };
    const errEl = $('.err-msg', form.doneDate.closest('.field'));
    errEl.textContent = '';
    form.doneDate.closest('.field').classList.remove('invalid');
    if (act.status === '개선 완료' && !act.doneDate) {
      form.doneDate.closest('.field').classList.add('invalid');
      errEl.textContent = '개선 완료 시 완료일을 입력하세요.';
      return;
    }
    let result = rec.result;
    if (act.status === '개선 완료' && result !== '개선 완료') {
      if (await confirmDialog(`개선조치가 완료되었습니다.\n점검결과도 '${result}' → '개선 완료'로 변경할까요?`, { title: '점검결과 변경', okText: '개선 완료로 변경', cancelText: '그대로 유지' })) result = '개선 완료';
    } else if (act.status !== '개선 완료' && result === '개선 완료') {
      if (!(await confirmDialog(`점검결과가 '개선 완료'로 되어 있습니다.\n진행상태를 '${act.status}'(으)로 바꾸면 점검결과가 '개선 필요'로 변경됩니다. 계속할까요?`, { title: '점검결과 변경' }))) return;
      result = '개선 필요';
    }
    if (!(await confirmDialog('개선조치 내용을 저장하시겠습니까?', { title: '저장 확인', okText: '저장' }))) return;
    try {
      await DB.saveInspection({
        ...rec, result, action: act,
        photoCount: state.items.length, photoCounts: countBy(state.items, (p) => p.kind), updatedAt: new Date().toISOString(),
      }, { put: state.items, del: state.removed });
      toast('개선조치 내용이 저장되었습니다.');
      m.close();
      router();
    } catch (err) {
      console.error(err);
      alertDialog(`저장 중 오류가 발생했습니다.\n${err.message}`, '저장 실패');
    }
  };
}

/* =====================================================================
 * 5. 통계 및 보고서
 * ===================================================================== */
function monthKeys(year) {
  if (year !== 'all') return Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`);
  const d = new Date();
  return Array.from({ length: 12 }, (_, i) => { const x = new Date(d.getFullYear(), d.getMonth() - 11 + i, 1); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}`; });
}
function computeStats(all, year) {
  const data = year === 'all' ? all : all.filter((r) => (r.date || '').startsWith(year));
  const targets = data.filter(isTarget);
  const rc = countBy(data, (r) => r.result);
  const sc = countBy(targets, progressStatus);
  const months = monthKeys(year).map((mk) => {
    const rows = all.filter((r) => (r.date || '').startsWith(mk));
    const c = countBy(rows, (r) => r.result);
    return { key: mk, label: year === 'all' ? `${mk.slice(2, 4)}.${mk.slice(5)}` : `${Number(mk.slice(5))}월`, total: rows.length, c };
  });
  const depts = uniq(data.map((r) => r.dept)).map((d) => {
    const rows = data.filter((r) => r.dept === d);
    const t = rows.filter(isTarget);
    const c = countBy(rows, (r) => r.result);
    const s = countBy(t, progressStatus);
    return { dept: d, total: rows.length, c, targets: t.length, done: s['개선 완료'] || 0, delayed: s['개선 지연'] || 0, rate: pctOf(s['개선 완료'] || 0, t.length) };
  }).sort((a, b) => b.total - a.total);
  const delayedList = targets.filter((r) => progressStatus(r) === '개선 지연').sort((a, b) => (a.action.dueDate || '').localeCompare(b.action.dueDate || ''));
  return {
    data, targets, rc, sc, months, depts, delayedList,
    doneRate: pctOf(sc['개선 완료'] || 0, targets.length),
    periodLabel: year === 'all' ? '전체 기간 (월별: 최근 12개월)' : `${year}년`,
  };
}
function statsTables(S) {
  const resRow = RESULTS.map((r) => `<tr><td>${resultBadge(r)}</td><td class="num">${S.rc[r] || 0}</td><td class="num">${pctOf(S.rc[r] || 0, S.data.length)}%</td></tr>`).join('');
  return {
    monthly: `<table class="data-table compact"><thead><tr><th>월</th><th>점검</th>${RESULTS.map((r) => `<th>${r}</th>`).join('')}</tr></thead>
      <tbody>${S.months.map((m) => `<tr><td>${m.key}</td><td class="num"><b>${m.total}</b></td>${RESULTS.map((r) => `<td class="num">${m.c[r] || 0}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
    result: `<table class="data-table compact"><thead><tr><th>점검결과</th><th>건수</th><th>비율</th></tr></thead><tbody>${resRow}
      <tr class="sum"><td>합계</td><td class="num">${S.data.length}</td><td class="num">100%</td></tr></tbody></table>`,
    dept: S.depts.length ? `<table class="data-table compact"><thead><tr><th>부서</th><th>점검</th>${RESULTS.map((r) => `<th>${r}</th>`).join('')}<th>개선대상</th><th>조치완료</th><th>완료율</th><th>지연</th></tr></thead>
      <tbody>${S.depts.map((d) => `<tr><td>${esc(d.dept)}</td><td class="num"><b>${d.total}</b></td>${RESULTS.map((r) => `<td class="num">${d.c[r] || 0}</td>`).join('')}
        <td class="num">${d.targets}</td><td class="num">${d.done}</td><td class="num">${d.rate}%</td><td class="num ${d.delayed ? 't-delay' : ''}">${d.delayed}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">자료가 없습니다.</p>',
    status: `<table class="data-table compact"><thead><tr><th>진행상태</th><th>건수</th><th>비율</th></tr></thead><tbody>
      ${STATUSES.map((s) => `<tr><td>${statusBadge(s)}</td><td class="num">${S.sc[s] || 0}</td><td class="num">${pctOf(S.sc[s] || 0, S.targets.length)}%</td></tr>`).join('')}
      <tr class="sum"><td>개선 대상 합계</td><td class="num">${S.targets.length}</td><td class="num">${S.targets.length ? '100%' : '-'}</td></tr></tbody></table>`,
    delayed: S.delayedList.length ? `<table class="data-table compact"><thead><tr><th>번호</th><th>점검일자</th><th>점검장소</th><th>점검항목</th><th>점검결과</th><th>담당자</th><th>예정일</th><th>경과</th></tr></thead>
      <tbody>${S.delayedList.map((r) => `<tr data-open="${r.id}" class="clickable"><td>${r.id}</td><td>${r.date}</td><td>${esc(r.location)}</td><td>${esc(truncate(r.item, 30))}</td><td>${resultBadge(r.result)}</td>
        <td>${esc(r.action.manager) || '미지정'}</td><td>${r.action.dueDate}</td><td class="t-delay">${daysBetween(r.action.dueDate, todayStr())}일</td></tr>`).join('')}</tbody></table>` : '<p class="empty">개선 지연 항목이 없습니다.</p>',
  };
}
function statsCharts(S) {
  return {
    monthly: Charts.stackedBars(S.months.map((m) => ({ label: m.label, segments: RESULTS.map((r) => ({ label: r, value: m.c[r] || 0, color: COLOR[RESULT_KEY[r]] })) })),
      { height: 200, legend: RESULTS.map((r) => ({ label: r, color: COLOR[RESULT_KEY[r]] })) }),
    result: Charts.donut(RESULTS.map((r) => ({ label: r, value: S.rc[r] || 0, color: COLOR[RESULT_KEY[r]] })), { centerLabel: '점검 건수' }),
    dept: Charts.hbars(S.depts.map((d) => ({ label: d.dept, value: d.total, color: COLOR.primary }))),
    status: Charts.bars(STATUSES.map((s) => ({ label: s, value: S.sc[s] || 0, color: COLOR[STATUS_KEY[s]] })), { height: 160 }),
  };
}
function kpiHtml(S) {
  const k = (label, v, cls = '', unit = '건') => `<div class="kpi ${cls}"><span>${label}</span><b>${v}<small>${unit}</small></b></div>`;
  return `<div class="kpi-grid">
    ${k('전체 점검', S.data.length)}${k('개선 대상', S.targets.length)}
    ${k('개선 필요', S.rc['개선 필요'] || 0, 'need')}${k('개선 미흡', S.rc['개선 미흡'] || 0, 'poor')}
    ${k('개선 완료율', S.doneRate, 'done', '%')}${k('개선 지연', S.sc['개선 지연'] || 0, 'delay')}</div>`;
}

async function renderStats({ query }) {
  const all = await DB.getAllInspections();
  const years = uniq(all.map((r) => (r.date || '').slice(0, 4))).reverse();
  const year = query.get('year') || 'all';
  const S = computeStats(all, year);
  const T = statsTables(S);
  const C = statsCharts(S);
  view.innerHTML = `
    <div class="page-head"><h2>통계 및 보고서</h2>
      <div class="head-actions">
        <label class="sort-label">기간 <select id="year-sel"><option value="all">전체</option>${years.map((y) => `<option value="${y}" ${y === year ? 'selected' : ''}>${y}년</option>`).join('')}</select></label>
      </div></div>
    <div class="report-actions card">
      <span class="muted">기준: <b>${S.periodLabel}</b> · 작성일 ${todayStr()}</span>
      <div class="btn-row">
        <button type="button" class="btn" id="csv-stats">⬇ 통계 CSV(엑셀)</button>
        <button type="button" class="btn" id="csv-detail">⬇ 점검결과 상세 CSV(엑셀)</button>
        <button type="button" class="btn primary" id="print-report">🖨 보고서 인쇄</button>
      </div>
    </div>
    ${kpiHtml(S)}
    <section class="card"><h3>월별 점검 건수 <small class="muted">(점검결과별 누적)</small></h3>${C.monthly}<details class="tbl-toggle"><summary>표 보기</summary>${T.monthly}</details></section>
    <div class="grid-2">
      <section class="card"><h3>점검결과별 발생 건수</h3>${C.result}${T.result}</section>
      <section class="card"><h3>개선조치 이행현황 <small class="muted">(완료율 ${S.doneRate}%)</small></h3>${C.status}${T.status}</section>
    </div>
    <section class="card"><h3>부서별 점검실적</h3>${C.dept}<div class="table-wrap">${T.dept}</div></section>
    <section class="card"><h3>개선 지연 항목 <small class="muted">(${S.delayedList.length}건)</small></h3><div class="table-wrap">${T.delayed}</div></section>`;
  $('#year-sel').onchange = (e) => go(`#/stats?year=${e.target.value}`);
  $('#csv-stats').onclick = () => exportStatsCsv(S);
  $('#csv-detail').onclick = () => exportDetailCsv(sortRecords(S.data, 'date', 'asc'), `점검결과_상세_${year === 'all' ? '전체' : year}_${stamp()}.csv`);
  $('#print-report').onclick = () => printReport(S, T, C);
  bindOpenRows(view);
}

function printReport(S, T, C) {
  const rows = sortRecords(S.data, 'date', 'asc');
  printHtml(`<div class="print-doc">
    <div class="print-head"><h1>현장점검 실적 및 개선조치 현황 보고</h1><div>정비안전팀 · 기준: ${esc(S.periodLabel)} · 작성일 ${todayStr()}</div></div>
    <h2>1. 요약</h2>${kpiHtml(S)}
    <h2>2. 월별 점검 건수</h2>${C.monthly}${T.monthly}
    <div class="print-2col"><div><h2>3. 점검결과별 발생 건수</h2>${T.result}</div><div><h2>4. 개선조치 이행현황</h2>${T.status}</div></div>
    <h2>5. 부서별 점검실적</h2>${T.dept}
    <h2>6. 개선 지연 항목</h2>${T.delayed}
    <h2 class="page-break">7. 점검결과 상세 (${rows.length}건)</h2>
    <table class="data-table compact detail-print"><thead><tr><th>번호</th><th>점검일자</th><th>부서/점검자</th><th>장소/대상</th><th>점검내용·위험요인</th><th>결과</th><th>개선조치</th><th>담당자</th><th>예정일</th><th>완료일</th><th>진행상태</th></tr></thead>
    <tbody>${rows.map((r) => `<tr><td>${r.id}</td><td>${r.date}</td><td>${esc(r.dept)}<br>${esc(r.inspector)}</td><td>${esc(r.location)}<br>${esc(r.target)}</td>
      <td><b>${esc(r.item)}</b>${r.detail ? `<br>${nl2br(r.detail)}` : ''}${r.hazard ? `<br>⚠ ${nl2br(r.hazard)}` : ''}</td><td>${resultBadge(r.result)}</td>
      <td>${nl2br(r.action?.content || '')}</td><td>${esc(r.action?.manager || '')}</td><td>${esc(r.action?.dueDate || '')}</td><td>${esc(r.action?.doneDate || '')}</td><td>${statusBadge(progressStatus(r))}</td></tr>`).join('')}</tbody></table>
  </div>`);
}

/* ---------- CSV ---------- */
function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+@]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function downloadCsv(rows, filename) {
  const text = '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  downloadBlob(new Blob([text], { type: 'text/csv;charset=utf-8' }), filename);
  toast(`${filename} 파일을 내려받았습니다.`);
}
const DETAIL_HEADER = ['번호', '점검일자', '점검부서', '점검자', '점검장소', '대상 설비 및 작업명', '점검 항목', '세부 점검내용', '발견된 위험요인', '현장 상황 및 특이사항',
  '점검결과', '개선조치 내용', '개선 담당자', '개선 완료 예정일', '개선 완료일', '개선 진행상태', '사진 수', '등록일시', '수정일시'];
function exportDetailCsv(rows, filename) {
  if (!rows.length) { toast('내보낼 자료가 없습니다.', 'err'); return; }
  downloadCsv([DETAIL_HEADER, ...rows.map((r) => [r.id, r.date, r.dept, r.inspector, r.location, r.target, r.item, r.detail, r.hazard, r.note,
    r.result, r.action?.content, r.action?.manager, r.action?.dueDate, r.action?.doneDate, progressStatus(r), r.photoCount || 0,
    fmtDateTime(r.createdAt), fmtDateTime(r.updatedAt)])], filename);
}
function exportStatsCsv(S) {
  const R = [['정비안전팀 현장점검 통계'], ['기준', S.periodLabel], ['작성일', todayStr()], [],
    ['[요약]'], ['항목', '값'], ['전체 점검 건수', S.data.length], ['개선 대상 건수', S.targets.length], ['개선 필요', S.rc['개선 필요'] || 0],
    ['개선 미흡', S.rc['개선 미흡'] || 0], ['개선 완료율(%)', S.doneRate], ['개선 지연 건수', S.sc['개선 지연'] || 0], [],
    ['[월별 점검 건수]'], ['월', '점검 건수', ...RESULTS], ...S.months.map((m) => [m.key, m.total, ...RESULTS.map((r) => m.c[r] || 0)]), [],
    ['[점검결과별 발생 건수]'], ['점검결과', '건수', '비율(%)'], ...RESULTS.map((r) => [r, S.rc[r] || 0, pctOf(S.rc[r] || 0, S.data.length)]), [],
    ['[부서별 점검실적]'], ['부서', '점검 건수', ...RESULTS, '개선 대상', '조치 완료', '완료율(%)', '지연'],
    ...S.depts.map((d) => [d.dept, d.total, ...RESULTS.map((r) => d.c[r] || 0), d.targets, d.done, d.rate, d.delayed]), [],
    ['[개선조치 진행상태]'], ['진행상태', '건수'], ...STATUSES.map((s) => [s, S.sc[s] || 0]), [],
    ['[개선 지연 항목]'], ['번호', '점검일자', '점검장소', '점검 항목', '점검결과', '개선 담당자', '개선 완료 예정일', '경과일수'],
    ...S.delayedList.map((r) => [r.id, r.date, r.location, r.item, r.result, r.action.manager, r.action.dueDate, daysBetween(r.action.dueDate, todayStr())])];
  downloadCsv(R, `점검통계_${stamp()}.csv`);
}

/* =====================================================================
 * 6. 데이터 백업 및 복원
 * ===================================================================== */
const blobToDataURL = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
function dataURLToBlob(url) {
  const [head, b64] = url.split(',');
  const mime = (head.match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

async function renderBackup() {
  const all = await DB.getAllInspections();
  const photoCount = await DB.countPhotos();
  let usage = '-', persisted = null;
  try { const e = await navigator.storage.estimate(); usage = `${fmtBytes(e.usage)} 사용 / 약 ${fmtBytes(e.quota)} 사용 가능`; } catch { /* 미지원 */ }
  try { persisted = await navigator.storage.persisted(); } catch { /* 미지원 */ }
  const lastBackup = store('last.backup');

  view.innerHTML = `
    <div class="page-head"><h2>데이터 백업 및 복원</h2></div>
    <div class="notice">ℹ 모든 데이터는 <b>현재 사용 중인 기기의 이 브라우저 내부</b>에 저장됩니다. 다른 기기·브라우저와 자동으로 공유되지 않으며, 브라우저의 '인터넷 사용 기록(사이트 데이터) 삭제' 시 함께 지워질 수 있으므로 <b>정기적으로 백업 파일을 내려받아 보관</b>하세요. 여러 사용자의 동시 공유는 별도 서버 구축 시 적용됩니다.</div>
    <div class="grid-2">
      <section class="card"><h3>저장 현황</h3>
        <dl class="kv">
          ${kvT('점검결과', `${all.length}건`)}${kvT('점검사진', `${photoCount}장`)}
          ${kvT('저장공간', usage, false, 'full')}
          ${kvH('영구 저장', persisted == null ? '<span class="muted">확인 불가</span>' : persisted ? '<span class="badge good">설정됨</span>' : '<span class="badge s-none">미설정</span> <button type="button" class="btn sm" id="btn-persist">영구 저장 요청</button>', 'full')}
          ${kvT('마지막 백업', lastBackup ? fmtDateTime(lastBackup) : '백업 기록 없음', false, 'full')}
        </dl>
      </section>
      <section class="card"><h3>데이터 백업</h3>
        <p>점검결과와 사진 전체를 하나의 백업 파일(.json)로 내려받습니다. 다른 기기에서 복원할 때도 사용합니다.</p>
        <div class="btn-col">
          <button type="button" class="btn primary lg" id="btn-backup">💾 전체 백업 파일 내려받기</button>
          <button type="button" class="btn" id="btn-csv-all">⬇ 전체 점검결과 CSV(엑셀) 내려받기</button>
        </div>
      </section>
    </div>
    <section class="card"><h3>데이터 복원</h3>
      <p>이 시스템에서 만든 백업 파일(.json)을 선택하세요.</p>
      <div class="restore-row">
        <input type="file" id="restore-file" accept=".json,application/json">
        <div class="radio-row">
          <label><input type="radio" name="rmode" value="replace" checked> 현재 데이터를 지우고 <b>백업으로 교체</b></label>
          <label><input type="radio" name="rmode" value="merge"> 현재 데이터에 <b>추가</b> (새 번호 부여)</label>
        </div>
        <button type="button" class="btn primary" id="btn-restore">복원 실행</button>
      </div>
    </section>
    <section class="card"><h3>기타 관리</h3>
      <div class="btn-row">
        <button type="button" class="btn" id="btn-sample">🧪 테스트용 샘플 데이터 추가</button>
        <button type="button" class="btn danger-outline" id="btn-clear">🗑 전체 데이터 삭제</button>
      </div>
      <p class="muted small">샘플 데이터는 기능 확인용입니다. 실제 사용 전에는 전체 삭제 후 사용하세요.</p>
    </section>`;

  $('#btn-persist')?.addEventListener('click', async () => {
    const ok = await navigator.storage.persist().catch(() => false);
    toast(ok ? '영구 저장이 설정되었습니다.' : '브라우저가 영구 저장 요청을 허용하지 않았습니다.', ok ? 'ok' : 'err');
    router();
  });
  $('#btn-csv-all').onclick = async () => exportDetailCsv(sortRecords(await DB.getAllInspections(), 'date', 'asc'), `점검결과_전체_${stamp()}.csv`);
  $('#btn-backup').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '백업 파일 만드는 중…';
    try {
      const inspections = await DB.getAllInspections();
      const photos = await DB.getAllPhotos();
      const outPhotos = [];
      for (const p of photos) { const { blob, ...rest } = p; outPhotos.push({ ...rest, data: await blobToDataURL(blob) }); }
      const json = JSON.stringify({ app: 'maint-safety-inspection', version: 1, exportedAt: new Date().toISOString(), inspections, photos: outPhotos });
      downloadBlob(new Blob([json], { type: 'application/json' }), `현장점검_백업_${stamp()}.json`);
      store('last.backup', new Date().toISOString());
      toast(`백업 완료: 점검결과 ${inspections.length}건, 사진 ${photos.length}장`);
      router();
    } catch (err) {
      console.error(err);
      alertDialog(`백업 중 오류가 발생했습니다.\n${err.message}`, '백업 실패');
      btn.disabled = false;
    }
  };
  $('#btn-restore').onclick = async () => {
    const file = $('#restore-file').files[0];
    if (!file) { toast('복원할 백업 파일을 선택하세요.', 'err'); return; }
    const mode = $('input[name=rmode]:checked').value;
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
      if (parsed.app !== 'maint-safety-inspection' || !Array.isArray(parsed.inspections) || !Array.isArray(parsed.photos)) throw new Error('형식 불일치');
    } catch {
      alertDialog('올바른 백업 파일이 아닙니다.\n이 시스템에서 내려받은 .json 백업 파일을 선택하세요.', '복원 실패');
      return;
    }
    const cur = (await DB.getAllInspections()).length;
    const msg = mode === 'replace'
      ? `현재 데이터 ${cur}건이 모두 삭제되고\n백업 데이터 ${parsed.inspections.length}건(사진 ${parsed.photos.length}장)으로 교체됩니다.\n계속하시겠습니까?`
      : `백업 데이터 ${parsed.inspections.length}건(사진 ${parsed.photos.length}장)을 현재 데이터에 추가합니다.\n계속하시겠습니까?`;
    if (!(await confirmDialog(msg, { title: '복원 확인', okText: '복원', danger: mode === 'replace' }))) return;
    try {
      const photos = parsed.photos.map(({ data, ...rest }) => ({ ...rest, blob: dataURLToBlob(data) }));
      await DB.importData({ inspections: parsed.inspections, photos }, mode);
      toast('복원이 완료되었습니다.');
      router();
    } catch (err) {
      console.error(err);
      alertDialog(`복원 중 오류가 발생했습니다.\n${err.message}`, '복원 실패');
    }
  };
  $('#btn-sample').onclick = async () => {
    if (!(await confirmDialog('기능 확인용 샘플 점검결과 16건을 추가하시겠습니까?', { title: '샘플 데이터', okText: '추가' }))) return;
    await addSampleData();
    toast('샘플 데이터가 추가되었습니다.');
    go('#/dashboard');
  };
  $('#btn-clear').onclick = async () => {
    if (!(await confirmDialog(`저장된 점검결과 ${all.length}건과 사진 ${photoCount}장이 모두 삭제되며 되돌릴 수 없습니다.\n삭제 전에 백업 파일을 내려받았는지 확인하세요.\n\n정말 전체 데이터를 삭제하시겠습니까?`, { title: '전체 데이터 삭제', okText: '전체 삭제', danger: true }))) return;
    await DB.clearAll();
    toast('전체 데이터가 삭제되었습니다.');
    router();
  };
}

/* ---------- 테스트용 샘플 데이터 ---------- */
function samplePhoto(label, color) {
  const c = document.createElement('canvas');
  c.width = 800; c.height = 600;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 800, 600);
  g.fillStyle = 'rgba(255,255,255,.15)';
  for (let i = 0; i < 8; i++) g.fillRect(i * 110, 0, 50, 600);
  g.fillStyle = '#fff'; g.font = 'bold 64px sans-serif'; g.textAlign = 'center';
  g.fillText(label, 400, 290);
  g.font = '28px sans-serif'; g.fillText('샘플 사진', 400, 350);
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.8));
}
async function addSampleData() {
  const depts = ['정비안전팀', '기계정비1팀', '전기정비팀', '설비보전팀'];
  const people = ['김현수', '이정민', '박성호', '최유진'];
  const managers = ['정대호', '한지훈', '오세영', '윤미래'];
  const places = ['제1공장 압연라인', '제2공장 프레스동', '변전실', '보일러실', '자재창고', '도장라인'];
  const items = [
    ['천장크레인 와이어로프 교체작업', '와이어로프 소선 단선 상태', '소선 단선 10% 초과로 낙하 위험'],
    ['컨베이어 벨트 정비', '회전체 방호덮개 설치상태', '방호덮개 미설치로 협착 위험'],
    ['수변전설비 점검', '활선 근접작업 절연조치', '절연용 보호구 미착용'],
    ['보일러 안전밸브 점검', '안전밸브 작동시험 기록', '작동시험 기록 누락'],
    ['고소작업대 사용작업', '안전대 부착설비', '안전대 걸이시설 부족'],
    ['유압프레스 금형교체', '안전블록 사용 여부', '안전블록 미사용'],
    ['국소배기장치 점검', '후드 제어풍속', '제어풍속 기준 미달'],
    ['지게차 운반작업', '작업지휘자 배치', '보행자 통로 미구분'],
  ];
  const results = ['양호', '개선 필요', '개선 미흡', '개선 완료', '개선 필요', '양호', '개선 미흡', '개선 필요'];
  const now = new Date();
  for (let i = 0; i < 16; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i * 11 - 2);
    const date = fmtDate(d);
    const [target, item, hazard] = items[i % items.length];
    const result = results[i % results.length];
    const due = new Date(d.getTime() + (i % 3 === 0 ? 7 : 40) * 86400000);
    const action = result === '양호' ? { status: '' } : {
      content: `${item} 개선 및 재발방지 교육 실시`, manager: managers[i % managers.length], dueDate: fmtDate(due),
      status: result === '개선 완료' ? '개선 완료' : i % 2 ? '개선 진행 중' : '미조치',
      doneDate: result === '개선 완료' ? fmtDate(new Date(d.getTime() + 5 * 86400000)) : '',
    };
    const photos = [];
    if (i < 4) {
      photos.push({ blob: await samplePhoto(`현장 ${i + 1}`, '#7c2d12'), desc: `${item} 현장 상태`, location: places[i % places.length], kind: 'inspect' });
      if (result === '개선 완료') photos.push({ blob: await samplePhoto('개선 후', '#1e40af'), desc: '개선조치 완료 후', location: places[i % places.length], kind: 'after' });
    }
    const ts = new Date(d.getTime() + 9 * 3600000).toISOString();
    await DB.saveInspection({
      date, dept: depts[i % depts.length], inspector: people[i % people.length], location: places[i % places.length], target, item,
      detail: `${item} 확인`, hazard: result === '양호' ? '' : hazard, note: i % 4 === 0 ? '작업 중 점검' : '', result, action,
      photoCount: photos.length, photoCounts: countBy(photos, (p) => p.kind), createdAt: ts, updatedAt: ts,
    }, { put: photos });
  }
}

/* =====================================================================
 * 시작
 * ===================================================================== */
(async function init() {
  const d = new Date();
  $('#today').textContent = `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} (${'일월화수목금토'[d.getDay()]})`;
  try {
    await DB.open();
  } catch (err) {
    view.innerHTML = `<div class="card error-box"><h3>데이터 저장소를 열 수 없습니다.</h3><p>${esc(err.message)}</p><p>시크릿(사생활 보호) 모드가 아닌 일반 창에서 실행하세요.</p></div>`;
    return;
  }
  try { navigator.storage?.persist?.(); } catch { /* 미지원 */ }
  if (!location.hash) history.replaceState(null, '', '#/dashboard');
  currentHash = location.hash;
  router();
})();
