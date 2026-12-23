const Jogos = (() => {
  const CHAVE = 'anotador-jogos';
  const MAX_CARTAS = 60;
  const INTERVALO_LEITURA = 300;
  const LIMIAR_MESMA = 14;
  const LIMIAR_FOTO = 30;
  const FOTO_COLS = 10, FOTO_LINS = 12;

  const $ = (s) => document.querySelector(s);
  const dados = Object.assign({ aba: 'memoria', baseArena: [], triosArena: [], criterioDuelo: 'soma', colecao: [], lidas: 0, album: [], areaFoto: null }, carregar());

  let imagem = null;
  let ultimaLeitura = 0;
  let leituraAnterior = '';
  let arena = null;
  let foto = null;
  let marcandoFoto = false;
  let inicio = null;
  let selecao = null;
  let aoTrocar = () => {};

  function carregar() {
    try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (e) { return {}; }
  }

  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(dados)); return true; } catch (e) { status('Não consegui salvar (armazenamento cheio?)'); return false; }
  }

  function status(t) { $('#status').textContent = t; }

  function pixels(img) {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0);
    return cx.getImageData(0, 0, c.width, c.height);
  }

  function dentro(r) {
    return r.x >= -2 && r.y >= -2 && r.x + r.w <= imagem.width + 2 && r.y + r.h <= imagem.height + 2;
  }

  function pontos(c, criterio) {
    const soma = c.forca + c.fama + c.desejo;
    return criterio === 'soma' ? soma : c[criterio] * 1000 + soma;
  }

  function elemento(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  function cartao(c, destaque) {
    const d = elemento('div', 'carta' + (destaque ? ' melhor' : ''));
    if (c.img) {
      const i = elemento('img');
      i.src = c.img;
      d.appendChild(i);
    }
    const v = elemento('div', 'valores');
    [['For', c.forca], ['Fam', c.fama], ['Des', c.desejo]].forEach(([n, x]) => {
      const s = elemento('span', '', `${n} `);
      s.appendChild(elemento('b', '', x));
      v.appendChild(s);
    });
    d.append(v, elemento('div', 'soma', `Soma ${c.forca + c.fama + c.desejo}`));
    return d;
  }

  function lerArena(img, nums) {
    const t = Leitor.trincasVerticais(nums);
    if (t.length === 1) {
      const vez = Arena.lerVez(img, t[0]);
      return vez && { tipo: 'batalha', vez, cartas: [{ ...t[0], x: t[0].dir }] };
    }
    if (t.length !== 3) return null;
    const p1 = t[1].dir - t[0].dir, p2 = t[2].dir - t[1].dir;
    if (Math.abs(p1 - p2) > p1 * 0.06 || Math.abs(t[0].y - t[2].y) > t[0].h) return null;
    const p = (p1 + p2) / 2;
    const cartas = t.map((c) => ({ forca: c.forca, fama: c.fama, desejo: c.desejo, area: { x: c.dir - p * 0.89, y: c.y - p * 1.43, w: p * 0.89, h: p * 1.38 } }));
    return { tipo: 'escolha', posicao: Arena.lerPosicao(img, t), cartas };
  }

  function lerColecao(nums) {
    const t = Leitor.trincasHorizontais(nums);
    if (!t.length) return [];
    const alturas = t.map((c) => c.h).sort((a, b) => a - b);
    const h = alturas[Math.floor(alturas.length / 2)];
    return t
      .filter((c) => Math.abs(c.h - h) <= 1)
      .map((c) => ({ forca: c.forca, fama: c.fama, desejo: c.desejo, area: { x: c.cx - c.passo * 1.55, y: c.y - c.passo * 5.45, w: c.passo * 3.1, h: c.passo * 4.75 } }));
  }

  function baseArena() {
    return [...Arena.INICIAL, ...dados.baseArena];
  }

  function aprenderArena(cartas) {
    const chave = cartas.map((c) => [c.forca, c.fama, c.desejo].join()).join('|');
    const inicial = Arena.INICIAL.map((c) => [c.forca, c.fama, c.desejo].join()).join('|');
    if (inicial.includes(chave) || dados.triosArena.includes(chave)) return;
    dados.triosArena = [...dados.triosArena, chave].slice(-150);
    dados.baseArena = [...dados.baseArena, ...cartas.map(({ forca, fama, desejo }) => ({ forca, fama, desejo }))].slice(-450);
    salvar();
  }

  function renderArena() {
    const box = $('#arenaCartas');
    const dica = $('#arenaDica');
    const extra = $('#arenaExtra');
    box.innerHTML = '';
    extra.textContent = '';
    if (!arena) {
      dica.textContent = 'Capture na escolha das cartas ou na batalha. Os números de Força, Fama e Desejo precisam estar visíveis.';
      return;
    }
    const base = baseArena();
    const pct = (x) => `${Math.round(x * 100)}%`;
    const rodape = `Chances estimadas com ${base.length} cartas da Arena já vistas; melhoram conforme você joga.`;

    if (arena.tipo === 'batalha') {
      const c = arena.cartas[0];
      const ordem = Arena.melhorAtributo(c, base);
      box.appendChild(cartao(c, true));
      dica.textContent = arena.vez === 'minha'
        ? `💡 Sua vez: escolha ${ordem[0].nome} (${c[ordem[0].atributo]}), chance de ${pct(ordem[0].chance)}.`
        : '⏳ Vez do adversário: ele escolhe o atributo.';
      extra.textContent = `${arena.vez === 'minha' ? `${ordem.map((o) => `${o.nome} ${pct(o.chance)}`).join(' · ')}. ` : ''}${rodape}`;
      return;
    }

    const manual = Number($('#posicaoArena').value);
    const posicao = manual || arena.posicao;
    const notas = arena.cartas.map((c) => Arena.nota(c, posicao, base));
    const max = Math.max(...notas);
    const k = notas.indexOf(max);
    const c = arena.cartas[k];
    const lugar = ['esquerda', 'meio', 'direita'][k];
    arena.cartas.forEach((x, i) => {
      const d = cartao(x, i === k);
      d.appendChild(elemento('div', 'dica', `Chance ${pct(notas[i])}`));
      box.appendChild(d);
    });
    if (!posicao) dica.textContent = `💡 Carta ${k + 1} (${lugar}). Não vi qual é a escolha: mostre a fileira do time embaixo ou selecione o número.`;
    else if (Arena.minhaVez(posicao)) {
      const a = Arena.melhorAtributo(c, base)[0];
      dica.textContent = `💡 Escolha ${posicao}: carta ${k + 1} (${lugar}). Nessa rodada você escolhe o atributo, e o melhor dela é ${a.nome} (${c[a.atributo]}).`;
    } else dica.textContent = `💡 Escolha ${posicao}: carta ${k + 1} (${lugar}). Nessa rodada quem escolhe é o adversário, e ela é a que melhor se defende.`;
    extra.textContent = `${Arena.valeTrocar(max, posicao, base) ? 'As 3 estão fracas: se ainda tiver troca, vale usar. ' : ''}${rodape}`;
  }

  function mesma(a, b) {
    return a.forca === b.forca && a.fama === b.fama && a.desejo === b.desejo && Visao.semelhanca(a.cinza, b.cinza) <= LIMIAR_MESMA;
  }

  function enxugar() {
    const manter = new Set();
    ['soma', 'forca', 'fama', 'desejo'].forEach((k) => {
      [...dados.colecao].sort((a, b) => pontos(b, k) - pontos(a, k)).slice(0, MAX_CARTAS / 4).forEach((c) => manter.add(c));
    });
    dados.colecao = dados.colecao.filter((c) => manter.has(c));
  }

  function guardarColecao(cartas) {
    let novas = 0;
    cartas.forEach((c) => {
      if (!dentro(c.area)) return;
      const nova = { forca: c.forca, fama: c.fama, desejo: c.desejo, cinza: Visao.assinatura(imagem, { x: c.area.x + c.area.w * 0.1, y: c.area.y + c.area.h * 0.6, w: c.area.w * 0.8, h: c.area.h * 0.34 }).cinza };
      if (dados.colecao.some((o) => mesma(o, nova))) return;
      nova.img = Visao.recorte(imagem, c.area, 90);
      dados.colecao.push(nova);
      novas++;
    });
    if (!novas) return 0;
    enxugar();
    salvar();
    renderDuelo();
    return novas;
  }

  function renderDuelo() {
    const box = $('#dueloCartas');
    box.innerHTML = '';
    const ordem = [...dados.colecao].sort((a, b) => pontos(b, dados.criterioDuelo) - pontos(a, dados.criterioDuelo));
    ordem.slice(0, 5).forEach((c) => box.appendChild(cartao(c, true)));
    const reservas = $('#dueloReservas');
    reservas.innerHTML = '';
    ordem.slice(5, 10).forEach((c) => reservas.appendChild(cartao(c, false)));
    $('#dueloReservasTitulo').hidden = ordem.length <= 5;
    $('#dueloDica').textContent = ordem.length
      ? '💡 Melhores 5 entre as cartas que já passaram na tela. A lista do jogo vem da maior Força para a menor: use a Força para achar a página.'
      : 'Abra "Escolher 5 cartas", ligue o Ao vivo e vá passando as páginas. Só conta a carta que aparecer inteira, com os números.';
  }

  function assinaturaFoto(fonte, r) {
    const c = document.createElement('canvas');
    c.width = FOTO_COLS * 12;
    c.height = FOTO_LINS * 12;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.imageSmoothingQuality = 'high';
    cx.drawImage(fonte, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    const d = cx.getImageData(0, 0, c.width, c.height).data;
    const v = new Array(FOTO_COLS * FOTO_LINS * 3).fill(0);
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const k = (Math.floor(y / 12) * FOTO_COLS + Math.floor(x / 12)) * 3, i = (y * c.width + x) * 4;
        for (let q = 0; q < 3; q++) v[k + q] += d[i + q] / 144;
      }
    }
    return v.map(Math.round);
  }

  function normal(t) {
    return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  function renderQuem() {
    const box = $('#quemLista');
    box.innerHTML = '';
    $('#quemTotal').textContent = `${dados.album.length} personagem(ns) no álbum`;
    const filtros = $('#quemFiltro').value.split(',').map(normal).filter(Boolean);
    let lista = dados.album.map((p) => ({ p, d: foto ? Visao.distancia(foto.v, p.v) : null }));
    if (filtros.length) lista = lista.filter(({ p }) => filtros.some((f) => normal(p.obra).includes(f) || normal(p.nome).includes(f)));
    if (foto) lista.sort((a, b) => a.d - b.d);
    else lista.reverse();
    const melhor = foto && lista.length && lista[0].d <= LIMIAR_FOTO ? lista[0] : null;
    $('#quemDica').textContent = !dados.areaFoto
      ? 'Rascunho: clique em "Marcar foto" e arraste um retângulo em volta da foto do personagem.'
      : !foto
        ? 'Capture durante o jogo para comparar a foto com o álbum.'
        : melhor
          ? `💡 Parece ${melhor.p.nome} (${melhor.p.obra || 'obra não anotada'}). Confira antes de responder.`
          : 'Ninguém parecido no álbum. Quando o jogo mostrar a resposta, capture e salve.';
    lista.slice(0, 8).forEach(({ p, d }) => {
      const l = elemento('div', 'pessoa' + (melhor && melhor.p === p ? ' melhor' : ''));
      const i = elemento('img');
      i.src = p.img;
      const t = elemento('div', 'texto');
      t.append(elemento('b', '', p.nome), elemento('span', 'dica', p.obra + (d === null ? '' : ` · diferença ${Math.round(d)}`)));
      const x = elemento('button', '', '×');
      x.title = 'Apagar do álbum';
      x.onclick = () => {
        if (!confirm(`Apagar ${p.nome} do álbum?`)) return;
        dados.album = dados.album.filter((o) => o !== p);
        salvar();
        renderQuem();
      };
      l.append(i, t, x);
      box.appendChild(l);
    });
  }

  function desenharFoto() {
    if (!imagem) return;
    const tela = $('#telaFoto');
    tela.width = imagem.width;
    tela.height = imagem.height;
    const cx = tela.getContext('2d');
    cx.drawImage(imagem, 0, 0);
    const a = selecao || dados.areaFoto;
    if (!a) return;
    cx.strokeStyle = '#ff7a1a';
    cx.lineWidth = Math.max(2, imagem.width / 300);
    cx.strokeRect(a.x, a.y, a.w, a.h);
  }

  function lerFoto() {
    const a = dados.areaFoto;
    if (!a || !imagem) return false;
    if (a.larguraTela !== imagem.width || a.alturaTela !== imagem.height) {
      foto = null;
      status('O tamanho da janela mudou: marque a foto de novo.');
      return false;
    }
    foto = { v: assinaturaFoto(imagem, a), img: Visao.recorte(imagem, a, 110) };
    $('#quemFoto').src = foto.img;
    $('#quemFoto').hidden = false;
    return true;
  }

  function processar(nova, continuo) {
    const agora = Date.now();
    if (continuo && agora - ultimaLeitura < INTERVALO_LEITURA) return;
    ultimaLeitura = agora;
    imagem = nova;

    if (dados.aba === 'quem') {
      if (marcandoFoto) return;
      if (!continuo) desenharFoto();
      if (lerFoto() && !continuo) status('Foto comparada com o álbum.');
      renderQuem();
      return;
    }

    const px = pixels(imagem);
    const nums = Leitor.lerNumeros(px);
    const lido = dados.aba === 'arena' ? lerArena(px, nums) : null;
    const cartas = dados.aba === 'arena' ? lido && lido.cartas : lerColecao(nums);
    const chave = (cartas || []).map((c) => [c.forca, c.fama, c.desejo, Math.round((c.area ? c.area.x : c.x) / 3), Math.round((c.area ? c.area.y : c.y) / 3)].join()).join('|') + (lido ? `${lido.vez}${lido.posicao}` : '');
    const estavel = chave === leituraAnterior;
    leituraAnterior = chave;
    if (continuo && !estavel) return;

    if (dados.aba === 'arena') {
      if (!lido) {
        if (!continuo) status('Não achei os números da Arena. Deixe Força, Fama e Desejo visíveis.');
        return;
      }
      const resumo = (l) => l && [l.tipo, l.vez, l.posicao, ...l.cartas.map((c) => [c.forca, c.fama, c.desejo].join())].join('|');
      if (continuo && resumo(arena) === resumo(lido)) return;
      arena = { ...lido, cartas: cartas.map((c) => ({ ...c, img: c.area && dentro(c.area) ? Visao.recorte(imagem, c.area, 110) : null })) };
      if (arena.tipo === 'escolha') aprenderArena(cartas);
      renderArena();
      status(arena.tipo === 'escolha' ? 'Cartas da Arena lidas.' : 'Batalha lida.');
      return;
    }
    if (!cartas.length) {
      if (!continuo) status('Não achei cartas com FOR, FAM e DES nessa tela.');
      return;
    }
    const inteiras = cartas.filter((c) => dentro(c.area)).length;
    const novas = guardarColecao(cartas);
    if (!continuo || novas) status(`${inteiras} carta(s) lida(s) nesta tela.`);
  }

  function trocar(aba) {
    dados.aba = aba;
    leituraAnterior = '';
    salvar();
    document.querySelectorAll('[data-aba]').forEach((b) => b.classList.toggle('ativo', b.dataset.aba === aba));
    document.querySelectorAll('[data-painel]').forEach((p) => { p.hidden = p.dataset.painel !== aba; });
    status('');
    aoTrocar(aba);
  }

  function ponto(e) {
    const t = $('#telaFoto'), r = t.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (t.width / r.width), y: (e.clientY - r.top) * (t.height / r.height) };
  }

  $('#telaFoto').addEventListener('mousedown', (e) => {
    if (marcandoFoto) inicio = ponto(e);
  });
  window.addEventListener('mousemove', (e) => {
    if (!inicio) return;
    const p = ponto(e);
    selecao = { x: Math.min(inicio.x, p.x), y: Math.min(inicio.y, p.y), w: Math.abs(p.x - inicio.x), h: Math.abs(p.y - inicio.y) };
    desenharFoto();
  });
  window.addEventListener('mouseup', () => {
    if (!inicio) return;
    inicio = null;
    if (selecao && selecao.w > 20 && selecao.h > 20) {
      dados.areaFoto = { ...selecao, larguraTela: imagem.width, alturaTela: imagem.height };
      marcandoFoto = false;
      $('#btnMarcarFoto').classList.remove('ativo');
      salvar();
      lerFoto();
      status('Foto marcada. Se rolar a página, marque de novo.');
    }
    selecao = null;
    desenharFoto();
    renderQuem();
  });

  document.querySelectorAll('[data-aba]').forEach((b) => { b.onclick = () => trocar(b.dataset.aba); });
  $('#posicaoArena').onchange = renderArena;
  $('#criterioDuelo').value = dados.criterioDuelo;
  $('#criterioDuelo').onchange = (e) => { dados.criterioDuelo = e.target.value; salvar(); renderDuelo(); };
  $('#btnLimparDuelo').onclick = () => {
    if (!confirm('Apagar as cartas lidas do Duelo?')) return;
    dados.colecao = [];
    salvar();
    renderDuelo();
  };
  $('#quemFiltro').oninput = renderQuem;
  $('#quemForm').onsubmit = (e) => {
    e.preventDefault();
    const nome = $('#quemNome').value.trim(), obra = $('#quemObra').value.trim();
    if (!foto) return status('Marque a foto e capture antes de salvar.');
    if (!nome) return status('Digite o nome do personagem.');
    dados.album.push({ nome, obra, v: foto.v, img: foto.img });
    if (!salvar()) {
      dados.album.pop();
      return;
    }
    $('#quemNome').value = '';
    $('#quemObra').value = '';
    renderQuem();
    status(`${nome} salvo no álbum.`);
  };

  function iniciarMarcacaoFoto() {
    marcandoFoto = true;
    $('#btnMarcarFoto').classList.add('ativo');
    desenharFoto();
    status('Arraste um retângulo em volta só da foto, na imagem abaixo.');
  }

  renderArena();
  renderDuelo();
  renderQuem();

  return {
    atual: () => dados.aba,
    processar,
    iniciar: (fn) => { aoTrocar = fn; trocar(dados.aba); },
    iniciarMarcacaoFoto,
    temImagem: () => Boolean(imagem),
  };
})();
