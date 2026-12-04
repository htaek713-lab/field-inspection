'use strict';
/* 엑셀(.xlsx)·CSV 읽기/쓰기 — 외부 라이브러리 없이 동작 */
const Excel = (() => {
  /* ---------- ZIP 읽기 ---------- */
  async function inflate(bytes, method) {
    if (method === 0) return bytes;
    if (method !== 8) throw new Error('지원하지 않는 압축 형식입니다.');
    if (typeof DecompressionStream === 'undefined') throw new Error('이 브라우저는 엑셀 파일 읽기를 지원하지 않습니다. 최신 Chrome·Edge·Safari를 사용하거나 CSV로 저장해 첨부하세요.');
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function unzip(buf) {
    const u8 = new Uint8Array(buf);
    const dv = new DataView(buf);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('엑셀(.xlsx) 파일 형식이 아닙니다.');
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const files = {};
    const dec = new TextDecoder();
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true);
      const csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      const lnlen = dv.getUint16(off + 26, true), lelen = dv.getUint16(off + 28, true);
      const start = off + 30 + lnlen + lelen;
      files[name] = { method, data: u8.subarray(start, start + csize) };
      p += 46 + nlen + elen + clen;
    }
    return {
      has: name => !!files[name],
      text: async name => (files[name] ? new TextDecoder().decode(await inflate(files[name].data, files[name].method)) : null),
    };
  }

  const xml = s => new DOMParser().parseFromString(s, 'application/xml');
  const tags = (node, name) => Array.from(node.getElementsByTagNameNS('*', name));
  const colIndex = ref => {
    const letters = (ref.match(/^[A-Z]+/i) || ['A'])[0].toUpperCase();
    let n = 0;
    for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  };

  /** .xlsx 첫 번째 시트 → 2차원 배열(문자열) */
  async function readXlsx(buf) {
    const zip = await unzip(buf);
    // 공유 문자열
    const shared = [];
    const ss = await zip.text('xl/sharedStrings.xml');
    if (ss) {
      tags(xml(ss), 'si').forEach(si => {
        const t = tags(si, 't')
          .filter(x => { let n = x.parentNode; while (n && n !== si) { if (n.localName === 'rPh') return false; n = n.parentNode; } return true; });
        shared.push(t.map(x => x.textContent).join(''));
      });
    }
    // 첫 번째 시트 경로
    let sheetPath = 'xl/worksheets/sheet1.xml';
    const wb = await zip.text('xl/workbook.xml');
    const rels = await zip.text('xl/_rels/workbook.xml.rels');
    if (wb && rels) {
      const first = tags(xml(wb), 'sheet')[0];
      const rid = first && (first.getAttribute('r:id') || first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
      const rel = tags(xml(rels), 'Relationship').find(r => r.getAttribute('Id') === rid);
      if (rel) {
        const target = rel.getAttribute('Target').replace(/^\//, '');
        sheetPath = target.startsWith('xl/') ? target : 'xl/' + target;
      }
    }
    const sheet = await zip.text(sheetPath);
    if (!sheet) throw new Error('엑셀 시트를 찾을 수 없습니다.');
    const rows = [];
    tags(xml(sheet), 'row').forEach(rowEl => {
      const rIdx = (+rowEl.getAttribute('r') || rows.length + 1) - 1;
      const row = [];
      tags(rowEl, 'c').forEach((c, i) => {
        const ref = c.getAttribute('r');
        const ci = ref ? colIndex(ref) : i;
        const t = c.getAttribute('t');
        let v = '';
        if (t === 'inlineStr') v = tags(c, 't').map(x => x.textContent).join('');
        else {
          const vEl = tags(c, 'v')[0];
          v = vEl ? vEl.textContent : '';
          if (t === 's') v = shared[+v] ?? '';
          else if (t === 'b') v = v === '1' ? 'TRUE' : 'FALSE';
        }
        row[ci] = v;
      });
      rows[rIdx] = Array.from(row, x => x ?? '');
    });
    return Array.from(rows, r => r || []);
  }

  /** CSV 텍스트 → 2차원 배열 */
  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const delim = (text.split('\n')[0].match(/\t/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? '\t' : ',';
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  async function decodeText(buf) {
    const u8 = new Uint8Array(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); }
    catch (e) { return new TextDecoder('euc-kr').decode(u8); } // 엑셀 기본 CSV(CP949)
  }

  /** 파일 → 2차원 배열 */
  async function readFile(file) {
    const buf = await file.arrayBuffer();
    const head = new Uint8Array(buf.slice(0, 4));
    if (head[0] === 0x50 && head[1] === 0x4b) return readXlsx(buf); // PK → xlsx
    if (head[0] === 0xd0 && head[1] === 0xcf) throw new Error('구 엑셀 형식(.xls)은 지원하지 않습니다. 엑셀에서 “다른 이름으로 저장 → Excel 통합 문서(.xlsx)”로 저장 후 첨부하세요.');
    return parseCSV(await decodeText(buf));
  }

  /* ---------- .xlsx 쓰기 (무압축 ZIP) ---------- */
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  const crc32 = u8 => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

  function zip(entries) {
    const enc = new TextEncoder();
    const parts = [], central = [];
    let offset = 0;
    entries.forEach(([name, content]) => {
      const nb = enc.encode(name), data = enc.encode(content), crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, nb.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), nb, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
      ch.setUint16(28, nb.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), nb);
      offset += 30 + nb.length + data.length;
    });
    const csize = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  const x = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const colName = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };

  function sheetXML(rows, widths = []) {
    const cols = widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    const body = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
      if (v === '' || v == null) return '';
      const style = ri === 0 ? ' s="1"' : ' s="2"';
      return typeof v === 'number'
        ? `<c r="${colName(ci)}${ri + 1}"${style}><v>${v}</v></c>`
        : `<c r="${colName(ci)}${ri + 1}" t="inlineStr"${style}><is><t xml:space="preserve">${x(v)}</t></is></c>`;
    }).join('')}</row>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${body}</sheetData></worksheet>`;
  }

  /** sheets: [{name, rows, widths}] → xlsx Blob */
  function writeXlsx(sheets) {
    const ns = 'http://schemas.openxmlformats.org/';
    const entries = [
      ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ns}officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${ns}package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="${ns}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${ns}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="${ns}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="맑은 고딕"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3A5F"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFBFC7D1"/></left><right style="thin"><color rgb="FFBFC7D1"/></right><top style="thin"><color rgb="FFBFC7D1"/></top><bottom style="thin"><color rgb="FFBFC7D1"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>`],
      ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXML(s.rows, s.widths)]),
    ];
    return zip(entries);
  }

  return { readFile, readXlsx, parseCSV, writeXlsx };
})();

