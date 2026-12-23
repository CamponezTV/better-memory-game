const Leitor = (() => {
  const COLS = 8, LINS = 10;
  const CORTE = 125, PICO = 205;
  let modelos = typeof MODELOS_DIGITOS === 'undefined' ? null : MODELOS_DIGITOS;

  function luminancia(img) {
    const n = img.width * img.height;
    const lum = new Uint8Array(n);
    for (let i = 0, j = 0; j < n; i += 4, j++) lum[j] = (img.data[i] * 299 + img.data[i + 1] * 587 + img.data[i + 2] * 114) / 1000;
    return lum;
  }

  function manchas(lum, W, H) {
    const visto = new Uint8Array(W * H);
    const pilha = new Int32Array(W * H);
    const lista = [];
    for (let s = 0; s < lum.length; s++) {
      if (visto[s] || lum[s] < CORTE) continue;
      let topo = 0, x0 = W, x1 = 0, y0 = H, y1 = 0, pico = 0;
      pilha[topo++] = s;
      visto[s] = 1;
      while (topo) {
        const i = pilha[--topo];
        const x = i % W, y = (i - x) / W;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        if (lum[i] > pico) pico = lum[i];
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const k = ny * W + nx;
            if (visto[k] || lum[k] < CORTE) continue;
            visto[k] = 1;
            pilha[topo++] = k;
          }
        }
      }
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      if (pico >= PICO && h >= 7 && h <= 40 && w >= h * 0.2 && w <= h * 3) lista.push({ x: x0, y: y0, w, h });
    }
    return lista;
  }

  function juntar(lista) {
    const ordem = [...lista].sort((a, b) => a.x - b.x);
    const usado = new Set();
    const saida = [];
    ordem.forEach((m, i) => {
      if (usado.has(i)) return;
      const t = { ...m };
      for (let j = i + 1; j < ordem.length; j++) {
        const o = ordem[j];
        const vao = o.x - (t.x + t.w);
        if (vao > t.h * 0.35) break;
        if (usado.has(j) || vao < -1 || Math.abs(o.y - t.y) > 1.5 || Math.abs(o.h - t.h) > 2) continue;
        usado.add(j);
        const y1 = Math.max(t.y + t.h, o.y + o.h);
        t.w = o.x + o.w - t.x;
        t.y = Math.min(t.y, o.y);
        t.h = y1 - t.y;
      }
      saida.push(t);
    });
    return saida;
  }

  function fundoEscuro(lum, W, H, t) {
    let claros = 0, n = 0;
    const olhar = (x, y) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      n++;
      if (lum[y * W + x] > 75) claros++;
    };
    for (let x = t.x - 2; x < t.x + t.w + 2; x++) { olhar(x, t.y - 2); olhar(x, t.y + t.h + 1); }
    for (let y = t.y - 2; y < t.y + t.h + 2; y++) { olhar(t.x - 3, y); olhar(t.x + t.w + 2, y); }
    return n > 0 && claros / n < 0.12;
  }

  function amostrar(lum, W, H, x, y, w, h) {
    const v = new Array(COLS * LINS);
    for (let r = 0; r < LINS; r++) {
      for (let c = 0; c < COLS; c++) {
        let s = 0;
        for (let q = 0; q < 4; q++) {
          const px = x + ((c + 0.25 + 0.5 * (q & 1)) / COLS) * w - 0.5;
          const py = y + ((r + 0.25 + 0.5 * (q >> 1)) / LINS) * h - 0.5;
          const xa = Math.max(0, Math.min(W - 2, Math.floor(px))), ya = Math.max(0, Math.min(H - 2, Math.floor(py)));
          const fx = Math.max(0, Math.min(1, px - xa)), fy = Math.max(0, Math.min(1, py - ya));
          const i = ya * W + xa;
          s += (lum[i] * (1 - fx) + lum[i + 1] * fx) * (1 - fy) + (lum[i + W] * (1 - fx) + lum[i + W + 1] * fx) * fy;
        }
        v[r * COLS + c] = Math.max(0, Math.min(100, Math.round(((s / 4 - 35) / 200) * 100)));
      }
    }
    return v;
  }

  function classificar(v, prop) {
    let melhor = { digito: -1, custo: Infinity };
    modelos.forEach((m) => {
      let s = 0;
      for (let i = 0; i < v.length; i++) s += Math.abs(v[i] - m.v[i]);
      const custo = s / v.length + Math.abs(prop - m.prop) * 40;
      if (custo < melhor.custo) melhor = { digito: m.d, custo };
    });
    return melhor;
  }

  function lerMancha(lum, W, H, t) {
    const larguras = t.w <= t.h * 0.95 ? [1, 2] : [2, 3];
    let melhor = null;
    const tentar = (cortes) => {
      let texto = '', pior = 0, soma = 0;
      for (let k = 0; k < cortes.length - 1; k++) {
        const w = cortes[k + 1] - cortes[k];
        if (w < t.h * 0.3 || w > t.h * 1.05) return;
        const r = classificar(amostrar(lum, W, H, t.x + cortes[k], t.y, w, t.h), w / t.h);
        texto += r.digito;
        soma += r.custo;
        pior = Math.max(pior, r.custo);
      }
      const custo = soma / (cortes.length - 1);
      if (!melhor || custo < melhor.custo) melhor = { texto, custo, pior };
    };
    larguras.forEach((n) => {
      if (n === 1) tentar([0, t.w]);
      else if (n === 2) for (let a = 2; a <= t.w - 2; a += 0.5) tentar([0, a, t.w]);
      else for (let a = 2; a < t.w - 4; a++) for (let b = a + 2; b <= t.w - 2; b++) tentar([0, a, b, t.w]);
    });
    return melhor;
  }

  function candidatos(img) {
    const { width: W, height: H } = img;
    const lum = luminancia(img);
    return { lum, W, H, lista: juntar(manchas(lum, W, H)).filter((t) => t.w <= t.h * 2.9 && fundoEscuro(lum, W, H, t)) };
  }

  function temPonto(lum, W, H, x0, x1, y, h) {
    let baixo = 0, cima = 0;
    for (let k = Math.max(0, Math.round(y)); k < Math.min(H, y + h + 1); k++) {
      for (let x = Math.max(0, Math.round(x0)); x < Math.min(W, x1); x++) {
        if (k >= y + h * 0.68) baixo = Math.max(baixo, lum[k * W + x]);
        else if (k < y + h * 0.6) cima = Math.max(cima, lum[k * W + x]);
      }
    }
    return baixo > 110 && baixo > cima + 25;
  }

  function pontoSolto(lum, W, H, x, passo, y, h) {
    let largura = 0, vao = false;
    for (let d = 1; d < h * 0.85; d++) {
      const c = Math.round(x + passo * d);
      if (c < 0 || c >= W) return false;
      let baixo = 0, cima = 0;
      for (let k = Math.max(0, Math.round(y)); k < Math.min(H, y + h + 1); k++) {
        if (k >= y + h * 0.65) baixo = Math.max(baixo, lum[k * W + c]);
        else cima = Math.max(cima, lum[k * W + c]);
      }
      if (!vao) {
        vao = Math.max(cima, baixo) <= 110;
        if (!vao && d > 1) return false;
        continue;
      }
      if (cima > 110) return false;
      if (baixo > 110) {
        if (!largura && d > Math.max(3, h * 0.35)) return false;
        largura++;
      }
      else if (largura) return largura <= h * 0.4;
    }
    return false;
  }

  function lerMilhares(img, limite = 17) {
    const { lum, W, H, lista } = candidatos(img);
    const partes = [];
    lista.forEach((t) => {
      const r = lerMancha(lum, W, H, t);
      if (r && r.custo <= limite) partes.push({ texto: r.texto, custo: r.custo, x: t.x, y: t.y, h: t.h, dir: t.x + t.w });
    });
    partes.sort((a, b) => a.x - b.x);
    const usadas = new Set();
    const saida = [];
    partes.forEach((p) => {
      if (usadas.has(p)) return;
      const n = { ...p };
      for (;;) {
        const o = partes.find((q) => q !== p && !usadas.has(q) && q.texto.length === 3 && Math.abs(q.y - n.y) <= 2 && Math.abs(q.h - n.h) <= 2
          && q.x - n.dir > n.h * 0.15 && q.x - n.dir < n.h * 0.8 && temPonto(lum, W, H, n.dir + 1, q.x - 1, n.y, n.h));
        if (!o) break;
        usadas.add(o);
        n.texto += o.texto;
        n.custo = Math.max(n.custo, o.custo);
        n.dir = o.dir;
      }
      if (n.texto.length > 1 && n.texto[0] === '0') return;
      const incompleto = pontoSolto(lum, W, H, n.x, -1, n.y, n.h) || pontoSolto(lum, W, H, n.dir - 1, 1, n.y, n.h);
      saida.push({ valor: Number(n.texto), incompleto, custo: n.custo, x: n.x, y: n.y, w: n.dir - n.x, h: n.h, cx: (n.x + n.dir) / 2, cy: n.y + n.h / 2, dir: n.dir });
    });
    return saida;
  }

  function lerNumeros(img, limite = 17, maximo = 100) {
    const { lum, W, H, lista } = candidatos(img);
    const saida = [];
    lista.forEach((t) => {
      const r = lerMancha(lum, W, H, t);
      if (!r || r.custo > limite) return;
      const valor = Number(r.texto);
      if (valor > maximo || (r.texto.length > 1 && r.texto[0] === '0')) return;
      saida.push({ valor, custo: r.custo, x: t.x, y: t.y, w: t.w, h: t.h, cx: t.x + t.w / 2, cy: t.y + t.h / 2, dir: t.x + t.w });
    });
    return saida;
  }

  function trincasHorizontais(nums) {
    const linhas = [];
    [...nums].sort((a, b) => a.cy - b.cy).forEach((n) => {
      const l = linhas.find((g) => Math.abs(g[0].cy - n.cy) <= n.h * 0.35 && Math.abs(g[0].h - n.h) <= 2);
      if (l) l.push(n);
      else linhas.push([n]);
    });
    const trincas = [];
    linhas.forEach((l) => {
      l.sort((a, b) => a.cx - b.cx);
      for (let i = 0; i + 2 < l.length; i++) {
        const d1 = l[i + 1].cx - l[i].cx, d2 = l[i + 2].cx - l[i + 1].cx;
        if (Math.abs(d1 - d2) > l[i].h * 0.35 || d1 < l[i].h * 1.8 || d1 > l[i].h * 5) continue;
        trincas.push({ forca: l[i].valor, fama: l[i + 1].valor, desejo: l[i + 2].valor, cx: l[i + 1].cx, y: l[i].y, passo: (d1 + d2) / 2, h: l[i].h });
        i += 2;
      }
    });
    return trincas;
  }

  function trincasVerticais(nums) {
    const trincas = [];
    const ordem = [...nums].sort((a, b) => a.cy - b.cy);
    const usado = new Set();
    ordem.forEach((a) => {
      if (usado.has(a)) return;
      const abaixo = (p) => ordem.find((o) => !usado.has(o) && Math.abs(o.dir - p.dir) <= p.h * 0.3 && o.cy - p.cy > p.h * 1.3 && o.cy - p.cy < p.h * 3.4);
      const b = abaixo(a);
      const c = b && abaixo(b);
      if (!c || Math.abs((b.cy - a.cy) - (c.cy - b.cy)) > a.h * 0.35) return;
      [a, b, c].forEach((n) => usado.add(n));
      trincas.push({ forca: a.valor, fama: b.valor, desejo: c.valor, dir: a.dir, y: a.y, passo: b.cy - a.cy, h: a.h });
    });
    return trincas.sort((a, b) => a.dir - b.dir);
  }

  return { lerNumeros, lerMilhares, trincasHorizontais, trincasVerticais, candidatos, amostrar, usarModelos: (m) => { modelos = m; } };
})();
if (typeof module !== 'undefined') module.exports = Leitor;
