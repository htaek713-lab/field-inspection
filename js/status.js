'use strict';
/* 점검결과·개선 진행상태 규칙 (점검결과와 진행상태는 별도 관리) */
const S = {
  RESULTS: ['양호', '개선 필요', '개선 미흡', '개선 완료'],
  KEY: { '양호': 'good', '개선 필요': 'need', '개선 미흡': 'poor', '개선 완료': 'done' },
  GUIDE: { '양호': '별도 개선조치 불필요', '개선 필요': '개선계획 수립 필요', '개선 미흡': '추가 개선조치 필요', '개선 완료': '개선조치 완료' },
  STATUSES: ['미조치', '개선 진행 중', '개선 지연', '개선 완료'],
  EDITABLE_STATUSES: ['미조치', '개선 진행 중', '개선 완료'],
  SKEY: { '미조치': 'todo', '개선 진행 중': 'prog', '개선 지연': 'late', '개선 완료': 'fin', '해당없음': 'na' },
  RESULT_ORDER: { '개선 미흡': 0, '개선 필요': 1, '개선 완료': 2, '양호': 3 },
  STATUS_ORDER: { '개선 지연': 0, '미조치': 1, '개선 진행 중': 2, '개선 완료': 3, '해당없음': 4 },

  today() { return Util.ymd(); },
  /** 개선조치 관리 대상 여부 */
  isTarget(r) { return r.result !== '양호'; },
  isOpen(r) { return S.isTarget(r) && S.status(r) !== '개선 완료'; },

  /** 화면 표시용 개선 진행상태 — 지연은 저장값이 아니라 조회 시 자동 계산 */
  status(r) {
    if (r.result === '양호') return '해당없음';
    if (r.result === '개선 완료' || r.actionStatus === '개선 완료' || r.doneDate) return '개선 완료';
    if (r.dueDate && r.dueDate < S.today()) return '개선 지연';
    return r.actionStatus === '개선 진행 중' ? '개선 진행 중' : '미조치';
  },
  isLate(r) { return S.status(r) === '개선 지연'; },
  overdueDays(r) { return S.isLate(r) ? Util.diffDays(S.today(), r.dueDate) : 0; },

  /** 우선순위: 개선 미흡 > 지연 > 개선 필요 > 기타 > 완료 */
  priority(r) {
    const st = S.status(r);
    if (st === '개선 완료') return 4;
    if (r.result === '개선 미흡') return 0;
    if (st === '개선 지연') return 1;
    if (r.result === '개선 필요') return 2;
    return 3;
  },
  /** 최초 점검결과(개선 완료 처리 전 결과) */
  origin(r) { return r.originalResult || r.result; },

  resultBadge(v) { return v ? `<span class="badge r-${S.KEY[v]}">${esc(v)}</span>` : ''; },
  statusBadge(v) {
    return `<span class="badge s-${S.SKEY[v] || 'na'}">${v === '개선 지연' ? '⚠ ' : ''}${esc(v)}</span>`;
  },
};
