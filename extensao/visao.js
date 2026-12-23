const Visao = (() => {
  const LARG = 24, ALT = 36, DESLOC = 5;
  const quadro = document.createElement('canvas');
  quadro.width = LARG;
  quadro.height = ALT;
  const cx = quadro.getContext('2d', { willReadFrequently: true });

  function assinatura(imagem, r) {
    cx.clearRect(0, 0, LARG, ALT);
    cx.drawImage(imagem, r.x, r.y, r.w, r.h, 0, 0, LARG, ALT);
    const d = cx.getImageData(0, 0, LARG, ALT).data;
    const cor = [];
    const lum = [];
    for (let i = 0; i < d.length; i += 4) {
      cor.push(d[i], d[i + 1], d[i + 2]);
      lum.push(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
    }
    const media = lum.reduce((s, v) => s + v, 0) / lum.length;
    const desvio = Math.sqrt(lum.reduce((s, v) => s + (v - media) ** 2, 0) / lum.length) || 1;
    const cinza = lum.map((v) => Math.round(((v - media) / desvio) * 40));
    return { cor, cinza };
  }

  function distancia(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
    return s / a.length;
  }

  function semelhanca(a, b) {
    let melhor = Infinity;
    for (let dy = -DESLOC; dy <= DESLOC; dy++) {
      for (let dx = -DESLOC; dx <= DESLOC; dx++) {
        let s = 0, n = 0;
        for (let y = DESLOC; y < ALT - DESLOC; y++) {
          for (let x = DESLOC; x < LARG - DESLOC; x++) {
            s += Math.abs(a[y * LARG + x] - b[(y + dy) * LARG + (x + dx)]);
            n++;
          }
        }
        if (s / n < melhor) melhor = s / n;
      }
    }
    return melhor;
  }

  function mediana(vetores) {
    const n = vetores[0].length;
    const m = new Array(n);
    for (let i = 0; i < n; i++) {
      const col = vetores.map((v) => v[i]).sort((x, y) => x - y);
      m[i] = col[Math.floor(col.length / 2)];
    }
    return m;
  }

  function recorte(imagem, r, largura = 140) {
    const c = document.createElement('canvas');
    const escala = Math.min(1, largura / r.w);
    c.width = Math.round(r.w * escala);
    c.height = Math.round(r.h * escala);
    c.getContext('2d').drawImage(imagem, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  }

  function celulaInterna(c) {
    const mx = c.w * 0.12, my = c.h * 0.09;
    return { x: c.x + mx, y: c.y + my, w: c.w - 2 * mx, h: c.h - 2 * my };
  }

  function ancora(imagem, celulas, colunas) {
    const linhas = celulas.length / colunas;
    const c0 = celulas[0];
    const vao = Math.max(4, celulas[colunas].y - c0.y - c0.h);
    const alt = Math.max(2, vao * 0.4);
    const medidas = [];
    for (let l = 0; l <= linhas; l++) {
      for (let c = 0; c < colunas; c++) {
        const cel = celulas[Math.min(l, linhas - 1) * colunas + c];
        const meio = l < linhas ? cel.y - vao / 2 : cel.y + cel.h + vao / 2;
        cx.clearRect(0, 0, LARG, ALT);
        cx.drawImage(imagem, cel.x, meio - alt / 2, cel.w, alt, 0, 0, 12, 2);
        const d = cx.getImageData(0, 0, 12, 2).data;
        let s = 0;
        for (let i = 0; i < d.length; i += 4) s += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        medidas.push(s / 24);
      }
    }
    return medidas;
  }

  function moveu(antes, agora) {
    if (!antes || antes.length !== agora.length) return true;
    return antes.filter((v, i) => Math.abs(v - agora[i]) > 12).length > antes.length * 0.4;
  }

  return { ancora, moveu, assinatura, distancia, semelhanca, mediana, recorte, celulaInterna };
})();
