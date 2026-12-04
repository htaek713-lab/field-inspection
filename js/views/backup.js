'use strict';
/* 6. 데이터 백업 및 복원 */
(() => {
  const FORMAT = 'jungbi-safety-inspection-backup';

  async function makeBackup() {
    const inspections = await DB.all();
    const photos = await DB.allPhotos();
    const outPhotos = [];
    for (const p of photos) {
      const { blob, thumb, ...meta } = p;
      outPhotos.push({ ...meta, blob: await Img.blobToDataURL(blob), thumb: await Img.blobToDataURL(thumb) });
    }
    return {
      format: FORMAT, version: 1, app: '정비안전팀 현장점검 관리시스템',
      exportedAt: new Date().toISOString(), counts: { inspections: inspections.length, photos: photos.length },
      inspections, photos: outPhotos, accidents: await DB.accidents(),
    };
  }

  /* 예시 데이터 (사진은 캔버스로 생성) */
  function samplePhoto(text, color) {
    const c = document.createElement('canvas');
    c.width = 800; c.height = 600;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 800, 600);
    grd.addColorStop(0, color); grd.addColorStop(1, '#1f2a36');
    g.fillStyle = grd; g.fillRect(0, 0, 800, 600);
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2;
    for (let i = -600; i < 800; i += 40) { g.beginPath(); g.moveTo(i, 600); g.lineTo(i + 600, 0); g.stroke(); }
    g.fillStyle = '#fff'; g.font = 'bold 44px "Malgun Gothic", sans-serif'; g.textAlign = 'center';
    g.fillText(text, 400, 290);
    g.font = '26px "Malgun Gothic", sans-serif'; g.fillText('예시 사진', 400, 340);
    return new Promise(res => c.toBlob(res, 'image/jpeg', 0.7));
  }

  async function makeSamples() {
    const t = S.today();
    const d = n => Util.addDays(t, n);
    const base = [
      ['정비1팀', '김안전', '1공장 프레스동', '프레스 #3 금형 교체작업', '양수조작식 방호장치 작동 상태, 금형 고정볼트 체결 상태 점검', '', '', '양호', '', '', '', '', '미조치'],
      ['정비1팀', '김안전', '2공장 크레인동', '천장크레인(10t) 와이어로프 점검', '와이어로프 마모·소선 단선, 훅 해지장치 상태 점검', '와이어로프 소선 단선 3개소', '작업 중지 후 점검 실시', '개선 미흡', '와이어로프 전량 교체 및 정기점검 주기 단축', '박정비', d(-12), '', '개선 진행 중'],
      ['전기정비팀', '이전기', '유틸리티동 수배전반', '수배전반 정기점검', '분전반 접지 상태, 차단기 작동, 열화상 점검', '분전반 문 개방 상태 방치, 접지선 이탈', '', '개선 필요', '분전반 시건장치 설치 및 접지선 재체결', '최전기', d(10), '', '미조치'],
      ['설비보전팀', '정보전', '3공장 용접라인', '로봇 용접셀 안전펜스 점검', '안전펜스 인터록, 비상정지 스위치 작동 확인', '인터록 스위치 바이패스 흔적', '', '개선 필요', '인터록 스위치 교체 및 바이패스 금지 교육', '한설비', d(-5), '', '미조치'],
      ['정비2팀', '오현장', '자재창고', '지게차 운행 통로 점검', '통로 폭, 적재 높이, 바닥 표시 상태 점검', '적재물 통로 침범', '', '개선 완료', '적재 위치 재지정 및 바닥 라인 도색', '오현장', d(-30), d(-25), '개선 완료'],
      ['정비2팀', '오현장', '2공장 도장라인', '도장부스 국소배기장치 점검', '후드 제어풍속 측정, 덕트 손상 여부', '제어풍속 기준 미달(0.3m/s)', '필터 오염 심함', '개선 미흡', '필터 교체 및 송풍기 벨트 교체', '윤배기', d(-3), '', '미조치'],
      ['정비1팀', '김안전', '1공장 프레스동', '컨베이어 벨트 방호덮개 점검', '구동부 방호덮개, 비상정지 로프 점검', '', '', '양호', '', '', '', '', '미조치'],
      ['전기정비팀', '이전기', '3공장 용접라인', '이동식 전기기구 누전차단기 점검', '누전차단기 테스트 버튼 작동, 피복 손상', '전선 피복 손상 2개소', '', '개선 완료', '손상 전선 교체', '최전기', d(-50), d(-46), '개선 완료'],
      ['설비보전팀', '정보전', '유틸리티동 보일러실', '보일러 안전밸브 점검', '안전밸브 작동시험, 압력계 교정 여부', '압력계 교정기한 경과', '', '개선 필요', '압력계 교정 의뢰', '한설비', d(20), '', '개선 진행 중'],
      ['정비1팀', '박정비', '2공장 크레인동', '고소작업대 작업 점검', '안전대 체결, 아웃트리거 설치, 작업계획서', '', '', '양호', '', '', '', '', '미조치'],
      ['정비2팀', '윤배기', '자재창고', '랙(Rack) 적재 하중 점검', '랙 변형, 하중 표지 부착 여부', '하중 표지 미부착', '', '개선 필요', '하중 표지판 부착', '오현장', d(-1), d(0), '개선 완료'],
      ['설비보전팀', '한설비', '3공장 용접라인', '용접 흄 집진기 점검', '집진기 필터 차압, 덕트 연결 상태', '', '', '양호', '', '', '', '', '미조치'],
    ];
    const months = [-150, -120, -95, -70, -60, -45, -33, -50, -20, -12, -8, -2];
    const recs = [], photos = [];
    for (let i = 0; i < base.length; i++) {
      const [dept, inspector, location, target, items, hazards, notes, result, actionPlan, assignee, dueDate, doneDate, actionStatus] = base[i];
      const date = d(months[i]);
      const ts = new Date(Date.now() - (base.length - i) * 60000).toISOString();
      const rec = { id: Util.uid() + i, date, dept, inspector, location, target, items, hazards, notes, result, actionPlan, assignee,
        dueDate: dueDate && dueDate < date ? Util.addDays(date, 7) : dueDate, doneDate: doneDate && doneDate < date ? Util.addDays(date, 5) : doneDate,
        actionStatus, createdAt: ts, updatedAt: ts, sample: true };
      if (result === '개선 완료') rec.originalResult = i % 2 ? '개선 미흡' : '개선 필요';
      if (result === '개선 필요' || result === '개선 미흡') rec.originalResult = result;
      if (rec.doneDate && rec.result !== '개선 완료') rec.actionStatus = '개선 완료';
      recs.push(rec);
      const color = { '양호': '#1e8e3e', '개선 필요': '#e06a00', '개선 미흡': '#d0281b', '개선 완료': '#1a6fd6' }[result];
      const n = i % 3 === 0 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const b = await samplePhoto(`${location}`, color);
        photos.push({ id: Util.uid() + 'p' + i + k, inspectionId: rec.id, kind: '점검', caption: k ? '세부 확인 부위' : '점검 현장 전경', place: location, blob: b, thumb: b, order: k, createdAt: ts });
      }
      if (rec.actionStatus === '개선 완료' || result === '개선 완료') {
        const b = await samplePhoto('개선 후 — ' + location, '#1a6fd6');
        photos.push({ id: Util.uid() + 'a' + i, inspectionId: rec.id, kind: '개선후', caption: '개선 후', place: location, blob: b, thumb: b, order: 9, createdAt: ts });
      }
    }
    return { recs, photos };
  }

  App.views.backup = async el => {
    const all = await DB.all();
    const counts = await DB.photoCounts();
    const photoN = Object.values(counts).reduce((a, b) => a + b, 0);
    let est = null, persisted = null;
    try { est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null; } catch (e) { /* 무시 */ }
    try { persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch (e) { /* 무시 */ }
    const lastBackup = Util.lsGet('lastBackup');
    const server = DB.mode === 'server';

    el.innerHTML = `
      <div class="page-head"><div><h2>데이터 백업 및 복원</h2><p class="sub">${server
        ? '공유 서버에 저장된 모든 점검정보와 사진을 백업하거나 복원합니다. 복원·삭제는 동료 모두에게 반영됩니다.'
        : '모든 점검정보와 사진은 이 기기의 브라우저 내부(IndexedDB)에 저장됩니다. 정기적으로 백업 파일을 보관하세요.'}</p></div></div>

      ${server
        ? `<div class="alert info">${icon('db', 22)}<span><b>공유 서버 사용 중</b> — 접속 주소 <b>${esc(location.host)}</b> · 데이터는 서버 PC의 <b>data</b> 폴더에 저장됩니다.</span><a class="go" href="share.html">동료 초대·QR코드</a></div>`
        : `<div class="alert info">${icon('db', 22)}<span><b>이 기기에만 저장 중</b> — 동료와 함께 쓰려면 서버 PC에서 <b>서버시작.bat</b>을 실행하고 표시된 주소로 접속하세요. 기존 데이터는 여기서 백업한 뒤 서버 주소에서 복원하면 옮겨집니다.</span><a class="go" href="share.html">공유 방법 보기</a></div>`}

      <div class="bk-stats">
        <div><b>${all.length}건</b><span>점검결과</span></div>
        <div><b>${photoN}장</b><span>저장된 사진</span></div>
        ${server
          ? `<div><b style="color:var(--good)">공유 서버</b><span>저장 위치 · ${esc(location.host)}</span></div>`
          : `<div><b>${est ? Util.fmtBytes(est.usage) : '-'}</b><span>사용 중 저장공간${est && est.quota ? ` / ${Util.fmtBytes(est.quota)}` : ''}</span></div>`}
        <div><b>${lastBackup ? esc(lastBackup.slice(0, 10)) : '없음'}</b><span>마지막 백업</span></div>
      </div>

      <div class="bk-grid">
        <section class="card bk-card">
          <h3>${icon('download')} 전체 백업</h3>
          <p>점검정보와 사진 전체를 하나의 백업 파일(.json)로 내려받습니다. 다른 기기·브라우저로 옮길 때도 사용합니다.</p>
          <button type="button" class="btn primary big" id="bk-make">백업 파일 내려받기</button>
        </section>

        <section class="card bk-card">
          <h3>${icon('upload')} 복원</h3>
          <div class="radio-row">
            <label><input type="radio" name="mode" value="merge" checked><span><b>병합</b><small>기존 데이터 유지 + 백업 내용 추가 (같은 항목은 백업 내용으로 갱신)</small></span></label>
            <label><input type="radio" name="mode" value="replace"><span><b>덮어쓰기</b><small>기존 데이터를 모두 지우고 백업 내용으로 교체</small></span></label>
          </div>
          <label class="btn big">백업 파일 선택 후 복원<input type="file" id="bk-file" accept=".json,application/json" hidden></label>
        </section>

        <section class="card bk-card">
          <h3>${icon('upload')} 엑셀 파일 일괄 등록</h3>
          <p>엑셀(.xlsx)·CSV로 작성한 점검결과를 첨부하면 자동으로 인식해 한 번에 등록합니다.</p>
          <a class="btn big" href="#/import">엑셀 일괄 등록 화면으로</a>
        </section>

        ${server ? `<section class="card bk-card">
          <h3>${icon('db')} 공유 서버 안내</h3>
          <p>점검결과·사진·산업재해 정보가 서버 PC의 <b>data</b> 폴더에 저장되며, 같은 사내망의 동료가 모두 같은 데이터를 봅니다.</p>
          <p class="hint">서버 PC가 켜져 있고 서버 창이 실행 중이어야 접속됩니다. data 폴더를 주기적으로 복사해 두거나 위의 백업 파일을 보관하세요.</p>
        </section>` : ''}
        <section class="card bk-card"${server ? ' hidden' : ''}>
          <h3>${icon('db')} 저장공간 안내</h3>
          <p>영구 저장: <b>${persisted == null ? '확인 불가' : persisted ? '허용됨 (브라우저가 임의로 삭제하지 않음)' : '미허용 (저장공간 부족 시 삭제될 수 있음)'}</b></p>
          <p class="hint">사진은 긴 변 ${Img.MAX}px·JPEG로 자동 압축되어 저장됩니다.<br>
            브라우저 내부 저장은 현재 기기·브라우저에만 보관되며, 브라우저 방문기록(사이트 데이터)을 삭제하면 함께 지워집니다.
            동료와 함께 쓰려면 서버시작.bat으로 공유 서버를 실행하세요.</p>
          ${persisted === false ? '<button type="button" class="btn" id="bk-persist">영구 저장 다시 요청</button>' : ''}
        </section>

        <section class="card bk-card">
          <h3>예시 데이터</h3>
          <p>기능을 미리 살펴볼 수 있도록 예시 점검결과 12건(사진 포함)을 추가합니다.</p>
          <button type="button" class="btn" id="bk-sample">예시 데이터 넣기</button>
          ${all.some(r => r.sample) ? '<button type="button" class="btn danger-line" id="bk-sample-del" style="margin-left:6px">예시 데이터만 삭제</button>' : ''}
        </section>

        <section class="card bk-card danger-zone">
          <h3>전체 데이터 삭제</h3>
          <p>이 기기에 저장된 모든 점검결과와 사진을 삭제합니다. 삭제 전에 반드시 백업하세요.</p>
          <button type="button" class="btn danger-line" id="bk-clear">${icon('trash', 18)} 전체 삭제</button>
        </section>
      </div>`;

    $('#bk-make', el).addEventListener('click', async e => {
      const b = e.currentTarget;
      b.disabled = true; b.textContent = '백업 파일 만드는 중…';
      try {
        const data = await makeBackup();
        Util.download(JSON.stringify(data), `현장점검_백업_${Util.stamp()}.json`, 'application/json');
        Util.lsSet('lastBackup', new Date().toISOString());
        App.toast(`백업 완료: 점검결과 ${data.counts.inspections}건, 사진 ${data.counts.photos}장`);
      } catch (err) {
        App.toast('백업에 실패했습니다: ' + (err.message || err), 'err');
      }
      b.disabled = false; b.textContent = '백업 파일 내려받기';
    });

    $('#bk-file', el).addEventListener('change', async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      let data;
      try { data = JSON.parse(await file.text()); } catch (err) { App.toast('백업 파일을 읽을 수 없습니다. (JSON 형식 아님)', 'err'); return; }
      if (!data || data.format !== FORMAT || !Array.isArray(data.inspections)) { App.toast('이 앱의 백업 파일이 아닙니다.', 'err'); return; }
      const mode = ($('input[name=mode]:checked', el) || {}).value || 'merge';
      const photos = Array.isArray(data.photos) ? data.photos : [];
      const ok = await App.confirm(
        `백업 일시: ${Util.fmtDT(data.exportedAt)}\n점검결과 ${data.inspections.length}건, 사진 ${photos.length}장\n\n` +
        (mode === 'replace' ? '현재 데이터를 모두 지우고 백업 내용으로 교체합니다.' : '현재 데이터에 백업 내용을 병합합니다.') + '\n복원하시겠습니까?',
        { title: '데이터 복원', ok: '복원', danger: mode === 'replace' });
      if (!ok) return;
      try {
        const ph = photos.map(p => ({ ...p, blob: Img.dataURLToBlob(p.blob), thumb: Img.dataURLToBlob(p.thumb) || Img.dataURLToBlob(p.blob) }))
          .filter(p => p.blob && p.inspectionId);
        if (mode === 'replace') { await DB.clear(); await DB.clearAccidents(); }
        await DB.bulkPut(data.inspections.filter(r => r && r.id), ph);
        if (Array.isArray(data.accidents)) await DB.putAccidents(data.accidents.filter(a => a && a.id));
        Accidents.load();
        App.toast(`복원 완료: 점검결과 ${data.inspections.length}건, 사진 ${ph.length}장`);
        App.render();
      } catch (err) {
        console.error(err);
        App.toast('복원에 실패했습니다: ' + (err.message || err), 'err');
      }
    });

    const persistBtn = $('#bk-persist', el);
    if (persistBtn) persistBtn.addEventListener('click', async () => {
      const ok = await navigator.storage.persist().catch(() => false);
      App.toast(ok ? '영구 저장이 허용되었습니다.' : '브라우저가 영구 저장을 허용하지 않았습니다. 정기적으로 백업하세요.', ok ? 'ok' : 'warn');
      App.render();
    });

    $('#bk-sample', el).addEventListener('click', async () => {
      if (!await App.confirm('예시 점검결과 12건(사진 포함)을 추가하시겠습니까?', { title: '예시 데이터', ok: '추가' })) return;
      const { recs, photos } = await makeSamples();
      await DB.bulkPut(recs, photos);
      App.toast('예시 데이터를 추가했습니다.');
      App.go('#/dashboard');
    });
    const sdel = $('#bk-sample-del', el);
    if (sdel) sdel.addEventListener('click', async () => {
      const samples = all.filter(r => r.sample);
      if (!await App.confirm(`예시 데이터 ${samples.length}건을 삭제하시겠습니까?`, { title: '예시 데이터 삭제', ok: '삭제', danger: true })) return;
      for (const r of samples) await DB.remove(r.id);
      App.toast('예시 데이터를 삭제했습니다.');
      App.render();
    });

    $('#bk-clear', el).addEventListener('click', async () => {
      if (!await App.confirm(`점검결과 ${all.length}건과 사진 ${photoN}장을 모두 삭제합니다.\n삭제 후에는 백업 파일 없이 복구할 수 없습니다.`, { title: '전체 데이터 삭제', ok: '전체 삭제', danger: true })) return;
      if (!await App.confirm('정말 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.', { title: '최종 확인', ok: '삭제', danger: true })) return;
      await DB.clear();
      await DB.clearAccidents();
      Accidents.load();
      App.toast('전체 데이터를 삭제했습니다.');
      App.render();
    });
  };
})();
