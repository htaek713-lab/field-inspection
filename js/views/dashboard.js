'use strict';
/* 1. 메인 대시보드 */
(() => {
  App.views.dashboard = async el => {
    const all = await DB.all();
    const cnt = { total: all.length };
    S.RESULTS.forEach(r => { cnt[r] = all.filter(x => x.result === r).length; });

    const targets = all.filter(S.isTarget);
    const st = { '미조치': 0, '개선 진행 중': 0, '개선 지연': 0, '개선 완료': 0 };
    targets.forEach(r => { st[S.status(r)]++; });
    const late = all.filter(S.isLate);
    const lateOf = res => all.filter(r => r.result === res && S.isLate(r)).length;
    const openOf = res => all.filter(r => r.result === res && S.isOpen(r)).length;
    const rate = targets.length ? Math.round(st['개선 완료'] / targets.length * 100) : 0;

    const priority = all.filter(S.isOpen)
      .sort((a, b) => S.priority(a) - S.priority(b) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
      .slice(0, 5);
    const recent = [...all].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 5);

    const listHref = res => '#/list' + Util.qs({ result: res });
    const KPI_ICON = { total: 'list', good: 'shield', need: 'wrench', poor: 'alert', done: 'check' };
    const kpi = (key, label, n, href, sub = '') => `
      <a class="kpi kpi-${key}${(key === 'need' || key === 'poor') && n > 0 ? ' emph' : ''}" href="${href}">
        <span class="kpi-top"><span class="kpi-label">${label}</span><span class="kpi-ico">${icon(KPI_ICON[key], 20)}</span></span>
        <span class="kpi-num">${n}<small>건</small></span>
        ${sub ? `<span class="kpi-sub">${sub}</span>` : ''}
      </a>`;

    const row = r => {
      const s = S.status(r);
      const d = S.overdueDays(r);
      return `<li><a href="#/detail?id=${encodeURIComponent(r.id)}">
        <span class="date">${esc(r.date)}</span>
        <span class="badges">${S.resultBadge(r.result)}</span>
        <span class="ttl">${esc(r.target)}<small>${esc(r.location)}</small></span>
        <span class="badges">${s !== '해당없음' ? S.statusBadge(s) : ''}${d ? `<span class="late-days">D+${d}</span>` : ''}</span>
      </a></li>`;
    };

    el.innerHTML = `
      <div class="page-head">
        <div><h2>메인 대시보드</h2><p class="sub">현장점검 현황과 개선조치 진행상황을 한눈에 확인합니다.</p></div>
        <div class="actions">
          <label class="btn big">${icon('upload')} 엑셀 파일 첨부 등록<input type="file" class="dash-xfile" accept=".xlsx,.csv,.txt" hidden></label>
          <a class="btn primary big" href="#/new">${icon('plus')} 점검결과 등록</a>
        </div>
      </div>

      <label class="dropzone slim" id="dash-drop">
        <input type="file" class="dash-xfile" accept=".xlsx,.csv,.txt" hidden>
        ${icon('upload', 26)}
        <span><b>엑셀 파일로 점검결과 일괄 등록</b><span class="hint">엑셀(.xlsx)·CSV 파일을 여기에 끌어다 놓거나 눌러서 첨부하면 자동으로 인식합니다.</span></span>
        <a class="btn sm" href="#/import" id="dash-tpl">입력 양식·사용 방법</a>
      </label>

      ${late.length ? `<a class="alert late" href="#/actions?tab=${encodeURIComponent('개선 지연')}">
        ${icon('alert', 26)}<span>개선 완료 예정일이 지난 <b>개선 지연 ${late.length}건</b>이 있습니다. 조치가 필요합니다.</span>
        <span class="go">바로 확인 ›</span></a>` : ''}

      <div class="kpis">
        ${kpi('total', '전체 점검', cnt.total, '#/list', `개선 대상 ${targets.length}건 · 완료율 ${rate}%`)}
        ${kpi('good', '양호', cnt['양호'], listHref('양호'), '별도 개선조치 불필요')}
        ${kpi('need', '개선 필요', cnt['개선 필요'], listHref('개선 필요'), `미완료 ${openOf('개선 필요')}건${lateOf('개선 필요') ? ` · 지연 ${lateOf('개선 필요')}건` : ''}`)}
        ${kpi('poor', '개선 미흡', cnt['개선 미흡'], listHref('개선 미흡'), `최우선 관리${lateOf('개선 미흡') ? ` · 지연 ${lateOf('개선 미흡')}건` : ''}`)}
        ${kpi('done', '개선 완료', cnt['개선 완료'], listHref('개선 완료'), '개선조치 완료')}
      </div>

      <div class="grid-2">
        <section class="card">
          <h3>점검결과별 현황</h3>
          ${Charts.donut(S.RESULTS.map(r => ({ key: S.KEY[r], label: r, value: cnt[r], href: listHref(r) })), { label: '전체 점검' })}
        </section>
        <section class="card">
          <div class="card-head"><h3>개선조치 진행상태</h3><a href="#/actions" class="more">이행관리 ›</a></div>
          ${Charts.bars(S.STATUSES.map(s => ({ key: S.SKEY[s], label: s, value: st[s] })), { height: 170 })}
          <p class="hint" style="margin:12px 0 0">개선 대상(양호 제외) ${targets.length}건 중 완료 ${st['개선 완료']}건 · 개선 완료율 <b>${rate}%</b></p>
        </section>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-head"><h3>우선 조치 대상</h3><span class="hint">개선 미흡 → 지연 → 개선 필요 순</span></div>
          ${priority.length ? `<ul class="rows">${priority.map(row).join('')}</ul>` : '<p class="empty-sm">미완료 개선조치 항목이 없습니다.</p>'}
          <a class="more" href="#/actions">개선조치 이행관리로 이동 ›</a>
        </section>
        <section class="card">
          <div class="card-head"><h3>최근 등록된 점검결과</h3><span class="hint">최근 5건</span></div>
          ${recent.length ? `<ul class="rows">${recent.map(row).join('')}</ul>` : `<div class="empty">아직 등록된 점검결과가 없습니다.<br><a href="#/new">첫 점검결과 등록하기</a> 또는 <a href="#/backup">예시 데이터 넣기</a></div>`}
          <a class="more" href="#/list">전체 목록 보기 ›</a>
        </section>
      </div>`;

    /* 엑셀 첨부 → 일괄 등록 화면에서 바로 분석 */
    const toImport = file => {
      if (!file) return;
      App.pendingImport = file;
      App.go('#/import');
    };
    $$('.dash-xfile', el).forEach(inp => inp.addEventListener('change', e => {
      const f = e.target.files[0];
      e.target.value = '';
      toImport(f);
    }));
    const drop = $('#dash-drop', el);
    $('#dash-tpl', el).addEventListener('click', e => e.stopPropagation());
    ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => toImport(e.dataTransfer.files[0]));
  };
})();
