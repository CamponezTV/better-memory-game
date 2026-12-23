const Texto = (() => {
  const COR_ETIQUETA = [40, 36, 58];
  let motor = null;

  function iniciar() {
    if (!motor) {
      motor = (async () => {
        const w = await Tesseract.createWorker(['por', 'eng'], 1, {
          workerPath: 'lib/worker.min.js',
          corePath: 'lib/tesseract-core-simd-lstm.wasm.js',
          langPath: 'lib',
          workerBlobURL: false,
          cacheMethod: 'none',
        });
        await w.setParameters({ tessedit_pageseg_mode: '6' });
        return w;
      })();
      motor.catch(() => { motor = null; });
    }
    return motor;
  }

  function acharEtiquetas(imagem, foto) {
    const x0 = Math.max(0, Math.round(foto.x - foto.w * 1.4)), y0 = Math.round(foto.y + foto.h);
    const W = Math.min(imagem.width - x0, Math.round(foto.w * 3.8)), H = Math.min(imagem.height - y0, Math.round(foto.h * 0.85));
    if (W < 40 || H < 20) return [];
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(imagem, x0, y0, W, H, 0, 0, W, H);
    const d = cx.getImageData(0, 0, W, H).data;
    const fundo = new Uint8Array(W * H);
    for (let i = 0; i < fundo.length; i++) fundo[i] = COR_ETIQUETA.every((v, q) => Math.abs(d[i * 4 + q] - v) <= 4) ? 1 : 0;
    const caixas = [];
    const pilha = [];
    for (let s = 0; s < fundo.length; s++) {
      if (fundo[s] !== 1) continue;
      let ax = W, bx = 0, ay = H, by = 0, n = 0;
      pilha.push(s);
      fundo[s] = 2;
      while (pilha.length) {
        const i = pilha.pop(), x = i % W, y = (i - x) / W;
        n++;
        ax = Math.min(ax, x);
        bx = Math.max(bx, x);
        ay = Math.min(ay, y);
        by = Math.max(by, y);
        [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].forEach(([p, q]) => {
          if (p < 0 || q < 0 || p >= W || q >= H || fundo[q * W + p] !== 1) return;
          fundo[q * W + p] = 2;
          pilha.push(q * W + p);
        });
      }
      const w = bx - ax + 1, h = by - ay + 1;
      if (h >= foto.h * 0.05 && h <= foto.h * 0.3 && w >= h * 0.9 && n >= w * h * 0.3) caixas.push({ x: x0 + ax, y: y0 + ay, w, h });
    }
    return caixas.sort((a, b) => (Math.abs(a.y - b.y) > a.h * 0.5 ? a.y - b.y : a.x - b.x)).slice(0, 5);
  }

  async function lerEtiqueta(imagem, r) {
    const escala = 4, margem = 16;
    const px = r.h * 0.3;
    const c = document.createElement('canvas');
    c.width = Math.round((r.w - 2 * px) * escala) + margem * 2;
    c.height = Math.round(r.h * escala) + margem * 2;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.imageSmoothingQuality = 'high';
    cx.fillStyle = `rgb(${COR_ETIQUETA.join()})`;
    cx.fillRect(0, 0, c.width, c.height);
    cx.drawImage(imagem, r.x + px, r.y + 1, r.w - 2 * px, r.h - 2, margem, margem, c.width - margem * 2, c.height - margem * 2);
    const im = cx.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = 255 - Math.max(0, Math.min(255, (im.data[i] - 50) * 1.35));
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
    }
    cx.putImageData(im, 0, 0);
    const w = await iniciar();
    const { data } = await w.recognize(c);
    return data.text.replace(/\s+/g, ' ').trim();
  }

  async function lerObras(imagem, foto) {
    const nomes = [];
    for (const r of acharEtiquetas(imagem, foto)) {
      const t = await lerEtiqueta(imagem, r);
      if (/[\p{L}\p{N}]{2}/u.test(t)) nomes.push(t);
    }
    return nomes;
  }

  async function lerFaixa(imagem, r) {
    return (await lerRecorte(imagem, r)).replace(/\s+/g, ' ').trim();
  }

  async function lerBloco(imagem, r, contraste, escala) {
    return (await lerRecorte(imagem, r, contraste, escala)).split('\n');
  }

  async function lerLinhas(canvas) {
    const w = await iniciar();
    const { data } = await w.recognize(canvas, {}, { text: true, blocks: true });
    return (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({ texto: l.text.trim(), certeza: l.confidence, y0: l.bbox.y0, y1: l.bbox.y1 }));
  }

  async function lerRecorte(imagem, r, contraste = 1.35, escala = r.h > 60 ? 2.5 : r.h > 40 ? 3 : 4) {
    const margem = 16;
    const c = document.createElement('canvas');
    c.width = Math.round(r.w * escala) + margem * 2;
    c.height = Math.round(r.h * escala) + margem * 2;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.imageSmoothingQuality = 'high';
    cx.fillStyle = '#15161a';
    cx.fillRect(0, 0, c.width, c.height);
    cx.drawImage(imagem, r.x, r.y, r.w, r.h, margem, margem, c.width - margem * 2, c.height - margem * 2);
    const im = cx.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = 255 - Math.max(0, Math.min(255, (Math.max(im.data[i], im.data[i + 1], im.data[i + 2]) - 45) * contraste));
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
    }
    cx.putImageData(im, 0, 0);
    const w = await iniciar();
    const { data } = await w.recognize(c);
    return data.text;
  }

  return { iniciar, acharEtiquetas, lerObras, lerFaixa, lerBloco, lerLinhas };
})();
