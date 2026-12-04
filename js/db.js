'use strict';
/**
 * IndexedDB 저장 계층
 *  - inspections : 점검결과 (id 자동증가)
 *  - photos      : 점검사진 Blob + 설명/촬영위치/구분 (inspectionId 인덱스)
 */
const DB = (() => {
  const NAME = 'maint-safety-inspection';
  const VERSION = 1;
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('이 브라우저는 내부 데이터베이스(IndexedDB)를 지원하지 않습니다.'));
        return;
      }
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('inspections')) {
          const s = db.createObjectStore('inspections', { keyPath: 'id', autoIncrement: true });
          s.createIndex('date', 'date');
        }
        if (!db.objectStoreNames.contains('photos')) {
          const p = db.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
          p.createIndex('inspectionId', 'inspectionId');
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('다른 탭에서 데이터베이스를 사용 중입니다. 다른 탭을 닫고 새로고침하세요.'));
    });
    dbPromise.catch(() => { dbPromise = null; });
    return dbPromise;
  }

  const wrap = (req) => new Promise((res, rej) => {
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
  const done = (tx) => new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error || new Error('저장 작업이 취소되었습니다.'));
  });
  /** 저장용 복사본: 화면 전용 속성 제거, 신규 레코드는 id 제거 */
  function clean(o) {
    const c = { ...o };
    if (c.id == null) delete c.id;
    delete c.url;
    return c;
  }

  async function getAllInspections() {
    const db = await open();
    return wrap(db.transaction('inspections').objectStore('inspections').getAll());
  }
  async function getInspection(id) {
    const db = await open();
    return wrap(db.transaction('inspections').objectStore('inspections').get(Number(id)));
  }
  async function getPhotos(inspectionId) {
    const db = await open();
    const list = await wrap(db.transaction('photos').objectStore('photos').index('inspectionId').getAll(Number(inspectionId)));
    return list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id - b.id);
  }
  async function getAllPhotos() {
    const db = await open();
    return wrap(db.transaction('photos').objectStore('photos').getAll());
  }
  async function countPhotos() {
    const db = await open();
    return wrap(db.transaction('photos').objectStore('photos').count());
  }

  /**
   * 점검결과 + 사진을 하나의 트랜잭션으로 저장
   * @param rec       점검결과 레코드 (id 없으면 신규)
   * @param photoOps  { put: [사진...], del: [사진id...] }
   * @returns 저장된 점검결과 id
   */
  async function saveInspection(rec, photoOps = {}) {
    const db = await open();
    const tx = db.transaction(['inspections', 'photos'], 'readwrite');
    const is = tx.objectStore('inspections');
    const ps = tx.objectStore('photos');
    let id = rec.id;
    (photoOps.del || []).forEach((pid) => ps.delete(pid));
    const r = is.put(clean(rec));
    r.onsuccess = () => {
      id = r.result;
      (photoOps.put || []).forEach((p, i) => ps.put({ ...clean(p), inspectionId: id, order: i }));
    };
    await done(tx);
    return id;
  }

  async function deleteInspection(id) {
    const db = await open();
    const tx = db.transaction(['inspections', 'photos'], 'readwrite');
    const ps = tx.objectStore('photos');
    tx.objectStore('inspections').delete(Number(id));
    const r = ps.index('inspectionId').getAllKeys(Number(id));
    r.onsuccess = () => r.result.forEach((k) => ps.delete(k));
    await done(tx);
  }

  async function clearAll() {
    const db = await open();
    const tx = db.transaction(['inspections', 'photos'], 'readwrite');
    tx.objectStore('inspections').clear();
    tx.objectStore('photos').clear();
    await done(tx);
  }

  /**
   * 백업 데이터 가져오기
   * @param mode 'replace' 전체 교체 | 'merge' 기존 데이터에 추가(새 번호 부여)
   */
  async function importData({ inspections, photos }, mode = 'replace') {
    const db = await open();
    const tx = db.transaction(['inspections', 'photos'], 'readwrite');
    const is = tx.objectStore('inspections');
    const ps = tx.objectStore('photos');
    if (mode === 'replace') {
      is.clear();
      ps.clear();
      inspections.forEach((r) => is.put(r));
      photos.forEach((p) => ps.put(p));
    } else {
      const byInspection = {};
      photos.forEach((p) => { (byInspection[p.inspectionId] ||= []).push(p); });
      inspections.forEach((r) => {
        const oldId = r.id;
        const copy = { ...r };
        delete copy.id;
        const req = is.add(copy);
        req.onsuccess = () => {
          (byInspection[oldId] || []).forEach((p) => {
            const pc = { ...p, inspectionId: req.result };
            delete pc.id;
            ps.add(pc);
          });
        };
      });
    }
    await done(tx);
  }

  return {
    open, getAllInspections, getInspection, getPhotos, getAllPhotos, countPhotos,
    saveInspection, deleteInspection, clearAll, importData,
  };
})();
