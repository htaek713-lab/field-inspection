'use strict';
/* 5. 통계 및 보고서 */
(() => {
  function compute(list) {
    const byResult = Object.fromEntries(S.RESULTS.map(r => [r, 0]));
    list.forEach(r => { byResult[r.result] = (byResult[r.result] || 0) + 1; });
    const targets = list.filter(S.isTarget);
    const st = { '미조치': 0, '개선 진행 중': 0, '개선 지연': 0, '개선 완료': 0 };
    targets.forEach(r => { st[S.status(r)]++; });
    const occNeed = list.filter(r => S.origin(r) === '개선 필요').length;
    const occPoor = list.filter(r => S.origin(r) === '개선 미흡').length;
    const rate = targets.length ? st['개선 완료'] / targets.length * 100 : 0;

    const monthsMap = {};
    list.forEach(r => {
      const ym = (r.date || '').slice(0, 7);
      if (!ym) return;
      const m = monthsMap[ym] || (monthsMap[ym] = { total: 0, ...Object.fromEntries(S.RESULTS.map(x => [x, 0])) });
      m.total++; m[r.result]++;
    });

    const deptMap = {};
    list.forEach(r => {
      const k = r.dept || '(미지정)';
      const d = deptMap[k] || (deptMap[k] = { dept: k, total: 0, targets: 0, done: 0, late: 0, ...Object.fromEntries(S.RESULTS.map(x => [x, 0])) });
      d.total++; d[r.result]++;
      if (S.isTarget(r)) { d.targets++; if (S.status(r) === '개선 완료') d.done++; if (S.isLate(r)) d.late++; }
    });
    const depts = Object.values(deptMap).sort((a, b) => b.total - a.total || a.dept.localeCompare(b.dept, 'ko'));
    return { total: list.length, byResult, targets: targets.length, st, occNeed, occPoor, rate, monthsMap, depts };
  }

  function monthRange(from, to, monthsMap) {
    const keys = Object.keys(monthsMap).sort();
    let a = from ? from.slice(0, 7) : keys[0];
    let b = to ? to.slice(0, 7) : keys[keys.length - 1];
    if (!a || !b) return keys;
    if (a > b) [a, b] = [b, a];
    const out = [];
    let [y, m] = a.split('-').map(Number);
    while (out.length < 60) {
      const k = `${y}-${String(m).padStart(2, '0')}`;
      out.push(k);
      if (k >= b) break;
      m++; if (m > 12) { m = 1; y++; }
    }
    return out;
  }

  const pct = v => (Math.round(v * 10) / 10).toFixed(1) + '%';

  function tablesHTML(s, months) {
    const R = S.RESULTS;
    return `
      <h3>1. 점검 및 개선조치 요약</h3>
      <table class="tbl plain"><tbody>
        <tr><th>총 점검 건수</th><td class="num">${s.total}건</td><th>개선 대상(양호 제외)</th><td class="num">${s.targets}건</td></tr>
        <tr><th>양호</th><td class="num">${s.byResult['양호']}건</td><th>개선 필요(현재)</th><td class="num">${s.byResult['개선 필요']}건</td></tr>
        <tr><th>개선 미흡(현재)</th><td class="num">${s.byResult['개선 미흡']}건</td><th>개선 완료(점검결과)</th><td class="num">${s.byResult['개선 완료']}건</td></tr>
        <tr><th>개선 필요 발생(최초)</th><td class="num">${s.occNeed}건</td><th>개선 미흡 발생(최초)</th><td class="num">${s.occPoor}건</td></tr>
        <tr><th>미조치</th><td class="num">${s.st['미조치']}건</td><th>개선 진행 중</th><td class="num">${s.st['개선 진행 중']}건</td></tr>
        <tr><th>개선 지연</th><td class="num">${s.st['개선 지연']}건</td><th>개선조치 완료</th><td class="num">${s.st['개선 완료']}건</td></tr>
        <tr><th>개선 완료율</th><td class="num" colspan="3">${pct(s.rate)} (${s.st['개선 완료']} / ${s.targets})</td></tr>
      </tbody></table>
      <h3>2. 월별 점검 건수</h3>
      <table class="tbl plain"><thead><tr><th>월</th><th class="num">점검 건수</th>${R.map(r => `<th class="num">${r}</th>`).join('')}</tr></thead>
        <tbody>${months.map(m => { const v = s.monthsMap[m] || { total: 0 }; return `<tr><td>${m}</td><td class="num">${v.total}</td>${R.map(r => `<td class="num">${v[r] || 0}</td>`).join('')}</tr>`; }).join('')}</tbody>
        <tfoot><tr><td>합계</td><td class="num">${s.total}</td>${R.map(r => `<td class="num">${s.byResult[r]}</td>`).join('')}</tr></tfoot></table>
      <h3>3. 부서별 점검실적</h3>
      <table class="tbl plain"><thead><tr><th>부서</th><th class="num">점검</th>${R.map(r => `<th class="num">${r}</th>`).join('')}<th class="num">개선 대상</th><th class="num">조치 완료</th><th class="num">완료율</th><th class="num">지연</th></tr></thead>
        <tbody>${s.depts.map(d => `<tr><td>${esc(d.dept)}</td><td class="num">${d.total}</td>${R.map(r => `<td class="num">${d[r]}</td>`).join('')}
          <td class="num">${d.targets}</td><td class="num">${d.done}</td><td class="num">${d.targets ? pct(d.done / d.targets * 100) : '-'}</td><td class="num">${d.late}</td></tr>`).join('')}</tbody></table>`;
  }

  function statsCSV(s, months, from, to) {
    const R = S.RESULTS;
    const rows = [
      ['정비안전팀 현장점검 통계'], ['점검기간', `${from || '전체'} ~ ${to || '전체'}`], ['출력일', Util.ymd()], [],
      ['[요약]'], ['항목', '값'],
      ['총 점검 건수', s.total], ...R.map(r => [r, s.byResult[r]]),
      ['개선 필요 발생(최초)', s.occNeed], ['개선 미흡 발생(최초)', s.occPoor], ['개선 대상', s.targets],
      ['미조치', s.st['미조치']], ['개선 진행 중', s.st['개선 진행 중']], ['개선 지연', s.st['개선 지연']], ['개선조치 완료', s.st['개선 완료']],
      ['개선 완료율(%)', (Math.round(s.rate * 10) / 10)], [],
      ['[월별 점검 건수]'], ['월', '점검 건수', ...R],
      ...months.map(m => { const v = s.monthsMap[m] || { total: 0 }; return [m, v.total, ...R.map(r => v[r] || 0)]; }), [],
      ['[부서별 점검실적]'], ['부서', '점검 건수', ...R, '개선 대상', '조치 완료', '완료율(%)', '개선 지연'],
      ...s.depts.map(d => [d.dept, d.total, ...R.map(r => d[r]), d.targets, d.done, d.targets ? Math.round(d.done / d.targets * 1000) / 10 : '', d.late]),
    ];
    return Util.csv(rows);
  }

  App.views.stats = async el => {
    const all = await DB.all();
    const y = new Date().getFullYear();
    let from = `${y}-01-01`, to = S.today();

    el.innerHTML = `
      <div class="page-head"><div><h2>통계 및 보고서</h2><p class="sub">점검실적과 개선조치 현황을 분석하고 보고자료(CSV·인쇄/PDF)로 내려받습니다.</p></div></div>
      <section class="card">
        <div class="period-bar">
          <label class="field"><span>시작일</span><input type="date" id="st-from"></label>
          <label class="field"><span>종료일</span><input type="date" id="st-to"></label>
          <div class="quick">
            <button type="button" class="btn sm" data-q="month">이번 달</button>
            <button type="button" class="btn sm" data-q="3m">최근 3개월</button>
            <button type="button" class="btn sm" data-q="year">올해</button>
            <button type="button" class="btn sm" data-q="all">전체 기간</button>
          </div>
        </div>
        <div class="export-bar">
          <button type="button" class="btn" id="csv-stats">${icon('download', 18)} 통계 CSV</button>
          <button type="button" class="btn" id="csv-detail">${icon('download', 18)} 점검결과 상세 CSV</button>
          <button type="button" class="btn primary" id="print">${icon('print', 18)} 보고서 인쇄 / PDF</button>
          <label class="chk"><input type="checkbox" id="with-photos" checked> 보고서에 사진 포함</label>
        </div>
      </section>
      <div id="st-body"></div>`;

    const fromEl = $('#st-from', el), toEl = $('#st-to', el);
    let cur = { list: [], s: null, months: [] };

    const draw = () => {
      fromEl.value = from; toEl.value = to;
      const list = all.filter(r => (!from || r.date >= from) && (!to || r.date <= to))
        .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      const s = compute(list);
      const months = monthRange(from, to, s.monthsMap);
      cur = { list, s, months };
      const R = S.RESULTS;

      $('#st-body', el).innerHTML = `
        <div class="tiles">
          <div class="tile"><div class="t-l">총 점검</div><div class="t-v">${s.total}<small>건</small></div><div class="t-s">${esc(from || '전체')} ~ ${esc(to || '전체')}</div></div>
          <div class="tile"><div class="t-l">개선 필요 발생</div><div class="t-v" style="color:var(--need)">${s.occNeed}<small>건</small></div><div class="t-s">현재 개선 필요 ${s.byResult['개선 필요']}건</div></div>
          <div class="tile"><div class="t-l">개선 미흡 발생</div><div class="t-v" style="color:var(--poor)">${s.occPoor}<small>건</small></div><div class="t-s">현재 개선 미흡 ${s.byResult['개선 미흡']}건</div></div>
          <div class="tile"><div class="t-l">개선 완료율</div><div class="t-v" style="color:var(--done)">${pct(s.rate)}</div>
            <div class="rate-bar"><i style="width:${s.rate}%"></i></div><div class="t-s">${s.st['개선 완료']} / ${s.targets}건 완료</div></div>
          <div class="tile${s.st['개선 지연'] ? ' warn' : ''}"><div class="t-l">개선 지연</div><div class="t-v">${s.st['개선 지연']}<small>건</small></div><div class="t-s">예정일 경과 미완료</div></div>
          <div class="tile"><div class="t-l">진행 중 / 미조치</div><div class="t-v">${s.st['개선 진행 중']}<small>/</small>${s.st['미조치']}</div><div class="t-s">개선 대상 ${s.targets}건</div></div>
        </div>

        <section class="card">
          <div class="card-head"><h3>월별 점검 건수</h3>${Charts.legend(R.map(r => ({ key: S.KEY[r], label: r })))}</div>
          ${Charts.bars(months.map(m => {
            const v = s.monthsMap[m] || { total: 0 };
            return { label: m.slice(2).replace('-', '.'), value: v.total, segs: R.map(r => ({ key: S.KEY[r], value: v[r] || 0, label: r })) };
          }), { height: 200 })}
        </section>

        <div class="grid-2">
          <section class="card"><h3>점검결과별 발생 건수</h3>
            ${Charts.donut(R.map(r => ({ key: S.KEY[r], label: r, value: s.byResult[r], href: '#/list' + Util.qs({ result: r, from, to }) })), { label: '점검 건수' })}</section>
          <section class="card"><h3>개선조치 진행상태</h3>
            ${Charts.bars(S.STATUSES.map(x => ({ key: S.SKEY[x], label: x, value: s.st[x] })), { height: 170 })}</section>
        </div>

        <section class="card"><h3>부서별 점검실적</h3>
          ${Charts.hbars(s.depts.map(d => ({ label: d.dept, value: d.total })))}
        </section>

        <section class="card">
          <h3>통계표</h3>
          <div class="tbl-wrap" style="box-shadow:none">${tablesHTML(s, months).replace(/<h3>/g, '<h3 style="margin:18px 12px 8px">')}</div>
        </section>`;
    };

    const setRange = k => {
      const t = new Date();
      if (k === 'month') { from = Util.ymd(new Date(t.getFullYear(), t.getMonth(), 1)); to = S.today(); }
      if (k === '3m') { from = Util.ymd(new Date(t.getFullYear(), t.getMonth() - 2, 1)); to = S.today(); }
      if (k === 'year') { from = `${t.getFullYear()}-01-01`; to = S.today(); }
      if (k === 'all') { from = ''; to = ''; }
      draw();
    };
    $('.quick', el).addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) setRange(b.dataset.q); });
    fromEl.addEventListener('change', () => { from = fromEl.value; draw(); });
    toEl.addEventListener('change', () => { to = toEl.value; draw(); });

    $('#csv-stats', el).addEventListener('click', () => {
      Util.download(statsCSV(cur.s, cur.months, from, to), `현장점검_통계_${Util.stamp()}.csv`, 'text/csv;charset=utf-8');
      App.toast('통계 CSV를 내려받았습니다.');
    });
    $('#csv-detail', el).addEventListener('click', () => {
      if (!cur.list.length) { App.toast('해당 기간에 점검결과가 없습니다.', 'warn'); return; }
      Report.downloadDetail(cur.list, '점검결과_상세');
    });
    $('#print', el).addEventListener('click', () => {
      Report.print(cur.list, {
        subtitle: `점검기간 ${from || '전체'} ~ ${to || '전체'}`,
        statsHTML: tablesHTML(cur.s, cur.months),
        withPhotos: $('#with-photos', el).checked,
      });
    });

    draw();
  };
})();
