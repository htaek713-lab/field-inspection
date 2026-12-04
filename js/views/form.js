'use strict';
/* 2. 현장점검 결과 등록 / 수정 */
(() => {
  const REQUIRED = {
    date: '점검일자', dept: '점검부서', inspector: '점검자', location: '점검장소',
    target: '대상 설비 및 작업명', items: '점검 항목 및 세부 점검내용', result: '점검결과',
  };
  const ACTION_REQUIRED = { assignee: '개선 담당자', dueDate: '개선 완료 예정일' };
  const HINT = {
    '양호': '양호 — 별도 개선조치가 필요하지 않습니다. (입력 선택)',
    '개선 필요': '개선 필요 — 개선계획을 수립하세요. 개선 담당자와 완료 예정일은 필수입니다.',
    '개선 미흡': '개선 미흡 — 추가 개선조치가 필요한 최우선 관리 대상입니다. 개선 담당자와 완료 예정일은 필수입니다.',
    '개선 완료': '개선 완료 — 조치 내용과 개선 완료일을 기록하세요.',
  };

  App.views.form = async (el, params) => {
    const editing = !!params.id;
    let rec = editing ? await DB.get(params.id) : null;
    if (editing && !rec) {
      el.innerHTML = '<div class="card empty">해당 점검결과를 찾을 수 없습니다.<br><a href="#/list">목록으로</a></div>';
      return;
    }
    const all = await DB.all();
    const last = Util.lsGet('lastInput') || {};
    rec = rec || { date: S.today(), dept: last.dept || '', inspector: last.inspector || '', result: '', actionStatus: '미조치' };

    // 사진: 기존(점검 종류만 편집) + 새로 추가
    const photos = editing ? (await DB.photos(rec.id)).filter(p => p.kind === '점검') : [];
    const removed = [];

    const dl = (id, key) => `<datalist id="${id}">${Util.uniq(all.map(r => r[key])).map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;

    el.innerHTML = `
      <div class="page-head">
        <div>
          ${editing ? `<a class="back-link" href="#/detail?id=${encodeURIComponent(rec.id)}">${icon('back', 18)} 상세보기로</a>` : ''}
          <h2>${editing ? '점검결과 수정' : '현장점검 결과 등록'}</h2>
          <p class="sub"><span class="req">*</span> 표시는 필수 입력 항목입니다.</p>
        </div>
        ${editing ? '' : `<div class="actions"><a class="btn" href="#/import">${icon('upload', 18)} 엑셀 파일로 일괄 등록</a></div>`}
      </div>
      <form id="insp-form" class="form" novalidate autocomplete="off">
        <section class="card">
          <h3 class="sec"><span class="num">1</span>기본정보</h3>
          <div class="grid">
            <label class="field"><span>점검일자 <b class="req">*</b></span><input type="date" name="date"></label>
            <label class="field"><span>점검부서 <b class="req">*</b></span><input name="dept" list="dl-dept" placeholder="예: 정비1팀"></label>
            <label class="field"><span>점검자 <b class="req">*</b></span><input name="inspector" list="dl-inspector" placeholder="예: 홍길동"></label>
            <label class="field"><span>점검장소 <b class="req">*</b></span><input name="location" list="dl-location" placeholder="예: 2공장 프레스동"></label>
            <label class="field span2"><span>대상 설비 및 작업명 <b class="req">*</b></span><input name="target" list="dl-target" placeholder="예: 천장크레인 와이어로프 교체작업"></label>
          </div>
        </section>

        <section class="card">
          <h3 class="sec"><span class="num">2</span>점검내용</h3>
          <div class="stack">
            <label class="field"><span>점검 항목 및 세부 점검내용 <b class="req">*</b></span><textarea name="items" rows="3" placeholder="점검한 항목과 세부 내용을 입력하세요."></textarea></label>
            <label class="field"><span>발견된 위험요인</span><textarea name="hazards" rows="2" placeholder="예: 와이어로프 소선 단선, 방호덮개 미설치"></textarea></label>
            <label class="field"><span>현장 상황 및 특이사항</span><textarea name="notes" rows="2"></textarea></label>
          </div>
        </section>

        <section class="card">
          <h3 class="sec"><span class="num">3</span>점검결과 <b class="req">*</b></h3>
          <div class="result-choices" id="result-choices" role="radiogroup" aria-label="점검결과">
            ${S.RESULTS.map(r => `<label class="rc rc-${S.KEY[r]}"><input type="radio" name="result" value="${r}">
              <span class="rc-name">${r}</span><span class="rc-desc">${S.GUIDE[r]}</span></label>`).join('')}
          </div>
        </section>

        <section class="card">
          <h3 class="sec"><span class="num">4</span>점검사진</h3>
          <div class="photo-actions">
            ${App.photoButtons('data-photo')}
            <span class="hint" id="photo-hint">여러 장 등록할 수 있으며, 자동으로 용량이 최적화됩니다.</span>
          </div>
          <div id="photo-list" class="photo-edit-list"></div>
        </section>

        <section class="card" id="sec-action">
          <h3 class="sec"><span class="num">5</span>개선방안</h3>
          <p class="action-hint" id="action-hint" hidden></p>
          <div class="grid">
            <label class="field span2"><span>개선조치 내용</span><textarea name="actionPlan" rows="3" placeholder="개선조치 계획 또는 조치한 내용을 입력하세요."></textarea></label>
            <label class="field"><span>개선 담당자 <b class="req act-req">*</b></span><input name="assignee" list="dl-assignee"></label>
            <label class="field"><span>개선 완료 예정일 <b class="req act-req">*</b></span><input type="date" name="dueDate"></label>
            <label class="field"><span>개선 진행상태</span><select name="actionStatus">${S.EDITABLE_STATUSES.map(s => `<option>${s}</option>`).join('')}</select>
              <small class="hint">예정일이 지나면 ‘개선 지연’으로 자동 표시됩니다.</small></label>
            <label class="field"><span>개선 완료일</span><input type="date" name="doneDate"></label>
          </div>
        </section>

        <div class="form-actions sticky">
          <a class="btn ghost" href="${editing ? '#/detail?id=' + encodeURIComponent(rec.id) : '#/dashboard'}">취소</a>
          <button class="btn primary big" type="submit">${editing ? '수정 내용 저장' : '점검결과 등록'}</button>
        </div>
      </form>
      ${dl('dl-dept', 'dept')}${dl('dl-inspector', 'inspector')}${dl('dl-location', 'location')}${dl('dl-target', 'target')}${dl('dl-assignee', 'assignee')}`;

    const form = $('#insp-form', el);
    const F = form.elements;
    ['date', 'dept', 'inspector', 'location', 'target', 'items', 'hazards', 'notes', 'actionPlan', 'assignee', 'dueDate', 'doneDate']
      .forEach(k => { F[k].value = rec[k] || ''; });
    F.actionStatus.value = S.EDITABLE_STATUSES.includes(rec.actionStatus) ? rec.actionStatus : '미조치';
    if (rec.result) $$('input[name=result]', form).forEach(i => { i.checked = i.value === rec.result; });

    /* ---- 점검결과에 따른 개선방안 안내 ---- */
    const currentResult = () => ($('input[name=result]:checked', form) || {}).value || '';
    const syncResult = () => {
      const r = currentResult();
      const hint = $('#action-hint', el);
      hint.hidden = !r;
      hint.className = 'action-hint ' + (S.KEY[r] || '');
      hint.textContent = HINT[r] || '';
      const needAct = r === '개선 필요' || r === '개선 미흡';
      $$('.act-req', el).forEach(b => { b.hidden = !needAct; });
      $('#sec-action', el).classList.toggle('sec-dim', r === '양호');
      if (r === '개선 완료') F.actionStatus.value = '개선 완료';
    };
    syncResult();

    /* ---- 사진 ---- */
    const renderPhotos = () => {
      const box = $('#photo-list', el);
      const items = photos.map(p => ({
        src: p._src || (p._src = App.url(p.blob)), thumb: p._thumb || (p._thumb = App.url(p.thumb || p.blob)),
        caption: p.caption, place: p.place, kind: '점검',
      }));
      App.lbGroups.form = items;
      $('#photo-hint', el).textContent = photos.length
        ? `사진 ${photos.length}장 · 사진을 누르면 크게 볼 수 있습니다.`
        : '여러 장 등록할 수 있으며, 자동으로 용량이 최적화됩니다.';
      box.innerHTML = photos.map((p, i) => `
        <div class="pe-item" data-idx="${i}">
          <button type="button" class="pe-img" data-lb="form" data-i="${i}" aria-label="사진 ${i + 1} 확대">
            <img src="${items[i].thumb}" alt="점검사진 ${i + 1}"><span class="pe-num">${i + 1}</span>
          </button>
          <button type="button" class="btn sm danger-line pe-del" data-rm="${i}">삭제</button>
          <div class="pe-fields">
            <input name="pcap" data-i="${i}" placeholder="사진 설명 (예: 소선 단선 부위)" value="${esc(p.caption)}">
            <input name="pplace" data-i="${i}" placeholder="촬영 위치 (예: 2호기 권상부)" value="${esc(p.place)}">
          </div>
        </div>`).join('');
    };
    renderPhotos();

    form.addEventListener('change', async e => {
      const inp = e.target;
      if (!inp.matches('input[type=file][data-photo]') || !inp.files.length) return;
      const files = Array.from(inp.files);
      inp.value = '';
      const hint = $('#photo-hint', el);
      const done = await Img.compressAll(files, (i, n) => { hint.textContent = `사진 처리 중… (${i}/${n})`; });
      const base = Date.now();
      done.forEach((c, i) => photos.push({
        id: Util.uid(), kind: '점검', caption: '', place: '', blob: c.blob, thumb: c.thumb, order: base + i, createdAt: new Date().toISOString(), _new: true,
      }));
      App.dirty = true;
      renderPhotos();
      if (done.length) App.toast(`사진 ${done.length}장을 추가했습니다.`);
    });

    form.addEventListener('click', async e => {
      const rm = e.target.closest('[data-rm]');
      if (!rm) return;
      const i = +rm.dataset.rm;
      if (!await App.confirm(`사진 ${i + 1}을(를) 삭제할까요?\n저장 버튼을 눌러야 최종 반영됩니다.`, { title: '사진 삭제', ok: '삭제', danger: true })) return;
      const [p] = photos.splice(i, 1);
      if (!p._new) removed.push(p.id);
      App.dirty = true;
      renderPhotos();
    });

    form.addEventListener('input', e => {
      App.dirty = true;
      const t = e.target;
      if (t.name === 'pcap') photos[+t.dataset.i].caption = t.value;
      if (t.name === 'pplace') photos[+t.dataset.i].place = t.value;
      const f = t.closest('.field');
      if (f && f.classList.contains('invalid') && t.value) { f.classList.remove('invalid'); const m = $('.err-msg', f); if (m) m.remove(); }
    });
    form.addEventListener('change', e => {
      const t = e.target;
      if (t.name === 'result') { $('#result-choices', el).classList.remove('invalid'); syncResult(); }
      if (t.name === 'doneDate' && t.value) F.actionStatus.value = '개선 완료';
      if (t.name === 'actionStatus') {
        if (t.value === '개선 완료' && !F.doneDate.value) F.doneDate.value = S.today();
        if (t.value !== '개선 완료') F.doneDate.value = '';
      }
    });

    /* ---- 저장 ---- */
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const data = {};
      ['date', 'dept', 'inspector', 'location', 'target', 'items', 'hazards', 'notes', 'actionPlan', 'assignee', 'dueDate', 'doneDate', 'actionStatus']
        .forEach(k => { data[k] = (F[k].value || '').trim(); });
      data.result = currentResult();

      // 필수 항목 검사
      $$('.field.invalid', form).forEach(f => { f.classList.remove('invalid'); const m = $('.err-msg', f); if (m) m.remove(); });
      $('#result-choices', el).classList.remove('invalid');
      const req = { ...REQUIRED, ...((data.result === '개선 필요' || data.result === '개선 미흡') ? ACTION_REQUIRED : {}) };
      const missing = Object.keys(req).filter(k => !data[k]);
      if (data.dueDate && data.date && data.dueDate < data.date) missing.push('dueDate<');
      if (data.doneDate && data.date && data.doneDate < data.date) missing.push('doneDate<');
      if (missing.length) {
        let first = null;
        missing.forEach(k => {
          const key = k.replace('<', '');
          const msg = k.endsWith('<') ? '점검일자 이후 날짜를 입력하세요.' : '필수 입력 항목입니다.';
          if (key === 'result') { $('#result-choices', el).classList.add('invalid'); first = first || $('#result-choices', el); return; }
          const f = F[key].closest('.field');
          f.classList.add('invalid');
          f.insertAdjacentHTML('beforeend', `<span class="err-msg">${msg}</span>`);
          first = first || F[key];
        });
        const names = missing.map(k => k.endsWith('<') ? '날짜 순서' : req[k]);
        App.toast(`필수 항목이 누락되었습니다: ${[...new Set(names)].join(', ')}`, 'err');
        first.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (first.focus) setTimeout(() => first.focus({ preventScroll: true }), 300);
        return;
      }

      // 진행상태 정리
      if (data.doneDate || data.result === '개선 완료') data.actionStatus = '개선 완료';
      if (data.actionStatus === '개선 완료' && !data.doneDate && data.result !== '양호') data.doneDate = S.today();

      const ok = await App.confirm(editing
        ? '수정한 내용을 저장하시겠습니까?'
        : `점검결과를 등록하시겠습니까?\n\n· 점검결과: ${data.result}\n· 사진: ${photos.length}장`, { title: editing ? '수정 확인' : '등록 확인', ok: editing ? '저장' : '등록' });
      if (!ok) return;

      const now = new Date().toISOString();
      const out = { ...rec, ...data, updatedAt: now };
      if (!editing) { out.id = Util.uid(); out.createdAt = now; }
      if (data.result === '개선 필요' || data.result === '개선 미흡') out.originalResult = data.result;
      else if (data.result === '양호') delete out.originalResult;

      const toSave = photos.map((p, i) => {
        const { _new, _src, _thumb, ...clean } = p;
        return { ...clean, inspectionId: out.id, order: i };
      });
      try {
        await DB.saveInspection(out, toSave, removed);
      } catch (err) {
        console.error(err);
        App.toast('저장에 실패했습니다: ' + (err.message || err) + ' (저장공간이 부족할 수 있습니다)', 'err');
        return;
      }
      Util.lsSet('lastInput', { dept: data.dept, inspector: data.inspector });
      App.dirty = false;
      App.toast(editing ? '수정 내용을 저장했습니다.' : '점검결과를 등록했습니다.');
      App.go('#/detail?id=' + encodeURIComponent(out.id));
    });
  };
})();
