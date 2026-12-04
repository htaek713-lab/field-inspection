'use strict';
/* 엑셀(.xlsx)·CSV 파일 일괄 등록 */
(() => {
  App.views.import = async el => {
    el.innerHTML = `
      <div class="page-head">
        <div>
          <a class="back-link" href="#/new">${icon('back', 18)} 점검결과 등록</a>
          <h2>엑셀 파일로 일괄 등록</h2>
          <p class="sub">엑셀 파일을 첨부하면 열 제목을 자동으로 인식해 점검결과를 한 번에 등록합니다.</p>
        </div>
        <div class="actions"><button type="button" class="btn" id="tpl">${icon('download', 18)} 입력 양식(.xlsx) 내려받기</button></div>
      </div>

      <label class="dropzone" id="drop">
        <input type="file" id="xfile" accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden>
        ${icon('upload', 40)}
        <b>엑셀 파일을 여기에 끌어다 놓거나 눌러서 선택하세요</b>
        <span class="hint">지원 형식: Excel 통합 문서(.xlsx), CSV · 첫 번째 시트를 읽습니다</span>
      </label>

      <div id="im-result"></div>

      <section class="card">
        <h3>사용 방법</h3>
        <ol class="howto">
          <li><b>입력 양식(.xlsx)</b>을 내려받아 2행부터 점검 1건씩 입력합니다. (기존에 쓰던 엑셀도 열 제목이 같으면 그대로 사용 가능)</li>
          <li>필수 열: <b>점검일자, 점검부서, 점검자, 점검장소, 대상 설비 및 작업명, 점검 항목 및 세부 점검내용, 점검결과</b><br>
            점검결과가 <b>개선 필요·개선 미흡</b>이면 <b>개선 담당자, 개선 완료 예정일</b>도 필수입니다.</li>
          <li>점검결과는 <b>양호 / 개선 필요 / 개선 미흡 / 개선 완료</b> 중 하나로 입력합니다. 날짜는 2026-12-01, 2026.12.1, 엑셀 날짜 모두 인식합니다.</li>
          <li>파일을 첨부하면 확인 화면이 나타나고, <b>등록 적용</b>을 누르면 정상 행이 모두 저장됩니다. 필수 항목이 빠진 행과 이미 등록된 중복 행은 제외됩니다.</li>
          <li>이 앱에서 내려받은 ‘점검결과 상세 CSV’도 그대로 다시 등록할 수 있습니다. 사진은 등록 후 상세·이행관리 화면에서 첨부하세요.</li>
        </ol>
      </section>`;

    const box = $('#im-result', el);
    const drop = $('#drop', el);

    $('#tpl', el).addEventListener('click', () => {
      Util.download(Importer.templateBlob(), '현장점검_일괄등록_양식.xlsx');
      App.toast('입력 양식을 내려받았습니다.');
    });

    const handle = async file => {
      if (!file) return;
      box.innerHTML = '<div class="card loading">파일을 분석하고 있습니다…</div>';
      let res;
      try {
        const rows = await Excel.readFile(file);
        res = Importer.analyze(rows, await DB.all());
      } catch (err) {
        console.error(err);
        box.innerHTML = `<div class="card error-card"><h3>파일을 읽을 수 없습니다</h3><p>${esc(err.message || err)}</p></div>`;
        return;
      }
      render(file, res);
    };

    const render = (file, res) => {
      const { records, errors, duplicates } = res;
      const preview = records.slice(0, 50);
      box.innerHTML = `
        <section class="card">
          <div class="card-head"><h3>파일 확인 결과 — ${esc(file.name)}</h3><span class="hint">${res.headerRow}행을 열 제목으로 인식</span></div>
          <div class="bk-stats">
            <div><b style="color:var(--good)">${records.length}건</b><span>등록 가능</span></div>
            <div><b style="color:${errors.length ? 'var(--poor)' : 'inherit'}">${errors.length}건</b><span>오류(제외)</span></div>
            <div><b>${duplicates.length}건</b><span>중복(제외)</span></div>
            <div><b>${res.mapped.length}/${Importer.FIELDS.length}</b><span>인식된 열</span></div>
          </div>
          <p class="hint">인식된 열: ${res.mapped.map(esc).join(', ')}${res.unmapped.length ? `<br>없는 열(빈 값으로 등록): ${res.unmapped.map(esc).join(', ')}` : ''}${res.skippedExample ? `<br>양식 예시 행 ${res.skippedExample}건은 건너뛰었습니다.` : ''}</p>

          ${records.length ? `
            <div class="tbl-wrap" style="box-shadow:none;max-height:420px">
              <table class="tbl plain"><thead><tr><th>행</th><th>점검일자</th><th>부서</th><th>점검장소</th><th>대상 설비 및 작업명</th><th>점검결과</th><th>담당자</th><th>예정일</th><th>진행상태</th></tr></thead>
              <tbody>${preview.map(({ row, rec }) => `<tr><td>${row}</td><td>${esc(rec.date)}</td><td>${esc(rec.dept)}</td><td>${esc(rec.location)}</td>
                <td>${esc(rec.target)}</td><td>${S.resultBadge(rec.result)}</td><td>${esc(rec.assignee) || '-'}</td><td>${esc(rec.dueDate) || '-'}</td>
                <td>${S.status(rec) !== '해당없음' ? S.statusBadge(S.status(rec)) : '-'}</td></tr>`).join('')}</tbody></table>
            </div>
            ${records.length > preview.length ? `<p class="hint">미리보기는 50건까지 표시합니다. (전체 ${records.length}건 등록)</p>` : ''}` : '<p class="empty-sm">등록할 수 있는 행이 없습니다.</p>'}

          ${errors.length ? `<details class="im-errors" ${records.length ? '' : 'open'}><summary>오류 행 ${errors.length}건 보기 (수정 후 다시 첨부하세요)</summary>
            <table class="tbl plain"><thead><tr><th>행</th><th>대상</th><th>사유</th></tr></thead>
            <tbody>${errors.map(e => `<tr><td>${e.row}</td><td>${esc(e.target) || '-'}</td><td>${e.problems.map(esc).join('<br>')}</td></tr>`).join('')}</tbody></table></details>` : ''}
          ${duplicates.length ? `<details class="im-errors"><summary>중복 행 ${duplicates.length}건 보기 (같은 점검일자·장소·대상·점검내용이 이미 등록됨)</summary>
            <p class="hint">${duplicates.map(d => `${d.row}행 ${esc(d.target)}`).join(', ')}</p></details>` : ''}

          <div class="form-actions">
            <button type="button" class="btn ghost" id="im-cancel">다른 파일 선택</button>
            <button type="button" class="btn primary big" id="im-apply" ${records.length ? '' : 'disabled'}>${records.length}건 등록 적용</button>
          </div>
        </section>`;

      $('#im-cancel', box).addEventListener('click', () => { box.innerHTML = ''; $('#xfile', el).click(); });
      $('#im-apply', box).addEventListener('click', async () => {
        const ok = await App.confirm(
          `점검결과 ${records.length}건을 등록하시겠습니까?${errors.length + duplicates.length ? `\n(오류 ${errors.length}건, 중복 ${duplicates.length}건은 제외됩니다)` : ''}`,
          { title: '일괄 등록 확인', ok: '등록' });
        if (!ok) return;
        try {
          await DB.bulkPut(records.map(x => x.rec), []);
        } catch (err) {
          App.toast('등록에 실패했습니다: ' + (err.message || err), 'err');
          return;
        }
        App.toast(`점검결과 ${records.length}건을 등록했습니다.`);
        App.updateBadge();
        const late = records.filter(x => S.isLate(x.rec)).length;
        box.innerHTML = `<section class="card">
          <h3 style="color:var(--good)">✔ ${records.length}건 등록 완료</h3>
          <p>${late ? `이 중 <b class="late-days">개선 지연 ${late}건</b>은 이행관리에서 확인하세요. ` : ''}등록된 항목은 대시보드·목록·통계에 바로 반영됩니다.</p>
          <div class="form-actions" style="justify-content:flex-start">
            <a class="btn primary" href="#/list${Util.qs({ sort: 'created:desc' })}">등록된 목록 보기</a>
            <a class="btn" href="#/dashboard">대시보드</a>
            ${late ? `<a class="btn" href="#/actions${Util.qs({ tab: '개선 지연' })}">지연 항목 보기</a>` : ''}
          </div></section>`;
      });
    };

    $('#xfile', el).addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; handle(f); });
    ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => handle(e.dataTransfer.files[0]));

    // 대시보드 등 다른 화면에서 첨부한 파일이 있으면 바로 분석
    if (App.pendingImport) {
      const f = App.pendingImport;
      App.pendingImport = null;
      await handle(f);
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };
})();
