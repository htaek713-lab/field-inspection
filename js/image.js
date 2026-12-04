'use strict';
/* 사진 압축·썸네일·변환 */
const Img = {
  MAX: 1280,      // 저장용 긴 변(px)
  QUALITY: 0.75,
  THUMB: 320,

  load(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => { URL.revokeObjectURL(url); resolve(im); };
      im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('이미지를 읽을 수 없습니다: ' + (file.name || ''))); };
      im.src = url;
    });
  },

  draw(img, max, q) {
    const w0 = img.naturalWidth, h0 = img.naturalHeight;
    const s = Math.min(1, max / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * s)), h = Math.max(1, Math.round(h0 * s));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return new Promise((resolve, reject) =>
      c.toBlob(b => (b ? resolve(b) : reject(new Error('사진 압축에 실패했습니다.'))), 'image/jpeg', q));
  },

  /** 원본 파일 → { blob(최적화본), thumb } */
  async compress(file) {
    const img = await Img.load(file);
    const blob = await Img.draw(img, Img.MAX, Img.QUALITY);
    const thumb = await Img.draw(img, Img.THUMB, 0.7);
    return { blob, thumb };
  },

  /** 여러 파일을 순서대로 처리 (진행 콜백) */
  async compressAll(files, onProgress) {
    const out = [];
    const list = Array.from(files).filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|heic|heif|bmp)$/i.test(f.name));
    for (let i = 0; i < list.length; i++) {
      onProgress && onProgress(i + 1, list.length);
      try { out.push(await Img.compress(list[i])); }
      catch (e) { App.toast(e.message, 'err'); }
    }
    return out;
  },

  blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      if (!blob) { resolve(null); return; }
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(blob);
    });
  },

  dataURLToBlob(dataURL) {
    if (!dataURL) return null;
    const [head, data] = dataURL.split(',');
    const mime = (head.match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
    const bin = atob(data);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  },
};
