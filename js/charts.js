'use strict';
/**
 * 외부 라이브러리 없이 그리는 간단한 그래프 모음 (HTML 문자열 반환)
 *  items: [{ label, value, color, href? }]
 */
const Charts = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (v, t) => (t ? Math.round((v / t) * 1000) / 10 : 0);

  /** 도넛 그래프 + 범례 */
  function donut(items, { centerLabel = '전체' } = {}) {
    const total = items.reduce((s, i) => s + i.value, 0);
    const R = 60;
    const C = 2 * Math.PI * R;
    let off = 0;
    const segs = total
      ? items.filter((i) => i.value > 0).map((i) => {
          const len = (i.value / total) * C;
          const s = `<circle r="${R}" cx="80" cy="80" fill="none" stroke="${i.color}" stroke-width="26"
            stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}"><title>${esc(i.label)}: ${i.value}건</title></circle>`;
          off += len;
          return s;
        }).join('')
      : `<circle r="${R}" cx="80" cy="80" fill="none" stroke="#e2e8f0" stroke-width="26"/>`;
    const legend = items.map((i) => {
      const inner = `<span class="lg-dot" style="background:${i.color}"></span><span class="lg-label">${esc(i.label)}</span>
        <span class="lg-val">${i.value}건</span><span class="lg-pct">${pct(i.value, total)}%</span>`;
      return `<li>${i.href ? `<a href="${i.href}">${inner}</a>` : `<div>${inner}</div>`}</li>`;
    }).join('');
    return `<div class="donut-wrap">
      <svg viewBox="0 0 160 160" class="donut-svg" role="img" aria-label="${esc(centerLabel)} ${total}건">
        <g transform="rotate(-90 80 80)">${segs}</g>
        <text x="80" y="80" text-anchor="middle" class="donut-total">${total}</text>
        <text x="80" y="102" text-anchor="middle" class="donut-label">${esc(centerLabel)}</text>
      </svg>
      <ul class="legend">${legend}</ul>
    </div>`;
  }

  /** 세로 막대 */
  function bars(items, { height = 200 } = {}) {
    const max = Math.max(1, ...items.map((i) => i.value));
    return `<div class="vbars" style="--h:${height}px">${items.map((i) => `
      <div class="vbar-col" title="${esc(i.label)}: ${i.value}건">
        <div class="vbar-track"><div class="vbar" style="height:${(i.value / max) * 100}%;background:${i.color || 'var(--primary)'}">
          <span class="vbar-val">${i.value}</span></div></div>
        <div class="vbar-label">${i.href ? `<a href="${i.href}">${esc(i.label)}</a>` : esc(i.label)}</div>
      </div>`).join('')}</div>`;
  }

  /** 누적 세로 막대: items [{label, segments:[{label,value,color}]}] */
  function stackedBars(items, { height = 220, legend = [] } = {}) {
    const totals = items.map((i) => i.segments.reduce((s, x) => s + x.value, 0));
    const max = Math.max(1, ...totals);
    const cols = items.map((i, idx) => {
      const segs = i.segments.filter((s) => s.value > 0).map((s) =>
        `<div class="stack-seg" style="height:${(s.value / totals[idx]) * 100}%;background:${s.color}" title="${esc(i.label)} ${esc(s.label)}: ${s.value}건"></div>`).join('');
      return `<div class="vbar-col" title="${esc(i.label)}: ${totals[idx]}건">
        <div class="vbar-track"><div class="vbar stack" style="height:${(totals[idx] / max) * 100}%">
          ${totals[idx] ? `<span class="vbar-val">${totals[idx]}</span>` : ''}${segs}</div></div>
        <div class="vbar-label">${esc(i.label)}</div></div>`;
    }).join('');
    const lg = legend.length
      ? `<ul class="legend inline">${legend.map((l) => `<li><div><span class="lg-dot" style="background:${l.color}"></span>${esc(l.label)}</div></li>`).join('')}</ul>`
      : '';
    return `<div class="vbars" style="--h:${height}px">${cols}</div>${lg}`;
  }

  /** 가로 막대 */
  function hbars(items, { unit = '건' } = {}) {
    if (!items.length) return '<p class="empty">자료가 없습니다.</p>';
    const max = Math.max(1, ...items.map((i) => i.value));
    return `<div class="hbars">${items.map((i) => `
      <div class="hbar-row" title="${esc(i.label)}: ${i.value}${unit}">
        <div class="hbar-label">${esc(i.label)}</div>
        <div class="hbar-track"><div class="hbar" style="width:${(i.value / max) * 100}%;background:${i.color || 'var(--primary)'}"></div></div>
        <div class="hbar-val">${i.value}${unit}</div>
      </div>`).join('')}</div>`;
  }

  return { donut, bars, stackedBars, hbars };
})();
