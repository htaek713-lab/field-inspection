'use strict';
/* 3. 점검결과 목록 및 조회 */
(() => {
  const FILTER_KEYS = ['from', 'to', 'dept', 'location', 'inspector', 'result', 'assignee', 'status', 'q'];
  const COLS = [
    { key: 'no', label: '번호', cls: 'c-no' },
    { key: 'date', label: '점검일자', cls: 'c-date', sort: true },
    { key: 'location', label: '점검장소', sort: true },
    { key: 'items', label: '점검내용', cls: 'c-txt', sort: true },
    { key: 'result', label: '점검결과', sort: true },
    { key: 'actionPlan', label: '개선방안', cls: 'c-txt', sort: true },
    { key: 'assignee', label: '개선 담당자', sort: true },
    { key: 'status', label: '개선 진행상태', sort: true },
  ];
  const SORTS = [
    ['date:desc', '점검일자 최신순'], ['date:asc', '점검일자 오래된순'], ['result:asc', '점검결과 심각도순'],
    ['status:asc', '진행상태(지연 우선)'], ['location:asc', '점검장소 가나다순'], ['assignee:asc', '담당자 가나다순'],
    ['created:desc', '등록 최신순'],
  ];

  const val = (r, key) => {
    if (key === 'status') return S.STATUS_ORDER[S.status(r)];
    if (key === 'result') return S.RESULT_ORDER[r.result];
    if (key === 'created') return r.createdAt || '';
    return r[key] || '';
  };
  const cmp = (a, b, key) => {
    const x = val(a, key), y = val(b, key);
    if (typeof x === 'number') return x - y;
    if (!x && y) return 1;
    if (x && !y) return -1;
    return String(x).localeCompare(String(y), 'ko');
  };

  App.views.list = async (el, params) => {
    const all = await DB.all();
    const f = {};
    FILTER_KEYS.forEach(k => { f[k] = params[k] || ''; });
    let [sortKey, sortDir] = (params.sort || 'date:desc').split(':');

    const opts = (arr, cur) => arr.map(v => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
    const dl = (id, key) => `<datalist id="${id}">${Util.uniq(all.map(r => r[key])).map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
    const activeCount = () => FILTER_KEYS.filter(k => f[k]).length;

    el.innerHTML = `
      <div class="page-head">
        <div><h2>점검결과 목록 및 조회</h2><p class="sub">조건을 입력하면 바로 검색됩니다. 행을 누르면 상세내용을 볼 수 있습니다.</p></div>
        <div class="actions"><a class="btn" href="#/import">${icon('upload', 18)} 엑셀 일괄 등록</a><a class="btn primary" href="#/new">${icon('plus')} 점검결과 등록</a></div>
      </div>

      <section class="card filter-card${activeCount() ? ' open' : ''}" id="filter-card">
        <button type="button" class="btn filter-toggle" id="filter-toggle">${icon('search')} 검색 조건 <span id="f-badge"></span><span>▾</span></button>
        <div class="filters" id="filters">
          <label class="field span2"><span>점검기간</span>
            <div class="period-inputs"><input type="date" name="from" value="${esc(f.from)}" aria-label="시작일"><span>~</span><input type="date" name="to" value="${esc(f.to)}" aria-label="종료일"></div></label>
          <label class="field"><span>점검부서</span><select name="dept"><option value="">전체</option>${opts(Util.uniq(all.map(r => r.dept)), f.dept)}</select></label>
          <label class="field"><span>점검장소</span><input name="location" list="dl-l-location" value="${esc(f.location)}" placeholder="장소 일부 입력"></label>
          <label class="field"><span>점검자</span><input name="inspector" list="dl-l-inspector" value="${esc(f.inspector)}" placeholder="이름 입력"></label>
          <label class="field"><span>점검결과</span><select name="result"><option value="">전체</option>${opts(S.RESULTS, f.result)}</select></label>
          <label class="field"><span>개선 담당자</span><input name="assignee" list="dl-l-assignee" value="${esc(f.assignee)}" placeholder="이름 입력"></label>
          <label class="field"><span>개선조치 진행상태</span><select name="status"><option value="">전체</option>${opts([...S.STATUSES, '해당없음'], f.status)}</select></label>
          <label class="field span2"><span>키워드 (대상 설비·점검내용·위험요인·개선방안)</span><input type="search" name="q" value="${esc(f.q)}" placeholder="예: 크레인, 누유"></label>
        </div>
        <div class="filter-foot">
          <span class="hint">기간은 점검일자 기준입니다.</span>
          <button type="button" class="btn sm" id="f-reset">조건 초기화</button>
        </div>
      </section>

      <div class="toolbar">
        <div class="count" id="count"></div>
        <div class="tools">
          <select id="sort-sel" aria-label="정렬">${SORTS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
          <button type="button" class="btn sm" id="csv">${icon('download', 18)} CSV</button>
          <button type="button" class="btn sm" id="print">${icon('print', 18)} 인쇄</button>
        </div>
      </div>
      <div class="tbl-wrap cardify" id="tbl"></div>
      ${dl('dl-l-location', 'location')}${dl('dl-l-inspector', 'inspector')}${dl('dl-l-assignee', 'assignee')}`;

    const filtersEl = $('#filter-card', el);
    let current = [];

    const filtered = () => {
      const has = (s, q) => String(s || '').toLowerCase().includes(q.toLowerCase());
      return all.filter(r =>
        (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to) &&
        (!f.dept || r.dept === f.dept) && (!f.location || has(r.location, f.location)) &&
        (!f.inspector || has(r.inspector, f.inspector)) && (!f.result || r.result === f.result) &&
        (!f.assignee || has(r.assignee, f.assignee)) && (!f.status || S.status(r) === f.status) &&
        (!f.q || [r.target, r.items, r.hazards, r.notes, r.actionPlan].some(s => has(s, f.q))));
    };

    const draw = () => {
      const dir = sortDir === 'asc' ? 1 : -1;
      current = filtered().sort((a, b) => cmp(a, b, sortKey) * dir || (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
      const n = activeCount();
      $('#f-badge', el).textContent = n ? `(${n})` : '';
      $('#count', el).innerHTML = `검색 결과 <b>${current.length}</b>건 <span class="hint">/ 전체 ${all.length}건</span>`;
      const sv = `${sortKey}:${sortDir}`;
      const sel = $('#sort-sel', el);
      if (![...sel.options].some(o => o.value === sv)) sel.insertAdjacentHTML('beforeend', `<option value="${sv}">${COLS.find(c => c.key === sortKey)?.label || sortKey} ${sortDir === 'asc' ? '오름차순' : '내림차순'}</option>`);
      sel.value = sv;

      if (!current.length) {
        $('#tbl', el).innerHTML = `<div class="empty">${all.length ? '조건에 맞는 점검결과가 없습니다.' : '등록된 점검결과가 없습니다. <a href="#/new">점검결과 등록</a>'}</div>`;
        return;
      }
      $('#tbl', el).innerHTML = `<table class="tbl">
        <thead><tr>${COLS.map(c => `<th class="${c.cls || ''}${c.sort ? ' sortable' : ''}" ${c.sort ? `data-sort="${c.key}" tabindex="0" aria-sort="${sortKey === c.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}"` : ''}>
          ${c.label}${sortKey === c.key ? `<span class="arr">${sortDir === 'asc' ? '▲' : '▼'}</span>` : ''}</th>`).join('')}</tr></thead>
        <tbody>${current.map((r, i) => {
          const st = S.status(r);
          const d = S.overdueDays(r);
          return `<tr class="row-${S.KEY[r.result]}${d ? ' is-late' : ''}" data-id="${esc(r.id)}" tabindex="0">
            <td class="c-no" data-label="번호">${i + 1}</td>
            <td class="c-date" data-label="점검일자">${esc(r.date)}</td>
            <td data-label="점검장소">${esc(r.location)}<div class="sub">${esc(r.dept)} · ${esc(r.inspector)}</div></td>
            <td class="c-txt" data-label="점검내용"><div><b>${esc(r.target)}</b></div><div class="clip sub">${esc(r.items)}</div></td>
            <td data-label="점검결과"><span>${S.resultBadge(r.result)}</span></td>
            <td class="c-txt" data-label="개선방안"><div class="clip">${esc(r.actionPlan) || '<span class="sub">-</span>'}</div></td>
            <td data-label="개선 담당자">${esc(r.assignee) || '<span class="sub">-</span>'}${r.dueDate && st !== '해당없음' ? `<div class="sub">예정 ${esc(r.dueDate)}</div>` : ''}</td>
            <td data-label="개선 진행상태"><span class="badges">${S.statusBadge(st)}${d ? `<span class="late-days">D+${d}</span>` : ''}</span></td>
          </tr>`;
        }).join('')}</tbody></table>`;
    };

    const syncHash = () => {
      const q = {};
      FILTER_KEYS.forEach(k => { q[k] = f[k]; });
      if (`${sortKey}:${sortDir}` !== 'date:desc') q.sort = `${sortKey}:${sortDir}`;
      App.replaceHash('#/list' + Util.qs(q));
    };
    const update = () => { draw(); syncHash(); };
    const updateLater = Util.debounce(update, 250);

    $('#filters', el).addEventListener('input', e => {
      const t = e.target;
      if (!t.name) return;
      f[t.name] = t.value.trim();
      (t.tagName === 'SELECT' || t.type === 'date') ? update() : updateLater();
    });
    $('#filter-toggle', el).addEventListener('click', () => filtersEl.classList.toggle('open'));
    $('#f-reset', el).addEventListener('click', () => {
      FILTER_KEYS.forEach(k => { f[k] = ''; });
      $$('#filters input, #filters select', el).forEach(i => { i.value = ''; });
      update();
    });
    $('#sort-sel', el).addEventListener('change', e => { [sortKey, sortDir] = e.target.value.split(':'); update(); });

    const tbl = $('#tbl', el);
    const onSortHead = th => {
      const k = th.dataset.sort;
      if (sortKey === k) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
      else { sortKey = k; sortDir = k === 'date' ? 'desc' : 'asc'; }
      update();
    };
    tbl.addEventListener('click', e => {
      const th = e.target.closest('th[data-sort]');
      if (th) { onSortHead(th); return; }
      const tr = e.target.closest('tr[data-id]');
      if (tr) App.go('#/detail?id=' + encodeURIComponent(tr.dataset.id));
    });
    tbl.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const th = e.target.closest('th[data-sort]');
      if (th) { onSortHead(th); return; }
      const tr = e.target.closest('tr[data-id]');
      if (tr) App.go('#/detail?id=' + encodeURIComponent(tr.dataset.id));
    });

    $('#csv', el).addEventListener('click', () => {
      if (!current.length) { App.toast('내려받을 자료가 없습니다.', 'warn'); return; }
      Report.downloadDetail(current, '점검결과_목록');
    });
    $('#print', el).addEventListener('click', async () => {
      if (!current.length) { App.toast('출력할 자료가 없습니다.', 'warn'); return; }
      const withPhotos = await App.dialog({
        title: '목록 인쇄', message: `검색된 ${current.length}건의 상세내용을 인쇄(PDF 저장)합니다.\n사진도 함께 출력할까요?`,
        buttons: [{ label: '취소', value: null, cls: 'ghost' }, { label: '사진 제외', value: 'no' }, { label: '사진 포함', value: 'yes', cls: 'primary' }],
      });
      if (!withPhotos) return;
      Report.print(current, { subtitle: '점검결과 목록', withPhotos: withPhotos === 'yes' });
    });

    draw();
  };
})();
