'use strict';
/* 4. 개선조치 이행관리 */
(() => {
  const TABS = ['전체', '미조치', '개선 진행 중', '개선 지연', '개선 완료'];

  /** 개선 전·후 비교 화면 */
  function compare(r, before, after) {
    const B = App.photoItems(before), A = App.photoItems(after);
    const ov = document.createElement('div');
    ov.className = 'overlay';
    const col = (cls, title, items) => `
      <div class="cmp-col ${cls}" data-col="${cls}">
        <h4>${title} <span class="hint">(${items.length}장)</span></h4>
        <div class="cmp-main">${items.length ? `<img alt="${title}" src="${items[0].src}">` : '<span style="color:#aaa">사진 없음</span>'}</div>
        <p class="cmp-cap">${items.length ? esc(items[0].caption || '') : ''}</p>
        <div class="cmp-strip">${items.map((it, i) => `<button type="button" data-i="${i}" class="${i ? '' : 'on'}"><img src="${it.thumb}" alt=""></button>`).join('')}</div>
      </div>`;
    ov.innerHTML = `<div class="compare" role="dialog" aria-modal="true">
      <div class="compare-head"><div><h3>개선 전·후 비교</h3><span class="hint">${esc(r.target)} · ${esc(r.location)}${r.doneDate ? ` · 완료일 ${esc(r.doneDate)}` : ''}</span></div>
        <button type="button" class="btn sm" data-close>닫기</button></div>
      <div class="compare-body">${col('before', '개선 전', B)}${col('after', '개선 후', A)}</div></div>`;
    const close = () => { document.removeEventListener('keydown', onKey); ov.remove(); document.body.classList.remove('no-scroll'); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    ov.addEventListener('click', e => {
      if (e.target === ov || e.target.closest('[data-close]')) { close(); return; }
      const b = e.target.closest('.cmp-strip button');
      if (b) {
        const c = b.closest('.cmp-col');
        const items = c.dataset.col === 'before' ? B : A;
        const it = items[+b.dataset.i];
        $('.cmp-main img', c).src = it.src;
        $('.cmp-cap', c).textContent = it.caption || '';
        $$('.cmp-strip button', c).forEach(x => x.classList.toggle('on', x === b));
        return;
      }
      const main = e.target.closest('.cmp-main img');
      if (main) {
        const c = main.closest('.cmp-col');
        const items = c.dataset.col === 'before' ? B : A;
        const idx = Math.max(0, items.findIndex(it => it.src === main.getAttribute('src')));
        App.lightbox(items, idx);
      }
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(ov);
    document.body.classList.add('no-scroll');
  }

  App.views.actions = async (el, params) => {
    let tab = TABS.includes(params.tab) ? params.tab : '전체';
    let q = params.q || '';
    let all = [];
    const photoCache = {};

    el.innerHTML = `
      <div class="page-head">
        <div><h2>개선조치 이행관리</h2><p class="sub">개선 필요·개선 미흡 항목의 담당자, 예정일, 진행상태와 개선 전·후 사진을 관리합니다. (개선 미흡 최우선 정렬)</p></div>
      </div>
      <div class="tabs" id="tabs" role="tablist"></div>
      <div class="toolbar">
        <input type="search" id="a-q" placeholder="설비·장소·담당자·부서 검색" value="${esc(q)}" style="max-width:360px">
        <span class="hint">예정일이 지난 미완료 항목은 자동으로 ‘개선 지연’ 처리됩니다.</span>
      </div>
      <div class="act-list" id="act-list"></div>
      <datalist id="dl-a-assignee"></datalist>`;

    const listEl = $('#act-list', el);

    const syncHash = () => App.replaceHash('#/actions' + Util.qs({ tab: tab === '전체' ? '' : tab, q }));

    const photoArea = (r, photos) => {
      const insp = photos.filter(p => p.kind === '점검');
      const before = photos.filter(p => p.kind === '개선전');
      const after = photos.filter(p => p.kind === '개선후');
      const beforeShown = before.length ? before : insp;
      return `
        <div class="ba-col before">
          <h4>개선 전 ${!before.length && insp.length ? '<span class="hint">(점검사진)</span>' : ''}</h4>
          ${App.thumbs(beforeShown, 'b-' + r.id, { cls: 'small', deletable: !!before.length, empty: '개선 전 사진 없음' })}
          <div class="ba-btns">
            <label class="btn">${icon('camera', 16)} 촬영<input type="file" accept="image/*" capture="environment" hidden data-kind="개선전" data-id="${esc(r.id)}"></label>
            <label class="btn">${icon('image', 16)} 선택<input type="file" accept="image/*" multiple hidden data-kind="개선전" data-id="${esc(r.id)}"></label>
          </div>
        </div>
        <div class="ba-col after">
          <h4>개선 후</h4>
          ${App.thumbs(after, 'a-' + r.id, { cls: 'small', deletable: true, empty: '개선 후 사진 없음' })}
          <div class="ba-btns">
            <label class="btn">${icon('camera', 16)} 촬영<input type="file" accept="image/*" capture="environment" hidden data-kind="개선후" data-id="${esc(r.id)}"></label>
            <label class="btn">${icon('image', 16)} 선택<input type="file" accept="image/*" multiple hidden data-kind="개선후" data-id="${esc(r.id)}"></label>
          </div>
        </div>`;
    };

    const card = r => {
      const st = S.status(r);
      const d = S.overdueDays(r);
      const done = st === '개선 완료';
      const pk = done ? 'done' : S.KEY[r.result];
      return `<article class="act-card p-${pk}${d ? ' is-late' : ''}" data-id="${esc(r.id)}">
        <header class="act-head">
          <div>
            <div class="badges">${S.resultBadge(r.result)}${S.statusBadge(st)}
              ${d ? `<span class="late-days">예정일 경과 D+${d}</span>` : ''}
              ${r.result === '개선 미흡' && !done ? '<span class="prio">최우선</span>' : ''}
              ${r.originalResult && r.originalResult !== r.result ? `<span class="hint">최초: ${esc(r.originalResult)}</span>` : ''}</div>
            <h3><a href="#/detail?id=${encodeURIComponent(r.id)}">${esc(r.target)}</a></h3>
            <p class="meta">${esc(r.date)} · ${esc(r.dept)} · ${esc(r.location)} · 점검자 ${esc(r.inspector)}</p>
          </div>
        </header>
        <div class="act-body">
          <div>
            <div class="act-info">
              <p><b>점검내용</b> ${esc(Util.truncate(r.items, 140))}</p>
              ${r.hazards ? `<p><b>위험요인</b> ${esc(Util.truncate(r.hazards, 120))}</p>` : ''}
            </div>
            <div class="act-form">
              <div class="grid">
                <label class="field span2"><span>개선조치 내용</span><textarea name="actionPlan" rows="2">${esc(r.actionPlan)}</textarea></label>
                <label class="field"><span>개선 담당자 <b class="req">*</b></span><input name="assignee" list="dl-a-assignee" value="${esc(r.assignee)}"></label>
                <label class="field"><span>개선 예정일 <b class="req">*</b></span><input type="date" name="dueDate" value="${esc(r.dueDate)}"></label>
                <label class="field"><span>진행상태</span><select name="actionStatus">${S.EDITABLE_STATUSES.map(s => `<option${(done ? '개선 완료' : (r.actionStatus === '개선 진행 중' ? '개선 진행 중' : '미조치')) === s ? ' selected' : ''}>${s}</option>`).join('')}</select></label>
                <label class="field"><span>개선 완료일</span><input type="date" name="doneDate" value="${esc(r.doneDate)}"></label>
              </div>
            </div>
          </div>
          <div class="ba" data-photos="${esc(r.id)}"><p class="empty-sm">사진 불러오는 중…</p></div>
        </div>
        <footer class="act-foot">
          <span class="left">${r.updatedAt ? '최종 수정 ' + Util.fmtDT(r.updatedAt) : ''}</span>
          <button type="button" class="btn" data-act="compare">${icon('compare', 18)} 전·후 비교</button>
          <button type="button" class="btn primary" data-act="save">저장</button>
          ${!done ? `<button type="button" class="btn good" data-act="complete">${icon('check', 18)} 개선 완료 처리</button>` : ''}
        </footer>
      </article>`;
    };

    const loadPhotos = async id => {
      photoCache[id] = await DB.photos(id);
      const box = $(`.ba[data-photos="${CSS.escape(id)}"]`, listEl);
      const r = all.find(x => x.id === id);
      if (box && r) box.innerHTML = photoArea(r, photoCache[id]);
    };

    const drawList = async () => {
      all = await DB.all();
      const targets = all.filter(S.isTarget);
      const count = t => (t === '전체' ? targets.length : targets.filter(r => S.status(r) === t).length);
      $('#tabs', el).innerHTML = TABS.map(t => `<button type="button" role="tab" class="tab${t === tab ? ' active' : ''}${t === '개선 지연' ? ' t-late' : ''}" data-tab="${t}" aria-selected="${t === tab}">
        ${t === '개선 지연' ? '⚠ ' : ''}${t}<span class="n">${count(t)}</span></button>`).join('');
      $('#dl-a-assignee', el).innerHTML = Util.uniq(all.map(r => r.assignee)).map(v => `<option value="${esc(v)}">`).join('');

      const ql = q.toLowerCase();
      const list = targets
        .filter(r => tab === '전체' || S.status(r) === tab)
        .filter(r => !q || [r.target, r.location, r.assignee, r.dept, r.items, r.actionPlan, r.inspector].some(s => String(s || '').toLowerCase().includes(ql)))
        .sort((a, b) => S.priority(a) - S.priority(b) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || (b.date || '').localeCompare(a.date || ''));

      App.revoke();
      listEl.innerHTML = list.length ? list.map(card).join('')
        : `<div class="card empty">${targets.length ? '해당하는 개선조치 항목이 없습니다.' : '개선 필요·개선 미흡으로 등록된 점검결과가 없습니다.'}</div>`;
      await Promise.all(list.map(r => loadPhotos(r.id)));
    };

    /* ---- 이벤트 ---- */
    $('#tabs', el).addEventListener('click', e => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      tab = b.dataset.tab;
      syncHash();
      drawList();
    });
    $('#a-q', el).addEventListener('input', Util.debounce(e => { q = e.target.value.trim(); syncHash(); drawList(); }, 300));

    listEl.addEventListener('change', async e => {
      const t = e.target;
      const cardEl = t.closest('.act-card');
      if (!cardEl) return;
      if (t.matches('input[type=file][data-kind]')) {
        if (!t.files.length) return;
        const files = Array.from(t.files);
        const { kind, id } = t.dataset;
        t.value = '';
        App.toast('사진을 처리하고 있습니다…');
        const done = await Img.compressAll(files);
        if (!done.length) return;
        const base = Date.now();
        await DB.putPhotos(done.map((c, i) => ({
          id: Util.uid(), inspectionId: id, kind, caption: kind === '개선전' ? '개선 전' : '개선 후', place: '',
          blob: c.blob, thumb: c.thumb, order: base + i, createdAt: new Date().toISOString(),
        })));
        const rec = all.find(x => x.id === id);
        if (rec) { rec.updatedAt = new Date().toISOString(); await DB.put(rec); }
        App.toast(`${kind === '개선전' ? '개선 전' : '개선 후'} 사진 ${done.length}장을 등록했습니다.`);
        loadPhotos(id);
        return;
      }
      const F = n => $(`[name=${n}]`, cardEl);
      if (t.name === 'actionStatus') {
        if (t.value === '개선 완료' && !F('doneDate').value) F('doneDate').value = S.today();
        if (t.value !== '개선 완료') F('doneDate').value = '';
      }
      if (t.name === 'doneDate' && t.value) F('actionStatus').value = '개선 완료';
    });

    listEl.addEventListener('click', async e => {
      const del = e.target.closest('[data-del]');
      if (del) {
        const cardEl = del.closest('.act-card');
        if (!await App.confirm('이 사진을 삭제할까요?\n삭제 후에는 복구할 수 없습니다.', { title: '사진 삭제', ok: '삭제', danger: true })) return;
        await DB.deletePhoto(del.dataset.del);
        App.toast('사진을 삭제했습니다.');
        loadPhotos(cardEl.dataset.id);
        return;
      }
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const cardEl = btn.closest('.act-card');
      const id = cardEl.dataset.id;
      const r = all.find(x => x.id === id);
      if (!r) return;

      if (btn.dataset.act === 'compare') {
        const ph = photoCache[id] || await DB.photos(id);
        const before = ph.filter(p => p.kind === '개선전');
        const after = ph.filter(p => p.kind === '개선후');
        if (!after.length) App.toast('개선 후 사진을 등록하면 전·후를 비교할 수 있습니다.', 'warn');
        compare(r, before.length ? before : ph.filter(p => p.kind === '점검'), after);
        return;
      }

      const F = n => $(`[name=${n}]`, cardEl);
      const data = {
        actionPlan: F('actionPlan').value.trim(), assignee: F('assignee').value.trim(),
        dueDate: F('dueDate').value, actionStatus: F('actionStatus').value, doneDate: F('doneDate').value,
      };
      if (btn.dataset.act === 'complete') { data.actionStatus = '개선 완료'; if (!data.doneDate) data.doneDate = S.today(); }
      if (data.doneDate) data.actionStatus = '개선 완료';
      if (data.actionStatus === '개선 완료' && !data.doneDate) data.doneDate = S.today();

      // 필수 확인
      $$('.field.invalid', cardEl).forEach(f => f.classList.remove('invalid'));
      const miss = [['assignee', '개선 담당자'], ['dueDate', '개선 예정일']].filter(([k]) => !data[k]);
      if (miss.length) {
        miss.forEach(([k]) => F(k).closest('.field').classList.add('invalid'));
        F(miss[0][0]).focus();
        App.toast(`필수 항목이 누락되었습니다: ${miss.map(m => m[1]).join(', ')}`, 'err');
        return;
      }
      if (data.doneDate && r.date && data.doneDate < r.date) {
        F('doneDate').closest('.field').classList.add('invalid');
        App.toast('개선 완료일은 점검일자 이후여야 합니다.', 'err');
        return;
      }

      let result = r.result;
      let originalResult = r.originalResult;
      if (data.actionStatus === '개선 완료' && r.result !== '개선 완료') {
        const v = await App.dialog({
          title: '개선 완료 처리',
          message: `개선조치를 ‘완료’로 저장합니다. (완료일 ${data.doneDate})\n점검결과(현재: ${r.result})도 ‘개선 완료’로 변경할까요?`,
          buttons: [
            { label: '취소', value: null, cls: 'ghost' },
            { label: '진행상태만 완료', value: 'keep' },
            { label: '점검결과도 개선 완료로', value: 'change', cls: 'primary' },
          ],
        });
        if (!v) return;
        if (v === 'change') { originalResult = r.originalResult || r.result; result = '개선 완료'; }
      } else {
        if (data.actionStatus !== '개선 완료' && r.result === '개선 완료') {
          // 완료 취소 → 최초 점검결과로 되돌림
          result = r.originalResult || '개선 필요';
          if (!await App.confirm(`개선 완료를 취소하고 점검결과를 ‘${result}’(으)로 되돌립니다. 저장하시겠습니까?`, { title: '완료 취소', ok: '저장' })) return;
        } else if (!await App.confirm('개선조치 내용을 저장하시겠습니까?', { title: '수정 확인', ok: '저장' })) return;
      }

      const out = { ...r, ...data, result, updatedAt: new Date().toISOString() };
      if (originalResult) out.originalResult = originalResult;
      await DB.put(out);
      App.toast(data.actionStatus === '개선 완료' ? '개선 완료로 처리했습니다.' : '저장했습니다.');
      await drawList();
      App.updateBadge();
      const again = $(`.act-card[data-id="${CSS.escape(id)}"]`, listEl);
      if (again) again.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (data.actionStatus === '개선 완료') {
        const ph = photoCache[id] || [];
        if (!ph.some(p => p.kind === '개선후')) App.toast('개선 후 사진을 등록하면 전·후 비교가 가능합니다.', 'warn');
      }
    });

    await drawList();
  };
})();
