const Colecao = (() => {
  const MARGEM = 20;
  const ALTURAS = [100, 60, 76];
  const TENTATIVAS = 3;
  let fila = [];

  function pontos(px, x0, y0, x1, y1, serve) {
    let n = 0;
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(px.height, y1); y++) {
      for (let x = Math.max(0, Math.round(x0)); x < Math.min(px.width, x1); x++) {
        const i = (y * px.width + x) * 4;
        if (serve(px.data[i], px.data[i + 1], px.data[i + 2])) n++;
      }
    }
    return n;
  }

  const rosa = (r, g, b) => r > 130 && r - g > 65 && b - g > 5;
  const claro = (r, g, b) => Math.min(r, g, b) > 120;

  function tipoDoIcone(px, n) {
    const x0 = n.x - n.h * 1.95, x1 = n.x - n.h * 0.35, y0 = n.y - n.h * 0.25, y1 = n.y + n.h * 1.25;
    const area = n.h * n.h;
    if (pontos(px, x0, y0, x1, y1, (r, g, b) => rosa(r, g, b) && r > 225) > area * 0.3) return 'querem';
    if (pontos(px, x0, y0, x1, y1, claro) > area * 0.15) return 'donos';
    return pontos(px, x0, y0, x1, y1, rosa) > area * 0.04 ? 'obra' : null;
  }

  function localizar(px) {
    const lidos = Leitor.lerMilhares(px);
    const incompletos = lidos.filter((n) => n.incompleto);
    const nums = lidos.filter((n) => !n.incompleto).map((n) => ({ ...n, tipo: tipoDoIcone(px, n) })).filter((n) => n.tipo);
    if (!nums.length) return [];
    const alturas = nums.map((n) => n.h).sort((a, b) => a - b), h = alturas[Math.floor(alturas.length / 2)];
    const linhas = [];
    nums.filter((n) => Math.abs(n.h - h) <= 2).sort((a, b) => a.cy - b.cy).forEach((n) => {
      const l = linhas.find((g) => Math.abs(g[0].cy - n.cy) < h * 0.5);
      if (l) l.push(n);
      else linhas.push([n]);
    });
    const grupos = [];
    linhas.forEach((l) => {
      l.sort((a, b) => a.x - b.x);
      let g = null;
      l.forEach((n) => {
        if (g && n.x - g.dir < h * 4.5 && g[n.tipo] === undefined) {
          g[n.tipo] = n.valor;
          g.dir = n.dir;
        } else {
          g = { [n.tipo]: n.valor, x: n.x, dir: n.dir, cy: n.cy };
          grupos.push(g);
        }
      });
    });
    const cima = grupos.filter((g) => g.donos !== undefined && g.obra === undefined && g.querem === undefined);
    const cartas = grupos.filter((g) => !cima.includes(g) || !grupos.some((o) => o !== g && Math.abs(o.dir - g.dir) < h * 0.7 && o.cy - g.cy > h * 2 && o.cy - g.cy < h * 4.2));
    cartas.forEach((c) => {
      const d = cima.find((g) => g !== c && Math.abs(g.dir - c.dir) < h * 0.7 && c.cy - g.cy > h * 2 && c.cy - g.cy < h * 4.2);
      if (d && c.donos === undefined) c.donos = d.donos;
      const antes = Math.max(0, ...cartas.filter((o) => Math.abs(o.cy - c.cy) < h && o.dir < c.x).map((o) => o.dir + h * 0.8));
      c.coracao = null;
      for (let x = Math.max(antes, c.dir - h * 26); x < c.x - h * 2.5; x++) {
        let colunas = 0;
        while (colunas < h * 0.9 && pontos(px, x + colunas, c.cy - h * 0.8, x + colunas + 1, c.cy + h * 0.8, (r, g, b) => Math.min(r, g, b) > 105)) colunas++;
        if (colunas >= h * 0.9) {
          c.coracao = x;
          break;
        }
      }
    });
    const larguras = cartas.filter((c) => c.coracao !== null).map((c) => c.dir - c.coracao).sort((a, b) => a - b);
    if (!larguras.length) return [];
    const largura = larguras[Math.floor(larguras.length / 2)], u = h / 9;
    return cartas.map((c) => {
      const x = c.dir - largura;
      return { donos: c.donos, querem: c.querem || 0, obra: c.obra || 0, dir: c.dir, cy: c.cy, nome: { x: x + 13.5 * u, y: c.cy - 25.5 * u, w: Math.min(largura * 0.68, largura - 45 * u), h: 15 * u } };
    }).filter((c) => c.donos !== undefined && c.nome.x >= 0 && c.nome.y >= 0 && c.nome.w > h * 3 && (c.donos > 1 || c.querem || c.obra)
      && !incompletos.some((n) => Math.abs(n.cy - c.cy) < h * 4.2 && n.dir < c.dir + h && n.dir > c.dir - h * 12));
  }

  function desenharNome(cx, imagem, r, y, LINHA) {
    const w = Math.round((r.w * LINHA * 0.75) / r.h), h = Math.round(LINHA * 0.75);
    cx.drawImage(imagem, r.x, r.y, r.w, r.h, MARGEM, y, w, h);
    const im = cx.getImageData(MARGEM, y, w, h);
    const v = new Uint8Array(w * h);
    const conta = new Uint32Array(256);
    for (let i = 0; i < v.length; i++) {
      v[i] = Math.max(im.data[i * 4], im.data[i * 4 + 1], im.data[i * 4 + 2]);
      conta[v[i]]++;
    }
    const corte = (f) => {
      let s = 0;
      for (let k = 0; k < 256; k++) { s += conta[k]; if (s >= v.length * f) return k; }
      return 255;
    };
    const fundo = corte(0.6), topo = Math.max(fundo + 20, corte(0.985));
    for (let i = 0; i < v.length; i++) {
      const c = 255 - Math.max(0, Math.min(255, ((v[i] - fundo - (topo - fundo) * 0.2) / ((topo - fundo) * 0.75)) * 255));
      im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = c;
    }
    cx.putImageData(im, MARGEM, y);
  }

  async function lerNomes(imagem, cartas, LINHA = ALTURAS[0]) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(Math.max(...cartas.map((k) => (k.nome.w * LINHA * 0.75) / k.nome.h))) + MARGEM * 2;
    c.height = cartas.length * LINHA + MARGEM * 2;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.imageSmoothingQuality = 'high';
    cx.fillStyle = '#fff';
    cx.fillRect(0, 0, c.width, c.height);
    cartas.forEach((k, i) => desenharNome(cx, imagem, k.nome, MARGEM + i * LINHA, LINHA));
    const linhas = await Texto.lerLinhas(c);
    return cartas.map((k, i) => {
      const y = MARGEM + (i + 0.375) * LINHA;
      const l = linhas.filter((o) => Math.abs((o.y0 + o.y1) / 2 - y) < LINHA * 0.42).sort((a, b) => b.texto.length - a.texto.length)[0];
      const nome = l ? l.texto.replace(/[.…_—-]{2,}\s*$/, '…').replace(/["“”’`´]/g, "'").replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}.!?)…]+$/u, '').trim() : '';
      return { nome, certeza: l ? l.certeza : 0, donos: k.donos, querem: k.querem, obra: k.obra };
    });
  }

  function larguraDoTexto(px, r) {
    let topo = 0;
    const colunas = [];
    for (let x = Math.round(r.x); x < r.x + r.w; x++) {
      let m = 0;
      for (let y = Math.round(r.y + r.h * 0.25); y < r.y + r.h * 0.75; y++) m = Math.max(m, px.data[(y * px.width + x) * 4 + 1] || 0);
      colunas.push(m);
      topo = Math.max(topo, m);
    }
    return colunas.filter((m) => m > topo * 0.6).length;
  }

  function escolher(leituras) {
    const bons = leituras.filter((l) => l.nome.replace(/[^\p{L}\p{N}]/gu, '').length > 1);
    if (!bons.length) return null;
    const chave = (n) => n.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const nota = (l) => bons.filter((o) => chave(o.nome) === chave(l.nome)).length * 40 + l.certeza;
    const melhor = [...bons].sort((a, b) => nota(b) - nota(a))[0];
    return { nome: melhor.nome, repetido: bons.filter((o) => chave(o.nome) === chave(melhor.nome)).length > 1, certeza: melhor.certeza };
  }

  async function ler(imagem, px) {
    const naTela = localizar(px).map((c) => {
      const largura = larguraDoTexto(px, c.nome);
      const antes = fila.find((f) => Math.abs(f.dir - c.dir) <= 2 && f.donos === c.donos && f.querem === c.querem && f.obra === c.obra && Math.abs(f.largura - largura) <= 4);
      const item = antes || { dir: c.dir, donos: c.donos, querem: c.querem, obra: c.obra, largura, leituras: [], pronta: false, final: null };
      item.onde = c;
      if (!antes) fila.push(item);
      return item;
    });
    fila.forEach((f) => { f.visivel = naTela.includes(f); });
    fila = [...fila.filter((f) => !f.visivel && !f.sair).slice(-120), ...naTela];
    const abertas = naTela.filter((f) => !f.pronta);
    const novas = [];
    if (abertas.length) {
      const vez = Math.min(...abertas.map((f) => f.leituras.length));
      const lote = abertas.filter((f) => f.leituras.length === vez);
      const lidas = await lerNomes(imagem, lote.map((f) => f.onde), ALTURAS[vez % ALTURAS.length]);
      lote.forEach((f, i) => {
        f.leituras.push(lidas[i]);
        const e = escolher(f.leituras);
        f.pronta = Boolean(e && (e.repetido || e.certeza >= 88)) || f.leituras.length >= TENTATIVAS;
        if (!e || (!e.repetido && e.certeza < 55) || e.nome === f.final) return;
        novas.push({ nome: e.nome, antes: f.final, certeza: Math.round(e.certeza + (e.repetido ? 100 : 0)), donos: f.donos, querem: f.querem, obra: f.obra });
        f.final = e.nome;
      });
    }
    return { novas, total: naTela.length, prontas: naTela.filter((f) => f.leituras.length).length, guardadas: naTela.filter((f) => f.final).length };
  }

  return { localizar, lerNomes, ler, esquecer: () => {
    fila = fila.filter((f) => f.visivel);
    fila.forEach((f) => { f.sair = true; });
  } };
})();
