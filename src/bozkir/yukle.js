// Dosya alma, açma, doku üretme ve kapatınca geri verme. İptal edilince bekleyen her şey hemen düşer.
import * as THREE from 'three';
export function yukleyici({ kok = new URL('./veri/', import.meta.url).href, al, sinyal }) {
  const iptal = new AbortController(), dokular = new Set();
  const dus = () => iptal.abort(); if (sinyal?.aborted) dus(); else sinyal?.addEventListener('abort', dus, { once: true });
  const kontrol = () => { if (iptal.signal.aborted) throw new DOMException('iptal', 'AbortError'); };
  const yaris = s => new Promise((tamam, hata) => { const h = () => hata(new DOMException('iptal', 'AbortError')); if (iptal.signal.aborted) return h(); iptal.signal.addEventListener('abort', h, { once: true }); Promise.resolve(s).then(tamam, hata).finally(() => iptal.signal.removeEventListener('abort', h)); });
  const getir = async adres => { const c = await fetch(adres, { signal: iptal.signal }); if (!c.ok) throw new Error(adres + ' ' + c.status); return c.arrayBuffer(); };
  const oku = p => yaris((async () => {
    if (!al) return getir(new URL(p, new URL(kok, location.href)));
    const v = await al(p);
    if (v?.ok === false) throw new Error(p + ' ' + v.status);
    return v instanceof ArrayBuffer ? v : ArrayBuffer.isView(v) ? v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) : typeof v === 'string' || v instanceof URL ? getir(v) : v.arrayBuffer();
  })());
  const ac = async b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  // [u32 başlık boyu][json][gzip blok][ekler]
  const paket = async p => { const b = await api.oku(p), n = new DataView(b).getUint32(0, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), v = new Uint8Array(await ac(new Uint8Array(b, 4 + n, j.z))); kontrol(); return { j, v, ek: new Uint8Array(b, 4 + n + j.z) }; };
  // cevir: TextureLoader'ın flipY'si. ImageBitmap'te three çevirmez, çözerken çevrilir.
  const doku = async (bayt, cevir) => {
    const bmp = await createImageBitmap(new Blob([bayt], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: cevir ? 'flipY' : 'none' });
    if (iptal.signal.aborted) { bmp.close(); kontrol(); }
    const t = new THREE.Texture(bmp); t.flipY = false; t.needsUpdate = true; dokular.add(t); return t;
  };
  const api = {
    iptal, kontrol, oku, ac, paket, doku, dokular,
    dokuAl: async p => doku(await api.oku(p), true),
    // ana iş parçacığına soluk aldırır
    nefes: async () => { await new Promise(r => { const k = new MessageChannel(); k.port1.onmessage = () => { k.port1.close(); r(); }; k.port2.postMessage(0); }); kontrol(); },
    birak() { dus(); sinyal?.removeEventListener('abort', dus); for (const t of dokular) { t.dispose(); t.image?.close?.(); } dokular.clear(); },
  };
  return api;
}
// alt baytlar, ardından üst baytlar; her satır kendi içinde farklarının toplamı (zigzag)
export function fark16(v, o, satir, boy) {
  const n = satir * boy, C = new Uint16Array(n);
  for (let r = 0, i = 0; r < satir; r++) for (let k = 0, t = 0; k < boy; k++, i++) { const z = v[o + i] | v[o + n + i] << 8; t = (t + ((z >>> 1) ^ -(z & 1))) & 0xffff; C[i] = t; }
  return C;
}
