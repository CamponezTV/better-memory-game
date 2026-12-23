const Obra = (() => {
  const FORMATOS = {
    musica: 'Música', anime: 'Anime ou mangá', jogo: 'Jogo', serie: 'Série', filme: 'Filme', desenho: 'Desenho ou animação', quadrinho: 'Quadrinho',
  };
  const TIPOS = { banda: 'Banda', grupo: 'Grupo', dupla: 'Dupla ou trio', solo: 'Solo', obra: '' };
  const PADROES = [
    ['musica', /music|banda|cantor|artista/], ['jogo', /jogo|game/], ['desenho', /desenho|anima[cd]|cartoon/], ['anime', /anime|manga/],
    ['serie', /serie|novela|\btv\b/], ['filme', /filme|cinema/], ['quadrinho', /quadrinho|\bhq|comic|manhwa|webtoon/],
  ];
  const COR_CAIXA = [21, 22, 26];
  const COR_ERRO = [48, 30, 32];
  const COR_ACERTO = [26, 42, 37];
  const LEITURAS_VAZIAS = 3;
  let cache = [];

  const limpar = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  const base = Object.entries(CATALOGO_OBRAS).flatMap(([formato, tipos]) => Object.entries(tipos).flatMap(([tipo, texto]) => {
    const linhas = texto.split('\n').filter(Boolean);
    return linhas.map((l, i) => {
      const [nome, membros] = l.replace(/^\*/, '').split('|');
      return { nome, formato, tipo, membros: membros ? membros.split(',') : [], vista: l[0] === '*', ordem: i / linhas.length };
    });
  }));

  function lerFormato(texto) {
    const t = limpar(texto);
    const achado = PADROES.find(([, r]) => r.test(t));
    return achado ? achado[0] : null;
  }

  function lerIntervalo(texto) {
    const t = limparNumeros(texto);
    const n = (t.match(/\d+/g) || []).map(Number);
    if (!n.length) return null;
    if (/menos de|abaixo de|<|ate/.test(t)) return { min: 0, max: /ate/.test(t) ? n[0] : Math.max(0, n[0] - 1) };
    if (/mais de|acima de|ou mais|>|\+/.test(t)) return { min: n[0], max: 1e9 };
    return { min: Math.min(...n.slice(0, 2)), max: Math.max(...n.slice(0, 2)) };
  }

  function limparNumeros(texto) {
    return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(\d)[.](\d{3})/g, '$1$2').replace(/(\d+)\s*mil\b/g, '$1000');
  }

  function escreverIntervalo(i) {
    if (!i) return '';
    if (i.max >= 1e9) return `mais de ${i.min}`;
    if (i.min === i.max) return String(i.min);
    return i.min === 0 ? `menos de ${i.max + 1}` : `${i.min}-${i.max}`;
  }

  function lerRotulo(linha) {
    const m = limpar(linha).match(/^(?:\S{1,2} )?(formato|tamanho|desejo|desejada|personagem)(?: \S{1,2})?$/);
    return m ? { formato: 'formato', tamanho: 'tamanho', desejo: 'desejo', desejada: 'desejo', personagem: 'personagem' }[m[1]] : null;
  }

  function tipoPeloValor(valor) {
    const t = limpar(valor);
    if (/lista de desejo|pessoas t[eo]m/.test(t)) return 'desejo';
    if (/\d.*personagens|personagens no jogo/.test(t)) return 'tamanho';
    return t.length < 25 && lerFormato(valor) ? 'formato' : null;
  }

  function acharCaixas(px) {
    const { width: W, height: H, data } = px;
    const cor = (i) => COR_CAIXA.every((v, q) => Math.abs(data[i + q] - v) <= 3);
    const grupos = [];
    for (let y = 0; y < H; y++) {
      let melhor = null, ini = -1;
      for (let x = 0; x <= W; x++) {
        const ok = x < W && cor((y * W + x) * 4);
        if (ok && ini < 0) ini = x;
        if (!ok && ini >= 0) {
          if (!melhor || x - ini > melhor.w) melhor = { x: ini, w: x - ini };
          ini = -1;
        }
      }
      if (!melhor || melhor.w < 240) continue;
      const g = grupos.find((o) => y - o.y1 <= Math.max(70, o.w * 0.6) && Math.abs(o.x - melhor.x) <= 12 && Math.abs(o.x + o.w - melhor.x - melhor.w) <= 12 && linhaDeCaixa(px, o, y));
      if (g) {
        g.y1 = y;
        g.x = Math.min(g.x, melhor.x);
        g.w = Math.max(g.w, melhor.w);
      } else grupos.push({ x: melhor.x, w: melhor.w, y0: y, y1: y });
    }
    return grupos.filter((g) => g.y1 - g.y0 >= 28).map((g) => ({ x: g.x, y: g.y0, w: g.w, h: g.y1 - g.y0 + 1 }))
      .filter((c, i, l) => !l.some((o, k) => {
        if (k === i || o.w * o.h < c.w * c.h || (o.w * o.h === c.w * c.h && k > i)) return false;
        const w = Math.min(o.x + o.w, c.x + c.w) - Math.max(o.x, c.x), h = Math.min(o.y + o.h, c.y + c.h) - Math.max(o.y, c.y);
        return w > 0 && h > 0 && w * h > c.w * c.h * 0.7;
      }));
  }

  function linhaDeCaixa(px, g, y) {
    const x = Math.round(g.x + g.w * 0.012 + 3);
    for (let k = g.y1 + 1; k < y; k++) {
      const i = (k * px.width + x) * 4;
      if (!COR_CAIXA.every((v, q) => Math.abs(px.data[i + q] - v) <= 3)) return false;
    }
    return true;
  }

  function acharEtiquetas(px, caixas) {
    if (!caixas.length) return [];
    const { width: W, height: H, data } = px;
    const x0 = Math.max(0, Math.round(Math.min(...caixas.map((c) => c.x)) - 6)), x1 = Math.min(W, Math.round(Math.max(...caixas.map((c) => c.x + c.w)) + 6));
    const y0 = Math.round(Math.max(...caixas.map((c) => c.y + c.h)));
    const visto = new Uint8Array(W * H);
    const achadas = [];
    [[COR_ERRO, false], [COR_ACERTO, true]].forEach(([alvo, certa]) => {
      const igual = (i) => alvo.every((v, q) => Math.abs(data[i * 4 + q] - v) <= 5);
      for (let y = y0; y < H; y++) {
        for (let x = x0; x < x1; x++) {
          const s = y * W + x;
          if (visto[s] || !igual(s)) continue;
          let ax = x, bx = x, ay = y, by = y;
          const pilha = [s];
          visto[s] = 1;
          while (pilha.length) {
            const i = pilha.pop(), px0 = i % W, py0 = (i - px0) / W;
            ax = Math.min(ax, px0);
            bx = Math.max(bx, px0);
            ay = Math.min(ay, py0);
            by = Math.max(by, py0);
            [[px0 - 1, py0], [px0 + 1, py0], [px0, py0 - 1], [px0, py0 + 1]].forEach(([p, q]) => {
              if (p < x0 || p >= x1 || q < y0 || q >= H || visto[q * W + p] || !igual(q * W + p)) return;
              visto[q * W + p] = 1;
              pilha.push(q * W + p);
            });
          }
          const w = bx - ax + 1, h = by - ay + 1;
          if (h >= 18 && h <= 60 && w >= h * 1.8) achadas.push({ x: ax, y: ay, w, h, certa });
        }
      }
    });
    return achadas.sort((a, b) => (Math.abs(a.y - b.y) > 8 ? a.y - b.y : a.x - b.x));
  }

  function fimDoNumero(px, c) {
    const y = Math.round(c.y + c.h / 2), limite = c.x + c.w * 0.2;
    const fundo = (x) => COR_CAIXA.every((v, q) => Math.abs(px.data[(y * px.width + x) * 4 + q] - v) <= 5);
    let x = Math.round(c.x + 4);
    while (x < limite && fundo(x)) x++;
    let vazio = 0;
    while (x < limite && vazio < 4) vazio = fundo(x++) ? vazio + 1 : 0;
    return vazio >= 4 ? x - c.x : c.w * 0.073;
  }

  function resumo(px, r) {
    const C = 48, L = 6, v = [];
    for (let l = 0; l < L; l++) {
      for (let c = 0; c < C; c++) {
        let s = 0, n = 0;
        for (let y = Math.floor(r.y + (r.h * l) / L); y < r.y + (r.h * (l + 1)) / L; y++) {
          for (let x = Math.floor(r.x + (r.w * c) / C); x < r.x + (r.w * (c + 1)) / C; x++) {
            s += px.data[(y * px.width + x) * 4 + 1] || 0;
            n++;
          }
        }
        v.push(n ? s / n : 0);
      }
    }
    return v;
  }

  async function comCache(px, tipo, r, ler) {
    const v = resumo(px, r);
    let item = cache.find((c) => c.tipo === tipo && Math.abs(c.w - r.w) < 4 && c.v.every((a, i) => Math.abs(a - v[i]) < 16));
    if (!item) {
      item = { tipo, w: r.w, v, valor: null, tentativas: 0 };
      cache = [...cache, item].slice(-40);
    }
    if (!item.valor && item.tentativas < LEITURAS_VAZIAS) {
      item.tentativas++;
      item.valor = await ler();
    }
    return item.valor;
  }

  async function lerCaixa(imagem, r, escala) {
    const ler = async (contraste) => (await Texto.lerBloco(imagem, r, contraste, escala)).map((l) => l.trim()).filter((l) => /[\p{L}\p{N}]/u.test(l));
    const linhas = await ler(1.35);
    if (/qual.*obra|nao sei|segure/.test(limpar(linhas.join(' ')))) return { tipo: 'outro' };
    let k = -1;
    linhas.forEach((l, i) => { if (lerRotulo(l)) k = i; });
    const valor = linhas.slice(k + 1).join(' ').replace(/^[^\p{L}\p{N}&(]+|[^\p{L}\p{N}.!?)]+$/gu, '').replace(/\s+\S$/u, '').trim();
    if (!valor) return null;
    const tipo = tipoPeloValor(valor) || (k >= 0 ? lerRotulo(linhas[k]) : (await ler(2.6)).map(lerRotulo).find(Boolean));
    return tipo ? { tipo, texto: valor } : null;
  }

  function nomeConhecido(texto, nomes) {
    const alvo = limpar(texto);
    const perto = nomes.map((n) => ({ n, e: edicoes(limpar(n), alvo) })).sort((a, b) => a.e - b.e)[0];
    return perto && perto.e <= Math.max(1, Math.floor(alvo.length * 0.2)) && alvo.length > 2 ? perto.n : texto;
  }

  async function lerTela(imagem, px, nomes) {
    const caixas = acharCaixas(px);
    const dicas = [], etiquetas = [];
    for (const c of caixas) {
      const esq = fimDoNumero(px, c);
      const r = { x: c.x + esq, y: c.y + 2, w: c.w * 0.87 - esq, h: c.h - 4 };
      const d = await comCache(px, 'dica', r, () => lerCaixa(imagem, r, Math.max(1.5, Math.min(4.5, 1800 / c.w))));
      if (d && d.tipo !== 'outro') dicas.push(d);
    }
    if (dicas.length) {
      for (const e of acharEtiquetas(px, caixas)) {
        const r = { x: e.x + e.h * 0.85, y: e.y + 1, w: e.w - e.h * 1.05, h: e.h - 2 };
        const nome = await comCache(px, e.certa ? 'certa' : 'erro', r, async () => (await Texto.lerFaixa(imagem, r)).replace(/^[^\p{L}\p{N}&(]+/u, '').trim() || null);
        if (nome && !/tempo esgotado/.test(limpar(nome))) etiquetas.push({ certa: e.certa, nome: nomeConhecido(nome, nomes) });
      }
    }
    return { dicas, etiquetas };
  }

  function edicoes(a, b) {
    let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const nova = [i];
      for (let j = 1; j <= b.length; j++) nova.push(Math.min(nova[j - 1] + 1, linha[j] + 1, linha[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
      linha = nova;
    }
    return linha[b.length];
  }

  function temPersonagem(obra, personagem, exato = false) {
    const alvo = limpar(personagem);
    if (alvo.length < 2) return null;
    return [...obra.membros, ...(obra.tipo === 'solo' ? [obra.nome] : [])].find((m) => {
      const n = limpar(m);
      if (n === alvo) return true;
      if (exato) return false;
      if (alvo.length >= 4 && n.split(' ').includes(alvo)) return true;
      return alvo.length >= 6 && edicoes(n, alvo) <= Math.floor(alvo.length * 0.18);
    }) || null;
  }

  function juntar(anotadas) {
    const mapa = new Map(base.map((o) => [limpar(o.nome) + o.formato, { ...o }]));
    [...OBRAS_ANOTADAS, ...Object.values(anotadas)].forEach((a) => {
      const k = limpar(a.nome) + a.formato;
      const o = mapa.get(k) || { membros: [], tipo: 'obra', ordem: 0.4 };
      const membros = [...o.membros, ...(a.membros || []).filter((m) => !o.membros.some((n) => limpar(n) === limpar(m)))];
      mapa.set(k, { ...o, ...a, membros, vista: true });
    });
    return [...mapa.values()];
  }

  const cruza = (a, b) => a.min <= b.max && b.min <= a.max;

  function sugerir({ formato, tipo, tamanho, desejo, personagens = [], erradas = [], anotadas = {}, hoje = '' }) {
    const fora = new Set(erradas.map(limpar));
    const todas = juntar(anotadas).filter((o) => !fora.has(limpar(o.nome)));
    const exatos = new Set(personagens.filter((p) => todas.some((o) => temPersonagem(o, p, true))));
    return todas
      .map((o) => {
        const achados = [...new Set(personagens.map((p) => temPersonagem(o, p, exatos.has(p))).filter(Boolean))];
        let nota = o.ordem - (o.vista ? 0.25 : 0) - achados.length * 10;
        if (o.tipo === 'solo') nota += 0.35;
        if (o.saiu && o.saiu !== hoje) nota += 3;
        if (tamanho) {
          const n = o.membros.length || (o.tipo === 'solo' ? 1 : 0);
          if (o.tamanho) nota += cruza(o.tamanho, tamanho) ? -0.4 : 5;
          else nota += !n ? 0.8 : n < tamanho.min ? Math.log2(tamanho.min / n) : n > tamanho.max ? 1.5 * Math.log2(n / Math.max(1, tamanho.max)) : 0;
        }
        if (desejo && o.desejo) nota += cruza(o.desejo, desejo) ? -0.4 : 1.5;
        return { ...o, achados, nota };
      })
      .filter((o) => o.achados.length || ((!formato || o.formato === formato) && (!tipo || o.tipo === tipo)))
      .sort((a, b) => a.nota - b.nota);
  }

  return { FORMATOS, TIPOS, base, limpar, lerFormato, lerIntervalo, escreverIntervalo, temPersonagem, lerTela, juntar, sugerir };
})();
