'use strict';
/* 좌측 상단: 오늘 발생한 산업재해 사고 */
const Accidents = (() => {
  const TYPES = ['추락', '끼임', '부딪힘', '맞음(낙하·비래)', '넘어짐', '감전', '화재·폭발', '화학물질 누출', '질식', '절단·베임', '기타'];
  const SEVERITY = ['사망', '중상', '경상', '아차사고'];
  const SEV_KEY = { '사망': 'death', '중상': 'major', '경상': 'minor', '아차사고': 'near' };
  const REF_URL = 'https://www.kosha.or.kr';
  let list = [];

  const today = () => S.today();
  const todays = () => list.filter(a => a.date === today())
    .sort((a, b) => (b.time || '').localeCompare(a.time || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));

  const sevBadge = s => `<span class="sev sev-${SEV_KEY[s] || 'near'}">${esc(s)}</span>`;

  function render() {
    const items = todays();
    const panel = $('#acc-panel');
    const deaths = items.filter(a => a.severity === '사망').length;
    if (panel) {
      panel.classList.toggle('has-items', items.length > 0);
      panel.innerHTML = `
        <div class="acc-head">
          <span class="acc-title">${icon('alert', 16)} 오늘의 산업재해</span>
          <span class="acc-count${items.length ? ' on' : ''}">${items.length}건</span>
        </div>
        <div class="acc-date">${esc(today())} 발생${deaths ? ` · <b>사망 ${deaths}건</b>` : ''}</div>
        ${items.length ? `<ul class="acc-list">${items.slice(0, 4).map(a => `
          <li><button type="button" data-acc="${esc(a.id)}">
            <span class="acc-meta">${sevBadge(a.severity)}<span class="acc-type">${esc(a.type)}</span>${a.time ? `<span class="acc-time">${esc(a.time)}</span>` : ''}</span>
            <span class="acc-place">${esc(a.place)}</span>
            <span class="acc-desc">${esc(a.desc)}</span>
          </button></li>`).join('')}</ul>
          ${items.length > 4 ? `<button type="button" class="acc-more" data-acc-all>+ ${items.length - 4}건 더 보기</button>` : ''}`
        : '<p class="acc-empty"><span class="acc-zero">무재해</span>오늘 등록된 사고가 없습니다.</p>'}
        <div class="acc-foot">
          <button type="button" class="btn sm" data-acc-add>+ 사고 등록</button>
          <a class="btn sm ghost" href="${REF_URL}" target="_blank" rel="noopener" title="안전보건공단 홈페이지 (새 창)">재해사례 ↗</a>
        </div>`;
    }
    const btn = $('#acc-btn');
    if (btn) {
      btn.innerHTML = `${icon('alert', 20)}${items.length ? `<span class="acc-dot">${items.length}</span>` : ''}`;
      btn.classList.toggle('on', items.length > 0);
    }
  }

  async function load() {
    try { list = await DB.accidents(); } catch (e) { list = []; }
    render();
  }

  function formHTML(a = {}) {
    return `<div class="acc-form">
      <div class="grid">
        <label class="field"><span>발생일자 <b class="req">*</b></span><input type="date" name="date" value="${esc(a.date || today())}"></label>
        <label class="field"><span>발생시각</span><input type="time" name="time" value="${esc(a.time || '')}"></label>
        <label class="field"><span>재해유형 <b class="req">*</b></span><select name="type">${TYPES.map(t => `<option${t === a.type ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="field"><span>피해 정도 <b class="req">*</b></span><select name="severity">${SEVERITY.map(t => `<option${t === (a.severity || '경상') ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="field span2"><span>발생장소·사업장 <b class="req">*</b></span><input name="place" value="${esc(a.place || '')}" placeholder="예: OO건설 현장, 사내 2공장 프레스동"></label>
        <label class="field span2"><span>사고 내용 <b class="req">*</b></span><textarea name="desc" rows="3" placeholder="사고 개요와 원인을 간단히 입력하세요.">${esc(a.desc || '')}</textarea></label>
        <label class="field span2"><span>출처·참고</span><input name="source" value="${esc(a.source || '')}" placeholder="예: 사내 보고, 안전보건공단, 언론 보도 등"></label>
      </div></div>`;
  }

  async function edit(a) {
    const isNew = !a;
    const res = await App.dialog({
      title: isNew ? '산업재해 사고 등록' : '사고 정보 수정', wide: true, html: formHTML(a || {}),
      buttons: [{ label: '취소', value: null, cls: 'ghost' }, { label: isNew ? '등록' : '저장', value: 'save', cls: 'primary' }],
      onAction: async (v, root) => {
        const g = n => $(`[name=${n}]`, root).value.trim();
        const data = { date: g('date'), time: g('time'), type: g('type'), severity: g('severity'), place: g('place'), desc: g('desc'), source: g('source') };
        const miss = ['date', 'place', 'desc'].filter(k => !data[k]);
        $$('.field.invalid', root).forEach(f => f.classList.remove('invalid'));
        if (miss.length) {
          miss.forEach(k => $(`[name=${k}]`, root).closest('.field').classList.add('invalid'));
          App.toast('필수 항목을 입력하세요.', 'err');
          return false;
        }
        const now = new Date().toISOString();
        const rec = isNew ? { id: Util.uid(), createdAt: now, ...data } : { ...a, ...data };
        rec.updatedAt = now;
        await DB.putAccident(rec);
        return true;
      },
    });
    if (res === 'save') {
      App.toast(isNew ? '사고를 등록했습니다.' : '사고 정보를 저장했습니다.');
      await load();
    }
  }

  async function show(id) {
    const a = list.find(x => x.id === id);
    if (!a) return;
    const v = await App.dialog({
      title: `${a.type} 사고`,
      html: `<div class="acc-detail">
        <div class="badges">${sevBadge(a.severity)}<span class="badge s-na">${esc(a.date)} ${esc(a.time || '')}</span></div>
        <p><b>발생장소</b><br>${esc(a.place)}</p>
        <p><b>사고 내용</b><br>${Util.nl2br(a.desc)}</p>
        ${a.source ? `<p><b>출처</b><br>${esc(a.source)}</p>` : ''}
      </div>`,
      buttons: [{ label: '삭제', value: 'del', cls: 'danger-line' }, { label: '수정', value: 'edit' }, { label: '닫기', value: null, cls: 'primary' }],
    });
    if (v === 'edit') edit(a);
    if (v === 'del' && await App.confirm('이 사고 정보를 삭제할까요?', { title: '사고 삭제', ok: '삭제', danger: true })) {
      await DB.deleteAccident(a.id);
      App.toast('삭제했습니다.');
      load();
    }
  }

  async function showAll() {
    const items = todays();
    const v = await App.dialog({
      title: `오늘의 산업재해 (${today()})`, wide: true,
      html: items.length ? `<ul class="acc-list big">${items.map(a => `
          <li><button type="button" data-acc="${esc(a.id)}">
            <span class="acc-meta">${sevBadge(a.severity)}<span class="acc-type">${esc(a.type)}</span>${a.time ? `<span class="acc-time">${esc(a.time)}</span>` : ''}</span>
            <span class="acc-place">${esc(a.place)}</span><span class="acc-desc">${esc(a.desc)}</span>
          </button></li>`).join('')}</ul>`
        : '<p class="acc-empty"><span class="acc-zero">무재해</span>오늘 등록된 사고가 없습니다.</p>',
      buttons: [{ label: '+ 사고 등록', value: 'add' }, { label: '닫기', value: null, cls: 'primary' }],
    });
    if (v === 'add') edit();
  }

  function init() {
    document.addEventListener('click', e => {
      const item = e.target.closest('[data-acc]');
      if (item) { e.preventDefault(); App.closeOverlays(); show(item.dataset.acc); return; }
      if (e.target.closest('[data-acc-add]')) { edit(); return; }
      if (e.target.closest('[data-acc-all]') || e.target.closest('#acc-btn')) showAll();
    });
    // 자정이 지나면 날짜 갱신
    setInterval(() => { if ($('#acc-panel .acc-date') && !$('#acc-panel .acc-date').textContent.startsWith(today())) render(); }, 60000);
    load();
  }

  return { init, load, TYPES, SEVERITY };
})();
