const Mais = (() => {
  const COR_NUMERO = [34, 179, 163];
  const DISTANCIA = 336;
  const ALTURA_TEXTO = 12;
  const LARGURA_CARTA = 302;
  const PARECIDAS = ['aeocuqgd', 'ltif1jr', 'bh', 'nmrwuv', 'vy'];
  const RAZAO_INICIAL = Math.log(1.6);
  const DESVIO_RAZAO = 0.6;
  const CHANCE_MAXIMA = 0.95;
  const NOME_CORTADO = 18;
  const MESMO_NOME = 1.6;
  const DIAS_MESMO_NOME = 14;
  const MEDIA_INICIAL = Math.log(250);
  const DESVIO_INICIAL = 0.45;

  const limpar = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  function acharNumeros(px) {
    const { width: W, height: H, data } = px;
    const CX = 7, CY = 3;
    const cols = Math.ceil(W / CX), linhas = Math.ceil(H / CY);
    const celulas = new Map();
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (!COR_NUMERO.every((v, q) => Math.abs(data[i + q] - v) <= 22)) continue;
        const k = Math.floor(y / CY) * cols + Math.floor(x / CX);
        const c = celulas.get(k);
        if (!c) celulas.set(k, { x0: x, x1: x, y0: y, y1: y, n: 1 });
        else {
          c.x0 = Math.min(c.x0, x);
          c.x1 = Math.max(c.x1, x);
          c.y1 = y;
          c.n++;
        }
      }
    }
    const achados = [];
    const vistas = new Set();
    celulas.forEach((_, inicio) => {
      if (vistas.has(inicio)) return;
      vistas.add(inicio);
      const g = { x0: W, x1: 0, y0: H, y1: 0, n: 0 };
      const pilha = [inicio];
      while (pilha.length) {
        const k = pilha.pop(), c = celulas.get(k), cx = k % cols, cy = Math.floor(k / cols);
        g.x0 = Math.min(g.x0, c.x0);
        g.x1 = Math.max(g.x1, c.x1);
        g.y0 = Math.min(g.y0, c.y0);
        g.y1 = Math.max(g.y1, c.y1);
        g.n += c.n;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const nx = cx + dx, ny = cy + dy, viz = ny * cols + nx;
            if (nx < 0 || nx >= cols || ny < 0 || ny >= linhas || vistas.has(viz) || !celulas.has(viz)) continue;
            vistas.add(viz);
            pilha.push(viz);
          }
        }
      }
      const w = g.x1 - g.x0 + 1, h = g.y1 - g.y0 + 1;
      if (h >= 8 && h <= 30 && w >= h * 3.5 && w <= h * 14 && g.n < w * h * 0.6) achados.push({ cx: (g.x0 + g.x1) / 2, y: g.y0, h, u: h / ALTURA_TEXTO });
    });
    return achados;
  }

  function tinta(px, x0, y0, x1, y1) {
    let n = 0;
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(px.height, y1); y++) {
      for (let x = Math.max(0, Math.round(x0)); x < Math.min(px.width, x1); x++) {
        const i = (y * px.width + x) * 4;
        if (Math.min(px.data[i], px.data[i + 1], px.data[i + 2]) > 120) n++;
      }
    }
    return n;
  }

  function fimDaCarta(px, cx, y, u) {
    for (let k = Math.round(y - 9 * u); k > y - 75 * u && k > 0; k--) {
      let n = 0;
      for (let p = 0; p < 40; p++) {
        const x = Math.round(cx + (p / 39 - 0.5) * 270 * u), i = (k * px.width + x) * 4;
        if (x >= 0 && x < px.width && Math.max(px.data[i], px.data[i + 1], px.data[i + 2]) > 38) n++;
      }
      if (n >= 38) return k;
    }
    return null;
  }

  function escalaDaCarta(px, cx, fim, u) {
    const claro = (x, y) => {
      const i = (y * px.width + x) * 4;
      return x >= 0 && x < px.width && y >= 0 && Math.max(px.data[i], px.data[i + 1], px.data[i + 2]) > 38;
    };
    const larguras = [];
    for (let y = fim; y > fim - 5 * u; y--) {
      let a = Math.round(cx), b = a;
      while (claro(a - 1, y) || claro(a - 2, y)) a--;
      while (claro(b + 1, y) || claro(b + 2, y)) b++;
      larguras.push(b - a + 1);
    }
    const nova = Math.max(...larguras) / LARGURA_CARTA;
    return nova > u * 0.8 && nova < u * 1.6 ? nova : u;
  }

  function localizar(px) {
    const nums = acharNumeros(px).map((n) => ({ ...n, fim: fimDaCarta(px, n.cx, n.y, n.u) })).filter((n) => n.fim !== null)
      .map((n) => ({ ...n, u: escalaDaCarta(px, n.cx, n.fim, n.u) }));
    for (const dir of nums) {
      const u = dir.u, alvo = dir.cx - DISTANCIA * u;
      const esq = nums.find((n) => n !== dir && Math.abs(n.cx - alvo) < 25 * u && Math.abs(n.y - dir.y) < 40 * u);
      const fim = esq ? esq.fim : fimDaCarta(px, alvo, dir.y, u);
      if (fim === null || Math.abs(fim - dir.fim) > 8 * u || alvo < 0) continue;
      if (tinta(px, alvo - 150 * u, fim + 5 * u, alvo + 150 * u, fim + 26 * u) < 20) continue;
      const base = Math.max(dir.y + dir.h, esq ? esq.y + esq.h : 0) + 7 * u;
      const bloco = (cx, f) => ({ x: Math.max(0, cx - 158 * u), y: f + 5 * u, w: 316 * u, h: Math.min(px.height, base) - f - 5 * u });
      const numero = (n) => ({ x: Math.max(0, n.cx - 80 * u), y: n.y - 5 * u, w: 160 * u, h: 23 * u });
      return {
        u,
        esq: { bloco: bloco(alvo, fim), conhecida: Boolean(esq), numero: esq ? numero(esq) : null },
        dir: { bloco: bloco(dir.cx, dir.fim), conhecida: true, numero: numero(dir) },
      };
    }
    return null;
  }

  function marca(px, local) {
    let s = local.esq.conhecida ? 1 : 0;
    [local.esq.bloco, local.dir.bloco].forEach((b) => {
      for (let y = Math.round(b.y); y < b.y + b.h; y++) {
        for (let x = Math.round(b.x); x < b.x + b.w; x += 2) {
          if (px.data[(y * px.width + x) * 4 + 1] > 110) s = (s * 31 + (x - Math.round(b.x)) * 7 + y - Math.round(b.y)) % 1000000007;
        }
      }
    });
    return s;
  }

  function numeroDaLinha(l) {
    const m = l.trim().replace(/(\d)[.,\s](?=\d{3}\b)/g, '$1').match(/^\D{0,2}(\d+)\s*\S*$/);
    return m ? Number(m[1]) : null;
  }

  async function confirmarNumero(imagem, lado, u, primeiro) {
    const votos = primeiro === null ? [] : [primeiro];
    for (const [escala, contraste] of [[5, 1.6], [2.6, 1.35], [4.2, 1.2], [3, 1.8]]) {
      const linhas = await Texto.lerBloco(imagem, lado.numero, contraste, Math.max(1.3, escala / u));
      const valor = linhas.map(numeroDaLinha).find((v) => v !== null);
      if (valor === undefined) continue;
      if (votos.includes(valor)) return valor;
      votos.push(valor);
    }
    return null;
  }

  async function lerLado(imagem, lado, u) {
    const linhas = (await Texto.lerBloco(imagem, lado.bloco, 1.35, Math.max(1.5, Math.min(5, 3.5 / u)))).map((l) => l.trim()).filter((l) => /[\p{L}\p{N}]/u.test(l));
    const k = linhas.findIndex((l) => /cart[a-z]{1,3}\W*$/i.test(l));
    const nome = (k < 0 ? linhas.slice(0, lado.conhecida ? 0 : 1) : linhas.slice(0, k)).join(' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.!?)]+$/gu, '').trim();
    const cartas = nome && lado.numero ? await confirmarNumero(imagem, lado, u, k >= 0 ? numeroDaLinha(linhas[k]) : null) : null;
    return { nome, cartas };
  }

  async function ler(imagem, local) {
    const esq = await lerLado(imagem, local.esq, local.u);
    const dir = await lerLado(imagem, local.dir, local.u);
    if (!esq.nome || !dir.nome || dir.cartas === null || (local.esq.conhecida && esq.cartas === null)) return null;
    return { esq, dir, pergunta: !local.esq.conhecida };
  }

  function umaTroca(a, b) {
    if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 8 || a.replace(/\D/g, '') !== b.replace(/\D/g, '')) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    const x = a.slice(i), y = b.slice(i);
    return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1);
  }

  const diasEntre = (a, b) => Math.max(0, Math.round((new Date(b) - new Date(a)) / 86400000)) || 0;

  function achar(lista, carta) {
    const alvo = limpar(carta.nome);
    const iguais = lista.filter((c) => limpar(c.nome) === alvo);
    return iguais.length ? iguais : lista.filter((c) => umaTroca(limpar(c.nome), alvo));
  }

  function distanciaVisual(a, b, limite) {
    if (Math.abs(a.length - b.length) > limite) return Infinity;
    let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const nova = [i];
      for (let j = 1; j <= b.length; j++) {
        const x = a[i - 1], y = b[j - 1];
        const troca = x === y ? 0 : PARECIDAS.some((g) => g.includes(x) && g.includes(y)) ? 0.3 : 1;
        nova.push(Math.min(nova[j - 1] + 1, linha[j] + 1, linha[j - 1] + troca));
      }
      if (Math.min(...nova) > limite) return Infinity;
      linha = nova;
    }
    return linha[b.length] <= limite ? linha[b.length] : Infinity;
  }

  const visual = (t) => limpar(t).replace(/ /g, '').replace(/^el/, 'b');

  function parecido(a, b) {
    const x = visual(a), y = visual(b);
    if (x === y) return 0;
    if (Math.min(x.length, y.length) < 6 || x.replace(/\D/g, '') !== y.replace(/\D/g, '')) return Infinity;
    return distanciaVisual(x, y, Math.min(x.length, y.length) * 0.13);
  }

  function acharVistas(vistas, nome) {
    const alvo = limpar(nome);
    const iguais = vistas.filter((c) => limpar(c.nome) === alvo);
    if (iguais.length) return iguais;
    let menor = Infinity, achadas = [];
    vistas.forEach((c) => {
      const n = limpar(c.nome);
      const cortado = (c.nome.endsWith('…') && n.length >= 8) || (n.length >= NOME_CORTADO && alvo.length > n.length);
      const d = Math.min(parecido(c.nome, nome), cortado ? parecido(c.nome, alvo.slice(0, n.length)) : Infinity);
      if (d === Infinity || d > menor) return;
      if (d < menor) achadas = [];
      menor = d;
      achadas.push(c);
    });
    return achadas;
  }

  const duvidosa = (c) => !c.conferida && c.obra >= 1 && c.obra <= 9 && c.donos >= 100;

  function guardarVista(vistas, carta, dia) {
    const perto = (c) => c.obra === null || carta.obra === null || Math.abs(Math.log((c.obra + 3) / (carta.obra + 3))) < 0.35;
    const mesma = (c) => carta.antes && c.nome === carta.antes && c.donos === carta.donos && c.obra === carta.obra;
    const partida = (c) => !c.conferida && ((carta.obra >= 1000 && c.obra === Math.floor(carta.obra / 1000)) || (carta.manual && duvidosa(c)));
    const antes = vistas.find(mesma) || vistas.find((c) => partida(c) && limpar(c.nome) === limpar(carta.nome)) || vistas.find((c) => partida(c) && parecido(c.nome, carta.nome) < Infinity)
      || vistas.find((c) => limpar(c.nome) === limpar(carta.nome) && perto(c))
      || vistas.find((c) => perto(c) && Math.abs(c.donos - carta.donos) <= 3 && Math.abs(c.querem - carta.querem) <= 1 && parecido(c.nome, carta.nome) < Infinity);
    if (antes && antes.manual === dia && !carta.manual) return vistas;
    const manter = antes && (antes.certeza || 0) > (carta.certeza || 0);
    const nova = { nome: manter ? antes.nome : carta.nome, certeza: manter ? antes.certeza : carta.certeza || 0, donos: carta.donos, querem: carta.querem, obra: carta.obra, dia, conferida: true };
    if (carta.manual) nova.manual = dia;
    return antes ? vistas.map((c) => (c === antes ? nova : c)) : [...vistas, nova];
  }

  const media = (v) => v.reduce((s, x) => s + x, 0) / v.length;

  function copiasPorDono(lista, vistas) {
    const razoes = lista.flatMap((c) => {
      const v = acharVistas(vistas, c.nome);
      return v.length === 1 && v[0].donos > 0 && c.cartas >= v[0].donos * 0.9 ? [Math.log(c.cartas / v[0].donos)] : [];
    });
    const centro = (razoes.reduce((s, r) => s + r, 0) + RAZAO_INICIAL * 2) / (razoes.length + 2);
    const variancia = (razoes.reduce((s, r) => s + (r - centro) ** 2, 0) + DESVIO_RAZAO ** 2 * 4) / (razoes.length + 4);
    return { centro, desvio: Math.sqrt(variancia * (1 + 1 / (razoes.length + 1))), pares: razoes.length };
  }

  function guardar(lista, carta, dia) {
    const distancia = (c) => Math.abs(Math.log(Math.max(1, c.cartas) / Math.max(1, carta.cartas)));
    const antes = achar(lista, carta).sort((a, b) => distancia(a) - distancia(b))[0];
    const outra = antes && distancia(antes) > Math.log(MESMO_NOME) && diasEntre(antes.dia, dia) <= DIAS_MESMO_NOME;
    if (!antes || outra) return [...lista, { nome: carta.nome, cartas: carta.cartas, dia }];
    return lista.map((c) => (c === antes ? { ...c, cartas: carta.cartas, dia } : c));
  }

  function acumulada(z) {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const p = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return z > 0 ? 1 - p : p;
  }

  function sugerir(lista, esq, dir, hoje, vistas = []) {
    const conhecidas = achar(lista, esq);
    const alvo = Math.log(Math.max(1, dir.cartas));
    if (conhecidas.length) {
      const dias = Math.max(...conhecidas.map((c) => diasEntre(c.dia, hoje)));
      const chance = conhecidas.reduce((s, c) => s + acumulada((Math.log(Math.max(1, c.cartas)) - alvo) / (0.03 + Math.min(0.3, diasEntre(c.dia, hoje) * 0.01))), 0) / conhecidas.length;
      return { mais: chance >= 0.5, chance: Math.max(chance, 1 - chance), conhecidas, dias };
    }
    const certas = vistas.filter((v) => !duvidosa(v));
    const daColecao = acharVistas(certas, esq.nome).filter((v) => v.donos > 0);
    if (daColecao.length) {
      const razao = copiasPorDono(lista, certas);
      const chance = media(daColecao.map((v) => (v.donos > dir.cartas ? 0.98 : Math.max(1 - CHANCE_MAXIMA, Math.min(CHANCE_MAXIMA, acumulada((Math.log(v.donos) + razao.centro - alvo) / razao.desvio))))));
      return { mais: chance >= 0.5, chance: Math.max(chance, 1 - chance), conhecidas, daColecao, pares: razao.pares, estimativa: Math.round(Math.exp(media(daColecao.map((v) => Math.log(v.donos))) + razao.centro)) };
    }
    const logs = lista.map((c) => Math.log(Math.max(1, c.cartas)));
    const centro = (logs.reduce((s, v) => s + v, 0) + MEDIA_INICIAL * 3) / (logs.length + 3);
    const variancia = (logs.reduce((s, v) => s + (v - centro) ** 2, 0) + DESVIO_INICIAL ** 2 * 5) / (logs.length + 5);
    const chance = acumulada((centro - alvo) / Math.sqrt(variancia));
    return { mais: chance >= 0.5, chance: Math.max(chance, 1 - chance), conhecidas, base: lista.length, estimativa: Math.round(Math.exp(centro)) };
  }

  function lerLista(texto) {
    return texto.split('\n').map((l) => l.trim().match(/^(.*?\D)[\s;:,\t-]+(\d[\d.]*)\s*(?:cartas?)?$/i)).filter(Boolean)
      .map((m) => ({ nome: m[1].replace(/[\s;:,-]+$/, '').trim(), cartas: Number(m[2].replace(/\./g, '')) })).filter((c) => c.nome);
  }

  return { limpar, acharVistas, localizar, marca, ler, achar, guardar, guardarVista, duvidosa, sugerir, lerLista };
})();
