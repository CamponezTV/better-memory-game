const Quem = (() => {
  const COLS = 8, LINS = 12, SUB = 8;
  const DESVIOS = [[0, 0], [0.02, 0], [-0.02, 0], [0, 0.015], [0, -0.015]];
  const quadro = document.createElement('canvas');
  quadro.width = COLS * SUB;
  quadro.height = LINS * SUB;
  const cx = quadro.getContext('2d', { willReadFrequently: true });
  cx.imageSmoothingQuality = 'high';

  function assinatura(imagem, r, dx = 0, dy = 0) {
    cx.clearRect(0, 0, quadro.width, quadro.height);
    cx.drawImage(imagem, r.x + r.w * dx, r.y + r.h * dy, r.w, r.h, 0, 0, quadro.width, quadro.height);
    const d = cx.getImageData(0, 0, quadro.width, quadro.height).data;
    const v = new Array(COLS * LINS * 3).fill(0);
    for (let y = 0; y < quadro.height; y++) {
      for (let x = 0; x < quadro.width; x++) {
        const k = (Math.floor(y / SUB) * COLS + Math.floor(x / SUB)) * 3, i = (y * quadro.width + x) * 4;
        for (let q = 0; q < 3; q++) v[k + q] += d[i + q] / (SUB * SUB);
      }
    }
    const media = v.reduce((s, x) => s + x, 0) / v.length;
    const desvio = Math.sqrt(v.reduce((s, x) => s + (x - media) ** 2, 0) / v.length) || 1;
    return v.map((x) => Math.round(((x - media) / desvio) * 40));
  }

  function variantes(imagem, r) {
    return DESVIOS.map(([dx, dy]) => assinatura(imagem, r, dx, dy));
  }

  function diferenca(a, b) {
    if (a.length !== b.length) return Infinity;
    return Visao.distancia(a, b);
  }

  function menorDiferenca(v, lista) {
    return Math.min(...lista.map((o) => diferenca(v, o)));
  }

  function acharFoto(imagem) {
    const boas = detectarTabuleiro.caixas(imagem).filter((c) => c.h >= 200 && c.h >= imagem.height * 0.15);
    if (!boas.length) return null;
    return boas.reduce((m, c) => (c.w * c.h > m.w * m.h ? c : m));
  }

  function acharCartas(imagem) {
    const achadas = detectarTabuleiro.caixas(imagem).filter((c) => c.h >= 110);
    if (achadas.length < 3) return achadas;
    const ref = [...achadas].sort((a, b) => a.h - b.h)[Math.floor(achadas.length / 2)];
    const cartas = achadas.filter((c) => Math.abs(c.h - ref.h) <= ref.h * 0.06);
    const separar = (campo, folga) => cartas.reduce((l, c) => (l.some((v) => Math.abs(v - c[campo]) < folga) ? l : [...l, c[campo]]), []);
    const xs = separar('x', ref.w * 0.4), ys = separar('y', ref.h * 0.4);
    ys.forEach((y) => xs.forEach((x) => {
      if (cartas.some((c) => Math.abs(c.x - x) < ref.w * 0.4 && Math.abs(c.y - y) < ref.h * 0.4)) return;
      cartas.push({ x, y, w: ref.w, h: ref.h });
    }));
    return cartas;
  }

  function pixelada(imagem, r) {
    const W = Math.round(r.w * 0.86), H = 60;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    const x0 = Math.round(r.x + r.w * 0.07);
    for (let k = 0; k < H; k++) g.drawImage(imagem, x0, Math.round(r.y + r.h * (0.1 + (0.8 * k) / H)), W, 1, 0, k, W, 1);
    const d = g.getImageData(0, 0, W, H).data;
    const colunas = new Array(W - 1).fill(0);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W - 1; x++) {
        const i = (y * W + x) * 4;
        colunas[x] += Math.abs(d[i] - d[i + 4]) + Math.abs(d[i + 1] - d[i + 5]) + Math.abs(d[i + 2] - d[i + 6]);
      }
    }
    const total = colunas.reduce((s, v) => s + v, 0) || 1;
    const topo = [...colunas].sort((a, b) => b - a).slice(0, Math.ceil(W * 0.2)).reduce((s, v) => s + v, 0);
    return topo / total;
  }

  function recorteComNome(imagem, r) {
    const h = Math.min(imagem.height - r.y, r.h * 1.24);
    return Visao.recorte(imagem, { x: r.x - r.w * 0.05, y: r.y, w: r.w * 1.1, h }, 170);
  }

  return { assinatura, variantes, diferenca, menorDiferenca, acharFoto, acharCartas, pixelada, recorteComNome };
})();
