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

  function lerTamanho(texto) {
    const n = (texto.replace(/(\d)[.](\d{3})/g, '$1$2').match(/\d+/g) || []).map(Number);
    if (!n.length) return null;
    return { min: Math.min(...n.slice(0, 2)), max: Math.max(...n.slice(0, 2)) };
  }

  function lerDesejo(texto) {
    const t = limpar(texto);
    if (/pouc|baix|raro/.test(t)) return 'pouco';
    return /muit|alt|bastante|mais desejad/.test(t) ? 'muito' : null;
  }

  function classificarDica(rotulo, valor) {
    const r = limpar(rotulo);
    if (/format/.test(r)) return { tipo: 'formato', texto: valor };
    if (/tamanh|quant.* person/.test(r)) return { tipo: 'tamanho', texto: valor };
    if (/desej/.test(r)) return { tipo: 'desejo', texto: valor };
    if (/person/.test(r)) return { tipo: 'personagem', texto: valor };
    return null;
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
      .filter((c, i, l) => !l.some((o) => o !== c && o.x <= c.x && o.y <= c.y && o.x + o.w >= c.x + c.w && o.y + o.h >= c.y + c.h));
  }

  function linhaDeCaixa(px, g, y) {
    const x = Math.round(g.x + g.w * 0.012 + 3);
    for (let k = g.y1 + 1; k < y; k++) {
      const i = (k * px.width + x) * 4;
      if (!COR_CAIXA.every((v, q) => Math.abs(px.data[i + q] - v) <= 3)) return false;
    }
    return true;
  }

  async function lerDicas(imagem, caixas) {
    const dicas = [];
    for (const c of caixas) {
      const r = { x: c.x + Math.min(48, c.w * 0.12), y: c.y + 2, w: c.w - Math.min(48, c.w * 0.12) - Math.min(44, c.w * 0.1), h: c.h - 4 };
      const ler = async (contraste) => (await Texto.lerBloco(imagem, r, contraste)).map((l) => l.trim()).filter((l) => /[\p{L}\p{N}]{2}/u.test(l));
      const valores = await ler(1.35);
      if (!valores.length || /qual.*obra|nao sei|segure/.test(limpar(valores.join(' ')))) continue;
      const rotulo = valores.find((l) => classificarDica(l, '')) || (await ler(2.6)).find((l) => classificarDica(l, ''));
      const valor = valores.filter((l) => !classificarDica(l, '') || valores.indexOf(l) > valores.indexOf(rotulo)).filter((l) => l !== rotulo).join(' ').replace(/^[^\p{L}\p{N}]+/u, '').trim();
      if (rotulo) dicas.push(classificarDica(rotulo, valor));
      else if (valor.length < 25 && lerFormato(valor)) dicas.push({ tipo: 'formato', texto: valor });
    }
    return dicas;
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

  function sugerir({ formato, tipo, tamanho, desejo, personagens = [], erradas = [], extras = [] }) {
    const fora = new Set(erradas.map(limpar));
    const todas = [...extras.map((e) => ({ membros: [], tipo: 'obra', ordem: 0.2, vista: true, ...e })), ...base]
      .filter((o) => !fora.has(limpar(o.nome)));
    const exatos = new Set(personagens.filter((p) => todas.some((o) => temPersonagem(o, p, true))));
    return todas
      .map((o) => {
        const achados = personagens.map((p) => temPersonagem(o, p, exatos.has(p))).filter(Boolean);
        let nota = (desejo === 'pouco' ? 1 - o.ordem : desejo === 'muito' ? o.ordem * 2 : o.ordem) - (o.vista ? 0.25 : 0);
        nota -= achados.length * 10;
        if (o.tipo === 'solo') nota += 0.35;
        if (tamanho) {
          const n = o.membros.length || (o.tipo === 'solo' ? 1 : 0);
          nota += !n ? 0.8 : n < tamanho.min ? Math.log2(tamanho.min / n) : n > tamanho.max ? Math.log2(n / Math.max(1, tamanho.max)) : 0;
        }
        return { ...o, achados, nota };
      })
      .filter((o) => o.achados.length || ((!formato || o.formato === formato) && (!tipo || o.tipo === tipo)))
      .sort((a, b) => a.nota - b.nota);
  }

  return { FORMATOS, TIPOS, base, limpar, lerFormato, lerTamanho, lerDesejo, acharCaixas, lerDicas, sugerir };
})();