/* ---------- 점검결과 일괄 등록 규칙 ---------- */
const Importer = {
  FIELDS: [
    { key: 'date', label: '점검일자', req: true, alias: ['점검일자', '점검일', '일자', '날짜', '점검날짜'], width: 13, ex: '2026-12-01' },
    { key: 'dept', label: '점검부서', req: true, alias: ['점검부서', '부서', '부서명'], width: 14, ex: '정비1팀' },
    { key: 'inspector', label: '점검자', req: true, alias: ['점검자', '점검자명', '점검인'], width: 11, ex: '홍길동' },
    { key: 'location', label: '점검장소', req: true, alias: ['점검장소', '장소', '위치', '점검위치'], width: 18, ex: '2공장 프레스동' },
    { key: 'target', label: '대상 설비 및 작업명', req: true, alias: ['대상설비및작업명', '대상설비', '설비명', '작업명', '대상설비작업명', '설비및작업명', '대상'], width: 26, ex: '천장크레인 와이어로프 점검' },
    { key: 'items', label: '점검 항목 및 세부 점검내용', req: true, alias: ['점검항목및세부점검내용', '점검내용', '점검항목', '세부점검내용', '점검항목및내용'], width: 36, ex: '와이어로프 마모·소선 단선 여부, 훅 해지장치 상태 점검' },
    { key: 'hazards', label: '발견된 위험요인', alias: ['발견된위험요인', '위험요인', '유해위험요인'], width: 28, ex: '소선 단선 3개소 발견' },
    { key: 'notes', label: '현장 상황 및 특이사항', alias: ['현장상황및특이사항', '특이사항', '현장상황', '비고'], width: 26, ex: '' },
    { key: 'result', label: '점검결과', req: true, alias: ['점검결과', '결과', '판정'], width: 12, ex: '개선 필요' },
    { key: 'actionPlan', label: '개선조치 내용', alias: ['개선조치내용', '개선방안', '개선조치', '조치내용', '개선대책'], width: 30, ex: '와이어로프 교체' },
    { key: 'assignee', label: '개선 담당자', alias: ['개선담당자', '담당자', '조치담당자'], width: 12, ex: '김정비' },
    { key: 'dueDate', label: '개선 완료 예정일', alias: ['개선완료예정일', '완료예정일', '개선예정일', '예정일', '조치기한'], width: 15, ex: '2026-12-15' },
    { key: 'doneDate', label: '개선 완료일', alias: ['개선완료일', '완료일', '조치완료일'], width: 13, ex: '' },
    { key: 'actionStatus', label: '개선 진행상태', alias: ['개선진행상태', '진행상태', '조치상태'], width: 14, ex: '미조치' },
  ],

  norm: s => String(s ?? '').replace(/[\s·_\-()\[\]/.]/g, '').toLowerCase(),

  /** 머리글 행 찾기 + 열 매핑 */
  mapHeader(rows) {
    for (let h = 0; h < Math.min(rows.length, 10); h++) {
      const head = (rows[h] || []).map(this.norm);
      const map = {};
      this.FIELDS.forEach(f => {
        const aliases = f.alias.map(this.norm);
        let idx = head.findIndex(c => aliases.includes(c));
        if (idx < 0) idx = head.findIndex(c => c && aliases.some(a => a.length >= 3 && c.includes(a)));
        if (idx >= 0 && !Object.values(map).includes(idx)) map[f.key] = idx;
      });
      if (Object.keys(map).length >= 3 && map.result != null) return { headerRow: h, map };
    }
    return null;
  },

  toDate(v) {
    v = String(v ?? '').trim();
    if (!v) return '';
    if (/^\d+(\.\d+)?$/.test(v)) {
      const n = Number(v);
      if (n > 20000 && n < 80000) { // 엑셀 날짜 일련번호
        const d = new Date(Math.round((n - 25569) * 864e5));
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
      }
      if (/^\d{8}$/.test(v)) return `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}`;
    }
    const m = v.match(/^(\d{2,4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
    if (m) {
      const y = m[1].length === 2 ? '20' + m[1] : m[1];
      const mo = +m[2], d = +m[3];
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return 'INVALID';
  },

  toResult(v) {
    const n = this.norm(v);
    if (!n) return '';
    if (n.includes('미흡')) return '개선 미흡';
    if (n.includes('필요')) return '개선 필요';
    if (n.includes('완료')) return '개선 완료';
    if (n.includes('양호') || n === '적합' || n === 'o' || n === 'ok') return '양호';
    return 'INVALID';
  },

  toStatus(v) {
    const n = this.norm(v);
    if (!n) return '';
    if (n.includes('완료')) return '개선 완료';
    if (n.includes('진행') || n.includes('지연')) return '개선 진행 중';
    return '미조치';
  },

  /** 2차원 배열 → { records, errors, duplicates, map } */
  analyze(rows, existing) {
    const found = this.mapHeader(rows);
    if (!found) throw new Error('머리글(열 제목) 행을 찾지 못했습니다. 첫 행에 ‘점검일자, 점검부서, 점검자, 점검장소, 대상 설비 및 작업명, 점검내용, 점검결과’ 등의 열 제목이 있어야 합니다. 양식 파일을 내려받아 사용하세요.');
    const { headerRow, map } = found;
    const key = r => [r.date, r.location, r.target, r.items].map(this.norm).join('|');
    const exist = new Set(existing.map(key));
    const seen = new Set();
    const records = [], errors = [], duplicates = [];
    const now = Date.now();
    let skippedExample = 0;

    for (let i = headerRow + 1; i < rows.length; i++) {
      const row = rows[i] || [];
      if (!row.some(c => String(c ?? '').trim())) continue;
      const r = {};
      this.FIELDS.forEach(f => { r[f.key] = map[f.key] != null ? String(row[map[f.key]] ?? '').trim() : ''; });
      // 양식의 예시 행은 건너뜀
      if (this.FIELDS.every(f => map[f.key] == null || r[f.key] === f.ex)) { skippedExample++; continue; }
      const problems = [];
      ['date', 'dueDate', 'doneDate'].forEach(k => {
        const d = this.toDate(r[k]);
        if (d === 'INVALID') { problems.push(`${this.FIELDS.find(f => f.key === k).label} 형식 오류(${r[k]})`); r[k] = ''; }
        else r[k] = d;
      });
      const res = this.toResult(r.result);
      if (res === 'INVALID') problems.push(`점검결과 값 오류(${r.result}) — 양호/개선 필요/개선 미흡/개선 완료 중 하나`);
      r.result = res === 'INVALID' ? '' : res;
      r.actionStatus = this.toStatus(r.actionStatus) || '미조치';

      const missing = this.FIELDS.filter(f => f.req && !r[f.key]).map(f => f.label);
      if (r.result === '개선 필요' || r.result === '개선 미흡') {
        if (!r.assignee) missing.push('개선 담당자');
        if (!r.dueDate) missing.push('개선 완료 예정일');
      }
      if (missing.length) problems.push('필수 누락: ' + missing.join(', '));
      if (problems.length) { errors.push({ row: i + 1, target: r.target || r.location || '', problems }); continue; }

      if (r.doneDate || r.result === '개선 완료') r.actionStatus = '개선 완료';
      if (r.actionStatus === '개선 완료' && !r.doneDate && r.result !== '양호') r.doneDate = r.date;

      const k = key(r);
      if (exist.has(k) || seen.has(k)) { duplicates.push({ row: i + 1, target: r.target }); continue; }
      seen.add(k);

      const ts = new Date(now + records.length).toISOString();
      const rec = { ...r, id: Util.uid() + records.length, createdAt: ts, updatedAt: ts, source: 'excel' };
      if (r.result === '개선 필요' || r.result === '개선 미흡') rec.originalResult = r.result;
      records.push({ row: i + 1, rec });
    }
    const mapped = this.FIELDS.filter(f => map[f.key] != null).map(f => f.label);
    const unmapped = this.FIELDS.filter(f => map[f.key] == null).map(f => f.label);
    return { records, errors, duplicates, mapped, unmapped, skippedExample, headerRow: headerRow + 1 };
  },

  templateBlob() {
    const F = this.FIELDS;
    const guide = [
      ['항목', '필수', '입력 방법'],
      ...F.map(f => [f.label, f.req ? '필수' : (['assignee', 'dueDate'].includes(f.key) ? '개선 필요·미흡 시 필수' : '선택'), {
        date: '2026-12-01 형식 (2026.12.1, 엑셀 날짜도 가능)',
        result: '양호 / 개선 필요 / 개선 미흡 / 개선 완료 중 하나',
        actionStatus: '미조치 / 개선 진행 중 / 개선 완료 (비우면 미조치, 예정일 경과 시 자동 ‘개선 지연’)',
        dueDate: '날짜 형식', doneDate: '입력 시 개선 완료로 처리',
      }[f.key] || '자유 입력']),
      [], ['※ ‘점검결과 입력’ 시트의 2행부터 한 줄에 점검 1건씩 입력합니다. 예시 행은 지우고 사용하세요.'],
      ['※ 열 순서는 바꿔도 되며, 열 제목으로 자동 인식합니다. 사진은 등록 후 앱에서 첨부하세요.'],
    ];
    return Excel.writeXlsx([
      { name: '점검결과 입력', rows: [F.map(f => f.label), F.map(f => f.ex)], widths: F.map(f => f.width) },
      { name: '작성 안내', rows: guide, widths: [26, 22, 70] },
    ]);
  },
};
