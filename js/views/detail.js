'use strict';
/* 점검결과 상세보기 */
(() => {
  App.views.detail = async (el, params) => {
    const r = params.id ? await DB.get(params.id) : null;
    if (!r) {
      el.innerHTML = '<div class="card empty">해당 점검결과를 찾을 수 없습니다. 삭제되었을 수 있습니다.<br><br><a class="btn" href="#/list">목록으로</a></div>';
      return;
    }
    const photos = await DB.photos(r.id);
    const byKind = k => photos.filter(p => p.kind === k);
    const st = S.status(r);
    const late = S.overdueDays(r);
    const key = S.KEY[r.result];
    const dash = v => (v ? esc(v) : '<span class="muted">-</span>');
    const multi = v => (v ? Util.nl2br(v) : '<span class="muted">-</span>');

    el.innerHTML = `
      <div class="page-head detail-head">
        <div>
          <a class="back-link" href="javascript:history.back()">${icon('back', 18)} 뒤로</a>
          <h2>${esc(r.target)}</h2>
          <p class="sub">${esc(r.date)} · ${esc(r.dept)} · ${esc(r.location)}</p>
        </div>
        <div class="actions">
          <a class="btn" href="#/edit?id=${encodeURIComponent(r.id)}">${icon('edit', 18)} 수정</a>
          ${S.isTarget(r) ? `<a class="btn" href="#/actions${Util.qs({ q: r.target })}">${icon('check', 18)} 이행관리</a>` : ''}
          <button type="button" class="btn" id="d-print">${icon('print', 18)} 인쇄</button>
          <button type="button" class="btn danger-line" id="d-del">${icon('trash', 18)} 삭제</button>
        </div>
      </div>

      <div class="result-banner ${key}">
        <span class="big">${esc(r.result)}</span><span>${esc(S.GUIDE[r.result])}</span>
        <span class="st">${st !== '해당없음' ? `개선 진행상태 ${S.statusBadge(st)}` : ''}${late ? `<span class="late-days">예정일 경과 D+${late}</span>` : ''}</span>
      </div>

      <div class="grid-2">
        <section class="card">
          <h3 class="sec"><span class="num">1</span>기본정보</h3>
          <dl class="dl">
            <dt>점검일자</dt><dd>${dash(r.date)}</dd>
            <dt>점검부서</dt><dd>${dash(r.dept)}</dd>
            <dt>점검자</dt><dd>${dash(r.inspector)}</dd>
            <dt>점검장소</dt><dd>${dash(r.location)}</dd>
            <dt>대상 설비 및 작업명</dt><dd>${dash(r.target)}</dd>
          </dl>
        </section>
        <section class="card">
          <h3 class="sec"><span class="num">5</span>개선방안</h3>
          <dl class="dl">
            <dt>개선조치 내용</dt><dd>${multi(r.actionPlan)}</dd>
            <dt>개선 담당자</dt><dd>${dash(r.assignee)}</dd>
            <dt>완료 예정일</dt><dd>${dash(r.dueDate)}${late ? ` <span class="late-days">(D+${late})</span>` : ''}</dd>
            <dt>개선 완료일</dt><dd>${dash(r.doneDate)}</dd>
            <dt>진행상태</dt><dd>${S.statusBadge(st)}</dd>
            ${r.originalResult && r.originalResult !== r.result ? `<dt>최초 점검결과</dt><dd>${S.resultBadge(r.originalResult)}</dd>` : ''}
          </dl>
        </section>
      </div>

      <section class="card">
        <h3 class="sec"><span class="num">2</span>점검내용</h3>
        <dl class="dl">
          <dt>점검 항목 및<br>세부 점검내용</dt><dd>${multi(r.items)}</dd>
          <dt>발견된 위험요인</dt><dd>${multi(r.hazards)}</dd>
          <dt>현장 상황 및<br>특이사항</dt><dd>${multi(r.notes)}</dd>
        </dl>
      </section>

      <section class="card">
        <h3 class="sec"><span class="num">4</span>사진 <span class="hint">(${photos.length}장 · 누르면 확대)</span></h3>
        <div class="photo-group"><h4>점검사진</h4>${App.thumbs(byKind('점검'), 'd-insp')}</div>
        ${byKind('개선전').length || byKind('개선후').length ? `
          <div class="photo-group"><h4>개선 전 사진</h4>${App.thumbs(byKind('개선전'), 'd-before')}</div>
          <div class="photo-group"><h4>개선 후 사진</h4>${App.thumbs(byKind('개선후'), 'd-after')}</div>` : ''}
      </section>

      <p class="hint">등록 ${Util.fmtDT(r.createdAt)}${r.updatedAt && r.updatedAt !== r.createdAt ? ` · 최종 수정 ${Util.fmtDT(r.updatedAt)}` : ''}</p>`;

    $('#d-print', el).addEventListener('click', () => Report.print([r], { title: '현장점검 결과서', withPhotos: true }));
    $('#d-del', el).addEventListener('click', async () => {
      const ok = await App.confirm(
        `‘${r.target}’ 점검결과와 첨부 사진 ${photos.length}장을 삭제합니다.\n삭제 후에는 복구할 수 없습니다. (백업 파일이 있으면 복원 가능)`,
        { title: '점검결과 삭제', ok: '삭제', danger: true });
      if (!ok) return;
      await DB.remove(r.id);
      App.toast('점검결과를 삭제했습니다.');
      App.go('#/list');
    });
  };
})();
