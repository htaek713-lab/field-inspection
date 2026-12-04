'use strict';
/* CSV 내려받기 · 인쇄용 보고서 */
const Report = {
  DETAIL_HEADER: ['번호', '점검일자', '점검부서', '점검자', '점검장소', '대상 설비 및 작업명', '점검 항목 및 세부 점검내용',
    '발견된 위험요인', '현장 상황 및 특이사항', '점검결과', '최초 점검결과', '개선조치 내용', '개선 담당자',
    '개선 완료 예정일', '개선 완료일', '개선 진행상태', '지연일수', '사진 수', '등록일시', '수정일시'],

  async detailRows(list) {
    const counts = await DB.photoCounts();
    return [this.DETAIL_HEADER, ...list.map((r, i) => [
      i + 1, r.date, r.dept, r.inspector, r.location, r.target, r.items, r.hazards, r.notes,
      r.result, S.origin(r), r.actionPlan, r.assignee, r.dueDate, r.doneDate, S.status(r),
      S.overdueDays(r) || '', counts[r.id] || 0, Util.fmtDT(r.createdAt), Util.fmtDT(r.updatedAt),
    ])];
  },

  async downloadDetail(list, name = '점검결과_상세') {
    const rows = await this.detailRows(list);
    Util.download(Util.csv(rows), `${name}_${Util.stamp()}.csv`, 'text/csv;charset=utf-8');
    App.toast(`CSV 파일을 내려받았습니다. (${list.length}건)`);
  },

  /** 인쇄용 상세 보고서. list는 정렬된 점검결과 */
  async print(list, { title = '정비안전팀 현장점검 결과 보고서', subtitle = '', statsHTML = '', withPhotos = true } = {}) {
    const area = $('#print-area');
    const urls = [];
    const mk = b => { const u = URL.createObjectURL(b); urls.push(u); return u; };
    App.toast('보고서를 준비하고 있습니다…');
    let html = `<header class="pr-head"><h1>${esc(title)}</h1>
      <p>${esc(subtitle)}${subtitle ? ' · ' : ''}출력일 ${Util.ymd()} · 총 ${list.length}건</p></header>`;
    if (statsHTML) html += `<section class="pr-stats">${statsHTML}</section>`;
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const photos = withPhotos ? await DB.photos(r.id) : [];
      const late = S.overdueDays(r);
      html += `<article class="pr-item">
        <h2>${i + 1}. ${esc(r.target)} <span class="pr-badge r-${S.KEY[r.result]}">${esc(r.result)}</span>
          <span class="pr-badge s-${S.SKEY[S.status(r)]}">${esc(S.status(r))}${late ? ` (D+${late})` : ''}</span></h2>
        <table class="pr-tbl">
          <tr><th>점검일자</th><td>${esc(r.date)}</td><th>점검부서</th><td>${esc(r.dept)}</td></tr>
          <tr><th>점검자</th><td>${esc(r.inspector)}</td><th>점검장소</th><td>${esc(r.location)}</td></tr>
          <tr><th>점검 항목 및<br>세부 점검내용</th><td colspan="3">${Util.nl2br(r.items)}</td></tr>
          <tr><th>발견된 위험요인</th><td colspan="3">${Util.nl2br(r.hazards) || '-'}</td></tr>
          <tr><th>현장 상황 및<br>특이사항</th><td colspan="3">${Util.nl2br(r.notes) || '-'}</td></tr>
          <tr><th>개선조치 내용</th><td colspan="3">${Util.nl2br(r.actionPlan) || '-'}</td></tr>
          <tr><th>개선 담당자</th><td>${esc(r.assignee) || '-'}</td><th>완료 예정일</th><td>${esc(r.dueDate) || '-'}</td></tr>
          <tr><th>개선 완료일</th><td>${esc(r.doneDate) || '-'}</td><th>최초 점검결과</th><td>${esc(S.origin(r))}</td></tr>
        </table>
        ${photos.length ? `<div class="pr-photos">${photos.map(p => `<figure><img src="${mk(p.blob)}" alt="">
          <figcaption>[${App.KIND_LABEL[p.kind] || ''}] ${esc(p.caption)}${p.place ? ' · ' + esc(p.place) : ''}</figcaption></figure>`).join('')}</div>` : ''}
      </article>`;
    }
    area.innerHTML = html;
    await Promise.all($$('img', area).map(img => img.complete ? null : new Promise(res => { img.onload = img.onerror = res; })));
    const cleanup = () => {
      document.body.classList.remove('printing');
      area.innerHTML = '';
      urls.forEach(u => URL.revokeObjectURL(u));
      window.removeEventListener('afterprint', cleanup);
    };
    document.body.classList.add('printing');
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => window.print(), 50);
  },
};
