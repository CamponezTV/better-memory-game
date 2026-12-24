const Jogos = (() => {
  const CHAVE = 'anotador-jogos';
  const MAX_CARTAS = 60;
  const INTERVALO_LEITURA = 300;
  const LIMIAR_MESMA = 14;
  const LIMIAR_FOTO = 20;
  const LIMIAR_EXTRA = 12;
  const CORTE_PIXELADA = 0.75;

  const $ = (s) => document.querySelector(s);
  const dados = Object.assign({ aba: 'memoria', baseArena: [], triosArena: [], rodadasArena: [], partidaArena: 1, batalhaArena: 1, criterioDuelo: 'soma', colecao: [], lidas: 0, album: [], obras: {}, obraDia: null, obrasAnotadas: {}, cartasMais: [], cartasVistas: [], placarMais: { certos: 0, total: 0 } }, carregar());

  let imagem = null;
  let ultimaLeitura = 0;
  let leituraAnterior = '';
  let arena = null;
  let faixaLida = null;
  let lendoFaixa = false;
  let falhasFaixa = 0;
  let vistaNaBatalha = [];
  let foto = null;
  if (dados.versaoObras !== 2) Object.assign(dados, { obras: {}, versaoObras: 2 });
  if (dados.obrasExtras) {
    dados.obrasExtras.forEach((o) => { dados.obrasAnotadas[`${Obra.limpar(o.nome)}|${o.formato}`] = o; });
    delete dados.obrasExtras;
  }
  let vistosMudae = [];
  let lendoObras = false;
  let etiquetasLidas = '';
  let obrasAutomaticas = '';
  let marcandoFoto = false;
  let inicio = null;
  let selecao = null;
  let aoTrocar = () => {};
  let avisoArena = false;
  let chaveArena = '';
  let textoMais = '';
  const noDuelo = new WeakSet();

  function carregar() {
    try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (e) { return {}; }
  }

  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(dados)); return true; } catch (e) { status('Não consegui salvar (armazenamento cheio?)'); return false; }
  }

  function status(t) {
    avisoArena = false;
    $('#status').textContent = t;
  }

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

  function ladoALado(t) {
    if (t.length !== 2 || Math.abs(t[0].y - t[1].y) > t[0].h) return false;
    const vao = (t[1].dir - t[0].dir) / t[0].passo;
    return vao > 12.5 && vao < 17;
  }

  function rodadasArena() {
    return [...Arena.RODADAS_INICIAIS, ...dados.rodadasArena];
  }

  function guardarRodada(r) {
    const ultima = dados.rodadasArena[dados.rodadasArena.length - 1];
    const daPartida = ultima && ultima.partida === dados.partidaArena ? ultima : null;
    if (daPartida && ['rodada', 'atributo', 'meu', 'dele'].every((k) => daPartida[k] === r[k])) return false;
    if (!daPartida) dados.batalhaArena = 1;
    else if (r.rodada <= daPartida.rodada) dados.batalhaArena = daPartida.batalha + 1;
    const vista = [...vistaNaBatalha].reverse().find((v) => v[r.atributo] === r.meu && v.rodada !== r.rodada + 1);
    dados.rodadasArena = [...dados.rodadasArena, {
      ...r,
      partida: dados.partidaArena,
      batalha: dados.batalhaArena,
      quem: vista ? vista.vez : null,
      carta: vista ? { forca: vista.forca, fama: vista.fama, desejo: vista.desejo } : null,
    }].slice(-300);
    salvar();
    return true;
  }

  async function lerResultado(img, px, trinca) {
    const f = Arena.faixaResultado(trinca);
    if (lendoFaixa || f.x < 0 || f.y < 0 || f.x + f.w > img.width) return;
    let marca = 0;
    for (let y = Math.round(f.y); y < f.y + f.h; y++) {
      for (let x = Math.round(f.x); x < f.x + f.w; x++) {
        const i = (y * img.width + x) * 4;
        if (Math.max(px.data[i], px.data[i + 1]) > 120) marca = (marca * 31 + Math.round(x - f.x) * 7 + Math.round(y - f.y)) % 1000000007;
      }
    }
    if (!marca || marca === faixaLida) return;
    lendoFaixa = true;
    try {
      const r = Arena.interpretarResultado(await Texto.lerFaixa(img, f));
      if (r) {
        faixaLida = marca;
        falhasFaixa = 0;
        const atual = vistaNaBatalha[vistaNaBatalha.length - 1];
        if (atual && !atual.rodada && (vistaNaBatalha.length > 1 || atual[r.atributo] !== r.meu)) atual.rodada = r.rodada + 1;
        if (guardarRodada(r)) renderArena();
      } else if (++falhasFaixa >= 4) {
        faixaLida = marca;
        falhasFaixa = 0;
      }
    } catch (e) {
      status(`Não consegui ler o resultado da rodada: ${e && e.message ? e.message : e}`);
    } finally {
      lendoFaixa = false;
    }
  }

  function verCartaNaBatalha(c, vez) {
    const u = vistaNaBatalha[vistaNaBatalha.length - 1];
    if (u && u.forca === c.forca && u.fama === c.fama && u.desejo === c.desejo) {
      u.vez = vez;
      return;
    }
    vistaNaBatalha = [...vistaNaBatalha, { forca: c.forca, fama: c.fama, desejo: c.desejo, vez, rodada: 0 }].slice(-3);
  }

  function listarRodadas(box) {
    const desta = dados.rodadasArena.filter((r) => r.partida === dados.partidaArena);
    if (!desta.length) return;
    const lista = elemento('div', 'rodadas');
    lista.appendChild(elemento('b', '', 'Nesta partida'));
    box.appendChild(lista);
    desta.slice(-15).forEach((r) => {
      const fim = r.meu > r.dele ? Ui.icone('certo', 'positivo') : r.meu === r.dele ? Ui.icone('traco') : Ui.icone('fechar', 'negativo');
      const resultado = r.meu > r.dele ? 'venceu' : r.meu === r.dele ? 'empatou' : 'perdeu';
      const quem = r.quem === 'minha' ? ' · você escolheu' : r.quem === 'dele' ? ' · ele escolheu' : '';
      const l = elemento('div', 'rodada');
      l.append(fim, elemento('span', '', `Batalha ${r.batalha}, rodada ${r.rodada}: ${resultado} com ${Arena.NOMES[r.atributo]} ${r.meu} × ${r.dele}${quem}`));
      lista.appendChild(l);
    });
  }

  function lerArena(img, nums) {
    const t = Leitor.trincasVerticais(nums);
    if (t.length === 1 || ladoALado(t)) {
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
    const chave = JSON.stringify(arena && [arena.tipo, arena.cartas.map((c) => [c.forca, c.fama, c.desejo])]);
    const mudou = chave !== chaveArena;
    chaveArena = chave;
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
    const rodadas = rodadasArena();
    const pct = (x) => `${Math.round(x * 100)}%`;
    const rodape = `Chances estimadas com ${base.length} cartas e ${rodadas.length} rodadas já vistas; melhoram conforme você joga.`;

    if (arena.tipo === 'batalha') {
      const c = arena.cartas[0];
      const ordem = Arena.melhorAtributo(c, base, rodadas, dados.partidaArena);
      const lembradas = Arena.lembrancas(c, rodadas, dados.partidaArena);
      const antes = lembradas.slice(-1)[0];
      const { escolha, motivo } = Arena.escolherAtributo(ordem, lembradas);
      const memoria = antes ? ` Na batalha ${antes.batalha}, esta carta ${antes.meu > antes.dele ? 'venceu' : antes.meu === antes.dele ? 'empatou' : 'perdeu'} com ${Arena.NOMES[antes.atributo]} (${antes.meu} × ${antes.dele}).` : '';
      box.appendChild(cartao(c, true));
      dica.textContent = arena.vez === 'minha'
        ? `Sua vez: escolha ${escolha.nome} (${c[escolha.atributo]}), chance de ${pct(escolha.chance)}.${memoria}${motivo}`
        : `Vez do adversário: ele escolhe o atributo.${memoria}`;
      if (arena.vez === 'minha') {
        const barras = elemento('div', 'chances');
        barras.append(...ordem.map((o) => Ui.barra(o.nome, o.chance, o.atributo === escolha.atributo)));
        extra.appendChild(barras);
      }
      extra.appendChild(elemento('div', '', rodape));
      if (mudou) Anima.distribuir(box.children);
      listarRodadas(extra);
      return;
    }

    const manual = Number($('#posicaoArena').value);
    const posicao = manual || arena.posicao;
    const notas = arena.cartas.map((c) => Arena.nota(c, posicao, base, rodadas));
    const max = Math.max(...notas);
    const k = notas.indexOf(max);
    const c = arena.cartas[k];
    const lugar = ['esquerda', 'meio', 'direita'][k];
    arena.cartas.forEach((x, i) => {
      const d = cartao(x, i === k);
      d.appendChild(Ui.barra('', notas[i], i === k));
      box.appendChild(d);
    });
    if (mudou) Anima.distribuir(box.children);
    if (!posicao) dica.textContent = `Carta ${k + 1} (${lugar}). Não vi qual é a escolha: mostre a fileira do time embaixo ou selecione o número.`;
    else if (Arena.minhaVez(posicao)) {
      const a = Arena.melhorAtributo(c, base, rodadas)[0];
      dica.textContent = `Escolha ${posicao}: carta ${k + 1} (${lugar}). Nessa rodada você escolhe o atributo, e o melhor dela é ${a.nome} (${c[a.atributo]}).`;
    } else dica.textContent = `Escolha ${posicao}: carta ${k + 1} (${lugar}). Nessa rodada quem escolhe é o adversário, e ela é a que melhor se defende.`;
    extra.textContent = `${Arena.valeTrocar(max, posicao, base, rodadas) ? 'As 3 estão fracas: se ainda tiver troca, vale usar. ' : ''}${rodape}`;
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
    const novas = [];
    const por = (alvo, c, destaque) => {
      const d = cartao(c, destaque);
      alvo.appendChild(d);
      if (!noDuelo.has(c)) novas.push(d);
      noDuelo.add(c);
    };
    ordem.slice(0, 5).forEach((c) => por(box, c, true));
    const reservas = $('#dueloReservas');
    reservas.innerHTML = '';
    ordem.slice(5, 10).forEach((c) => por(reservas, c, false));
    Anima.distribuir(novas);
    $('#dueloReservasTitulo').hidden = ordem.length <= 5;
    $('#dueloDica').textContent = ordem.length
      ? 'Melhores 5 entre as cartas que já passaram na tela. A lista do jogo vem da maior Força para a menor: use a Força para achar a página.'
      : 'Abra "Escolher 5 cartas", ligue o Ao vivo e vá passando as páginas. Só conta a carta que aparecer inteira, com os números.';
  }

  function normal(t) {
    return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  function linhaPessoa(img, nome, detalhe, destaque, aoApagar) {
    const l = elemento('div', 'pessoa' + (destaque ? ' melhor' : ''));
    const i = elemento('img');
    i.src = img;
    const t = elemento('div', 'texto');
    t.append(elemento('b', '', nome), elemento('span', 'dica', detalhe));
    l.append(i, t);
    if (aoApagar) l.appendChild(Ui.botaoIcone('lixeira', 'Apagar do álbum', aoApagar));
    return l;
  }

  const bateu = (c) => c.d <= (c.extra ? LIMIAR_EXTRA : LIMIAR_FOTO);

  function renderQuem() {
    const album = dados.album
      .map((p) => ({ p, d: foto ? Quem.diferenca(foto.v, p.v) : Infinity }))
      .sort((a, b) => a.d - b.d);
    const conhecido = album.length && album[0].d <= LIMIAR_FOTO ? album[0].p : null;
    const melhor = vistosMudae.find(bateu) || null;

    $('#quemDica').textContent = !foto
      ? 'Abra o Quem é?, com a foto inteira na tela, e capture ou ligue o Auto.'
      : conhecido
        ? `Já está no álbum: ${conhecido.nome}${conhecido.obra ? ` (${conhecido.obra})` : ''}.`
        : melhor
          ? melhor.nome ? `Parece ${melhor.nome} (${melhor.obra})${melhor.extra ? `, na foto extra ${melhor.extra}` : ''}.` : 'Achei uma muito parecida: o nome está na imagem abaixo.'
          : vistosMudae.length
            ? 'Nenhuma bateu com a foto. Tente outra obra.'
            : 'Foto guardada. Quando as obras aparecerem no jogo, elas entram aqui sozinhas. Depois é só clicar em "Achar no Mudae".';

    const box = $('#quemMudae');
    box.innerHTML = '';
    vistosMudae.slice(0, 3).forEach((c) => {
      const d = elemento('div', 'carta' + (c === melhor ? ' melhor' : ''));
      const i = elemento('img');
      i.src = c.img;
      d.appendChild(i);
      if (c.nome) d.appendChild(elemento('div', 'soma', c.nome));
      d.appendChild(elemento('div', 'dica', bateu(c) ? 'Muito parecida' : `Diferença ${Math.round(c.d)}`));
      box.appendChild(d);
    });

    $('#quemTotal').textContent = `Álbum (${dados.album.length})`;
    const filtro = normal($('#quemFiltro').value);
    const lista = $('#quemLista');
    lista.innerHTML = '';
    album.filter(({ p }) => !filtro || normal(`${p.nome} ${p.obra}`).includes(filtro)).slice(0, 8).forEach(({ p }) => {
      lista.appendChild(linhaPessoa(p.img, p.nome, p.obra, p === conhecido, async () => {
        if (!(await Ui.confirmar(`Apagar ${p.nome}?`, 'A foto e o nome saem do álbum. Não dá para desfazer.', 'Apagar'))) return;
        dados.album = dados.album.filter((o) => o !== p);
        salvar();
        renderQuem();
      }));
    });
  }

  function guardarFoto(r, forcar) {
    const v = Quem.assinatura(imagem, r);
    const mesmaFoto = foto && Quem.diferenca(foto.v, v) <= LIMIAR_FOTO;
    if (!mesmaFoto && !forcar && Quem.pixelada(imagem, r) < CORTE_PIXELADA) return false;
    if (!mesmaFoto) {
      vistosMudae = [];
      etiquetasLidas = '';
      $('#quemNome').value = '';
      if ($('#quemObra').value === obrasAutomaticas) $('#quemObra').value = '';
    }
    foto = { v, img: Visao.recorte(imagem, r, 110) };
    vistosMudae.forEach((c) => { if (c.variantes) c.d = Quem.menorDiferenca(v, c.variantes); });
    vistosMudae.sort((a, b) => a.d - b.d);
    $('#quemFoto').src = foto.img;
    $('#quemFoto').hidden = false;
    return true;
  }

  function compararMudae() {
    if (!foto) return 0;
    const cartas = Quem.acharCartas(imagem);
    cartas.forEach((r) => {
      const variantes = Quem.variantes(imagem, r);
      const d = Quem.menorDiferenca(foto.v, variantes);
      const igual = vistosMudae.find((c) => c.variantes && Quem.diferenca(c.variantes[0], variantes[0]) <= 6);
      if (igual) {
        if (d < igual.d) Object.assign(igual, { d, variantes, img: Quem.recorteComNome(imagem, r) });
        return;
      }
      vistosMudae.push({ d, variantes, img: Quem.recorteComNome(imagem, r) });
    });
    vistosMudae.sort((a, b) => a.d - b.d);
    return cartas.length;
  }

  async function preencherObras(img, r) {
    const chave = Texto.acharEtiquetas(img, r).map((e) => `${Math.round(e.w / 3)}x${Math.round(e.h / 3)}`).join();
    if (!chave || lendoObras || chave === etiquetasLidas) return;
    lendoObras = true;
    try {
      const nomes = await Texto.lerObras(img, r);
      etiquetasLidas = chave;
      const campo = $('#quemObra');
      if (!nomes.length || (campo.value.trim() && campo.value !== obrasAutomaticas)) return;
      obrasAutomaticas = nomes.map((n) => n.replace(/[,;]/g, ' ').replace(/\s+/g, ' ').trim()
        .replace(/(gera[^\s]*\s+)([IVXl|!1]+)$/i, (_, g, r) => (r === '1' ? g + r : g + r.replace(/[l|!1]/g, 'I')))).join(', ');
      campo.value = obrasAutomaticas;
      status('Obras lidas da tela. Confira e clique em "Achar no Mudae".');
    } catch (e) {
      status(`Não consegui ler as obras: ${e && e.message ? e.message : e}`);
    } finally {
      lendoObras = false;
    }
  }

  function processarQuem(continuo, url) {
    if (marcandoFoto) return;
    if (url.startsWith('https://mudae.net/')) {
      if (!foto) {
        status('Primeiro capture a foto no Quem é?.');
        return;
      }
      const n = compararMudae();
      status(n ? `${Ui.plural(n, 'carta comparada', 'cartas comparadas')} nesta tela.` : 'Não vi cartas inteiras nesta tela do Mudae.');
      renderQuem();
      return;
    }
    const r = Quem.acharFoto(imagem);
    const ok = Boolean(r) && guardarFoto(r, false);
    if (!continuo) {
      status(ok ? 'Foto encontrada.' : 'Não achei a foto pixelada. Deixe ela inteira na tela ou use "Marcar foto".');
      desenharFoto();
    }
    if (ok) {
      renderQuem();
      preencherObras(imagem, r);
    }
  }

  const HOJE = () => new Date().toLocaleDateString('sv');
  let lendoDicas = false;
  let ultimaTelaObra = '';
  let sugestoesObra = [];

  function obraDia() {
    if (!dados.obraDia || dados.obraDia.dia !== HOJE()) {
      dados.obraDia = { dia: HOJE(), erradas: [], certa: '', formato: '', tipo: '', desejo: '', tamanho: '', personagens: '', lidas: [] };
      ultimaTelaObra = '';
    }
    return dados.obraDia;
  }

  function renderObra() {
    const o = obraDia();
    const campos = { formato: '#obraFormato', tipo: '#obraTipo', desejo: '#obraDesejo', tamanho: '#obraTamanho', personagens: '#obraPersonagem' };
    Object.entries(campos).forEach(([k, s]) => { if (document.activeElement !== $(s)) $(s).value = o[k]; });
    $('#obraTipo').hidden = Boolean(o.formato) && o.formato !== 'musica';
    const pessoas = o.personagens.split(',').map((t) => t.trim()).filter(Boolean);
    sugestoesObra = Obra.sugerir({
      formato: o.formato, tipo: o.formato === 'musica' ? o.tipo : '', desejo: Obra.lerIntervalo(o.desejo), tamanho: Obra.lerIntervalo(o.tamanho), personagens: pessoas, erradas: o.erradas, anotadas: dados.obrasAnotadas, hoje: HOJE(),
    });
    const melhor = sugestoesObra[0];
    const certeza = melhor && melhor.achados.length;
    $('#obraDica').textContent = o.certa
      ? `A obra de hoje era ${o.certa}. Guardei as dicas dela.`
      : !o.formato && !pessoas.length
        ? 'Abra a Obra do dia e capture, ou ligue o Auto ou o Ao vivo. Também dá para escolher o formato abaixo.'
        : !melhor
          ? 'Acabaram as opções com esses filtros. Tire algum ou adicione a obra que falta.'
          : certeza
            ? `É bem provável: ${melhor.nome}. Tem ${melhor.achados.join(' e ')}.`
            : pessoas.length
              ? `Não achei ${pessoas.join(', ')} na minha lista. Chute: ${melhor.nome}.`
              : `Palpite: ${melhor.nome}. É um chute entre ${sugestoesObra.length} opções; as próximas dicas ajudam mais.`;
    $('#obraLidas').textContent = [
      o.lidas.length ? `Dicas lidas: ${o.lidas.map((d) => `${d.tipo}: ${d.texto || '(imagem)'}`).join(' · ')}.` : '',
      o.erradas.length ? `Já erradas: ${o.erradas.join(', ')}.` : '',
    ].filter(Boolean).join(' ');
    $('#btnObraErrei').disabled = $('#btnObraAcertei').disabled = !melhor || Boolean(o.certa) || (!o.formato && !pessoas.length);
    const lista = $('#obraLista');
    lista.innerHTML = '';
    if (o.certa || (!o.formato && !pessoas.length)) return;
    sugestoesObra.slice(0, 8).forEach((s, i) => {
      const l = elemento('div', 'pessoa' + (i ? '' : ' melhor'));
      const t = elemento('div', 'texto');
      const n = s.membros.length;
      t.append(elemento('b', '', s.nome), elemento('span', 'dica', [Obra.TIPOS[s.tipo] || Obra.FORMATOS[s.formato], s.tamanho ? `${Obra.escreverIntervalo(s.tamanho)} no jogo` : n ? `${n} na minha lista` : '', s.desejo ? `desejo ${Obra.escreverIntervalo(s.desejo)}` : '', s.saiu ? 'já saiu' : '', s.achados.join(', ')].filter(Boolean).join(' · ')));
      const certo = Ui.botaoIcone('certo', 'Era essa', () => fecharObra(s.nome));
      const x = Ui.botaoIcone('fechar', 'Errei com essa', () => errarObra(s.nome));
      const lapis = Ui.botaoIcone('lapis', 'Anotar o que você viu no jogo', () => abrirAnotacao(s));
      l.append(t, lapis, certo, x);
      lista.appendChild(l);
    });
  }

  function anotarObra(nome, formato, novo) {
    const chave = `${Obra.limpar(nome)}|${formato}`;
    const antes = dados.obrasAnotadas[chave] || {};
    const membros = [...(antes.membros || [])];
    (novo.membros || []).forEach((m) => { if (!membros.some((x) => Obra.limpar(x) === Obra.limpar(m))) membros.push(m); });
    const util = Object.fromEntries(Object.entries(novo).filter(([, v]) => v));
    dados.obrasAnotadas = { ...dados.obrasAnotadas, [chave]: { ...antes, ...util, nome, formato, membros } };
  }

  function abrirAnotacao(s) {
    $('#obraAnotar').open = true;
    $('#obraNovaNome').value = s.nome;
    $('#obraNovaTamanho').value = Obra.escreverIntervalo(s.tamanho);
    $('#obraNovaDesejo').value = Obra.escreverIntervalo(s.desejo);
    $('#obraNovaMembros').value = s.membros.join(', ');
    $('#obraNovaTamanho').focus();
  }

  function errarObra(nome) {
    const o = obraDia();
    if (!o.erradas.some((e) => Obra.limpar(e) === Obra.limpar(nome))) o.erradas.push(nome);
    salvar();
    renderObra();
  }

  function pessoasDaObra() {
    return obraDia().personagens.split(',').map((t) => t.trim()).filter(Boolean);
  }

  function fecharObra(nome) {
    const o = obraDia();
    o.certa = nome;
    o.erradas = o.erradas.filter((e) => Obra.limpar(e) !== Obra.limpar(nome));
    const formato = o.formato || (sugestoesObra.find((s) => s.nome === nome) || {}).formato || 'musica';
    const chave = `${Obra.limpar(nome)}|${formato}`;
    const exato = (dados.obrasAnotadas[chave] || {}).tamanho;
    const dica = Obra.lerIntervalo(o.tamanho);
    const conhecida = Obra.juntar(dados.obrasAnotadas).find((x) => x.formato === formato && Obra.limpar(x.nome) === Obra.limpar(nome));
    anotarObra(nome, formato, {
      tamanho: exato && exato.min === exato.max && dica && exato.min >= dica.min && exato.max <= dica.max ? exato : dica,
      desejo: Obra.lerIntervalo(o.desejo),
      membros: pessoasDaObra().filter((p) => !conhecida || !Obra.temPersonagem(conhecida, p)),
      saiu: HOJE(),
    });
    salvar();
    renderObra();
  }

  function saiuAntes(nome) {
    return Object.values(dados.obrasAnotadas).some((a) => Obra.limpar(a.nome) === Obra.limpar(nome) && a.saiu && a.saiu < HOJE() && Date.now() - new Date(`${a.saiu}T00:00`) < 2 * 86400000);
  }

  async function processarObra(continuo) {
    if (lendoDicas) return;
    lendoDicas = true;
    const img = imagem;
    try {
      const { dicas, etiquetas } = await Obra.lerTela(img, pixels(img), Obra.juntar(dados.obrasAnotadas).map((o) => o.nome));
      if (!dicas.length) {
        if (!continuo) status('Não achei as dicas. Deixe a caixa "Dica 1 de 6" inteira na tela.');
        return;
      }
      const tela = JSON.stringify([dicas, etiquetas]);
      if (continuo && tela === ultimaTelaObra) return;
      ultimaTelaObra = tela;
      const certa = etiquetas.find((e) => e.certa);
      if (certa && saiuAntes(certa.nome)) {
        status('Essa tela é da obra de ontem. Atualize a página do jogo.');
        return;
      }
      const o = obraDia();
      const texto = (tipo) => dicas.filter((d) => d.tipo === tipo).map((d) => d.texto);
      const [formato] = texto('formato').map(Obra.lerFormato).filter(Boolean);
      const [tamanho] = texto('tamanho').map(Obra.lerIntervalo).filter(Boolean);
      const [desejo] = texto('desejo').map(Obra.lerIntervalo).filter(Boolean);
      const pessoas = [...new Set(texto('personagem').map((t) => t.replace(/,/g, ' ')))];
      if (formato) o.formato = formato;
      if (tamanho) o.tamanho = Obra.escreverIntervalo(tamanho);
      if (desejo) o.desejo = Obra.escreverIntervalo(desejo);
      if (pessoas.length && pessoas.length >= pessoasDaObra().length) o.personagens = pessoas.join(', ');
      if (dicas.length >= o.lidas.length) o.lidas = dicas;
      etiquetas.filter((e) => !e.certa).forEach((e) => {
        if (!o.erradas.some((x) => Obra.limpar(x) === Obra.limpar(e.nome))) o.erradas.push(e.nome);
        anotarObra(e.nome, o.formato || 'musica', {});
      });
      salvar();
      if (certa) fecharObra(certa.nome);
      else renderObra();
      status(certa ? `Acerto guardado: ${certa.nome}.` : `${Ui.plural(dicas.length, 'dica lida', 'dicas lidas')}.`);
    } catch (e) {
      status(`Não consegui ler as dicas: ${e && e.message ? e.message : e}`);
    } finally {
      lendoDicas = false;
    }
  }

  let lendoMais = false;
  let marcaMais = null;
  let telaMais = null;
  let palpiteMais = null;
  let telaColecao = null;
  const numero = (n) => (n === null || n === undefined ? '?' : n.toLocaleString('pt-BR', { useGrouping: 'always' }));

  function renderMais() {
    const dica = $('#maisDica'), info = $('#maisInfo');
    const palpite = Boolean(telaMais) && !telaColecao;
    dica.classList.toggle('palpite', palpite && Boolean(telaMais.pergunta));
    const p = dados.placarMais;
    const placar = p.total ? ` Meus palpites: ${p.certos} de ${p.total} certos.` : '';
    if (telaMais && telaMais.pergunta) {
      const { esq, dir } = telaMais, s = palpiteMais.sugestao;
      dica.replaceChildren(Ui.icone(s.mais ? 'sobe' : 'desce'), `${s.mais ? 'Mais' : 'Menos'} cartas (${Math.round(Math.min(0.99, s.chance) * 100)}%)`);
      info.textContent = (s.conhecidas.length
        ? `${s.conhecidas.length > 1 ? 'Há mais de uma carta com esse nome. ' : ''}${esq.nome} tinha ${s.conhecidas.map((c) => c.cartas).join(' ou ')} cartas ${s.dias ? `há ${Ui.plural(s.dias, 'dia', 'dias')}` : 'hoje'}; ${dir.nome} tem ${dir.cartas}.`
        : s.daColecao
          ? `${s.daColecao.length > 1 ? 'Há mais de uma carta com esse nome. ' : ''}${s.daColecao.map((v) => v.donos).join(' ou ')} pessoas têm ${s.daColecao[0].nome}: umas ${s.estimativa} cartas, ${s.pares ? `pela relação de ${Ui.plural(s.pares, 'carta já comparada', 'cartas já comparadas')}` : 'num cálculo ainda sem comparação'}. ${dir.nome} tem ${dir.cartas}.`
        : `Nunca vi ${esq.nome}. É uma estimativa: umas ${s.estimativa} cartas, pela média de ${s.base} guardadas. ${dir.nome} tem ${dir.cartas}.`) + placar;
    } else {
      dica.textContent = telaMais ? `${telaMais.esq.cartas === telaMais.dir.cartas ? 'Empate' : telaMais.esq.cartas > telaMais.dir.cartas ? 'Era mais' : 'Era menos'}: ${telaMais.esq.nome} ${telaMais.esq.cartas} · ${telaMais.dir.nome} ${telaMais.dir.cartas}` : 'Ligue o Ao vivo antes de começar: são só 10 segundos por palpite.';
      info.textContent = `Cada carta que aparece com número fica guardada para as próximas partidas.${placar}`;
    }
    if (telaColecao) {
      dica.textContent = telaColecao.prontas < telaColecao.total ? `Lendo a coleção: ${telaColecao.prontas} de ${telaColecao.total} nesta tela. Espere um pouco…` : `${telaColecao.guardadas} de ${telaColecao.total} guardadas nesta tela. Pode rolar.`;
      info.textContent = `${dados.cartasVistas.length} cartas da coleção guardadas ao todo.`;
    }
    if (dica.textContent !== textoMais) {
      textoMais = dica.textContent;
      if (dica.firstElementChild) Anima.saltar(dica.firstElementChild, palpiteMais.sugestao.mais ? 16 : -16);
    }
    renderVistas();
    $('#maisTotal').textContent = dados.cartasMais.length;
    const busca = Mais.limpar($('#maisBusca').value);
    const lista = $('#maisLista');
    lista.innerHTML = '';
    dados.cartasMais.filter((c) => Mais.limpar(c.nome).includes(busca)).slice(-30).reverse().forEach((c) => {
      const l = elemento('div', 'pessoa');
      const t = elemento('div', 'texto');
      t.append(elemento('b', '', c.nome), elemento('span', 'dica', `${c.cartas} cartas · ${c.dia.split('-').reverse().slice(0, 2).join('/')}`));
      const x = Ui.botaoIcone('lixeira', 'Apagar esta carta', () => { dados.cartasMais = dados.cartasMais.filter((o) => o !== c); salvar(); renderMais(); });
      l.append(t, x);
      lista.appendChild(l);
    });
  }

  let editandoVista = false;

  function fecharVista() {
    editandoVista = false;
    $('#vistasNova').innerHTML = '';
    renderVistas();
  }

  function formVista(c, inicial) {
    const f = elemento('form', 'campos editar');
    const campo = (rotulo, valor, dica) => {
      const l = elemento('label', 'dica', rotulo);
      const i = elemento('input');
      i.value = valor === null || valor === undefined ? '' : valor;
      i.placeholder = dica;
      i.autocomplete = 'off';
      l.appendChild(i);
      f.appendChild(l);
      return i;
    };
    const nome = campo('Nome da carta', c ? c.nome : inicial, 'Ex.: Big Mom');
    const numeros = [campo('Pessoas que têm', c && c.donos, 'Ex.: 217'), campo('Querem a carta', c && c.querem, 'Pode deixar vazio'), campo('Querem a obra', c && c.obra, 'Ex.: 1.141, ou vazio')];
    const botoes = elemento('div', 'linha');
    const cancelar = elemento('button', '', 'Cancelar');
    cancelar.type = 'button';
    cancelar.onclick = fecharVista;
    botoes.append(elemento('button', '', 'Guardar'), cancelar);
    f.appendChild(botoes);
    f.onsubmit = (e) => {
      e.preventDefault();
      const textos = numeros.map((i) => i.value.replace(/[.\s]/g, ''));
      if (!nome.value.trim() || !textos[0] || textos.some((t) => !/^\d*$/.test(t))) {
        status('Escreva o nome e quantas pessoas têm a carta, só com números.');
        return;
      }
      const [donos, querem, obra] = textos.map((t) => (t ? Number(t) : null));
      const carta = { nome: nome.value.trim(), certeza: 999, donos, querem, obra, manual: true };
      if (c) dados.cartasVistas = dados.cartasVistas.map((o) => (o === c ? { ...carta, manual: HOJE(), dia: HOJE(), conferida: true } : o));
      else dados.cartasVistas = Mais.guardarVista(dados.cartasVistas, carta, HOJE());
      if (salvar()) status(`${carta.nome} guardada.`);
      fecharVista();
    };
    return f;
  }

  function renderVistas() {
    $('#vistasTotal').textContent = dados.cartasVistas.length;
    const conferir = dados.cartasVistas.filter(Mais.duvidosa);
    $('#vistasConferir').textContent = conferir.length;
    $('#vistasAviso').hidden = !conferir.length;
    if (!conferir.length) $('#vistasSo').checked = false;
    if (!$('#vistas').open || editandoVista) return;
    const busca = Mais.limpar($('#vistasBusca').value);
    const lista = $('#vistasLista');
    lista.innerHTML = '';
    ($('#vistasSo').checked ? conferir : dados.cartasVistas).filter((c) => Mais.limpar(c.nome).includes(busca)).slice(-40).reverse().forEach((c) => {
      const l = elemento('div', 'pessoa');
      const t = elemento('div', 'texto');
      t.append(elemento('b', '', c.nome), elemento('span', 'dica', `${Mais.duvidosa(c) ? 'Conferir · ' : ''}${numero(c.donos)} têm · ${numero(c.querem)} querem · ${numero(c.obra)} querem a obra`));
      const x = Ui.botaoIcone('lixeira', 'Apagar esta carta', () => { dados.cartasVistas = dados.cartasVistas.filter((o) => o !== c); Colecao.esquecer(); salvar(); renderVistas(); });
      const m = Ui.botaoIcone('lapis', 'Editar esta carta', () => {
        if (editandoVista) fecharVista();
        editandoVista = true;
        const atual = [...lista.children].find((o) => o.dataset.nome === c.nome && o.dataset.donos === String(c.donos) && o.dataset.obra === String(c.obra));
        const f = formVista(c);
        if (atual) atual.replaceWith(f);
        else lista.prepend(f);
        f.querySelector('input').focus();
      });
      Object.assign(l.dataset, { nome: c.nome, donos: c.donos, obra: c.obra });
      l.append(t, m, x);
      lista.appendChild(l);
    });
  }

  async function processarColecao(px, img) {
    const lida = await Colecao.ler(img, px);
    if (!lida.total) return false;
    lida.novas.forEach((c) => { dados.cartasVistas = Mais.guardarVista(dados.cartasVistas, c, HOJE()); });
    const mudou = lida.novas.length || !telaColecao || ['total', 'prontas', 'guardadas'].some((k) => telaColecao[k] !== lida[k]);
    telaColecao = lida;
    if (lida.novas.length) salvar();
    if (mudou) renderMais();
    return true;
  }

  function guardarMais(carta) {
    if (palpiteMais && !palpiteMais.contado && Mais.achar([palpiteMais.esq], carta).length) {
      palpiteMais.contado = true;
      if (carta.cartas !== palpiteMais.dir.cartas) {
        const certo = (carta.cartas > palpiteMais.dir.cartas) === palpiteMais.sugestao.mais;
        dados.placarMais = { certos: dados.placarMais.certos + (certo ? 1 : 0), total: dados.placarMais.total + 1 };
      }
    }
    dados.cartasMais = Mais.guardar(dados.cartasMais, carta, HOJE());
  }

  async function processarMais(continuo) {
    if (lendoMais) return;
    lendoMais = true;
    const img = imagem;
    try {
      const px = pixels(img);
      const local = Mais.localizar(px);
      if (!local) {
        const achou = await processarColecao(px, img);
        if (achou) status('');
        else if (!continuo) status('Não achei as duas cartas do jogo nem cartas da coleção com os números.');
        return;
      }
      if (telaColecao) {
        telaColecao = null;
        marcaMais = null;
      }
      const marca = Mais.marca(px, local);
      if (continuo && marca === marcaMais) {
        if (telaMais && !telaMais.pergunta && !telaMais.salva) {
          telaMais.salva = true;
          guardarMais(telaMais.esq);
          salvar();
          renderMais();
        }
        return;
      }
      const lida = await Mais.ler(img, local);
      if (!lida) {
        if (!continuo) status('Achei as cartas, mas não consegui ler os nomes ou os números.');
        return;
      }
      marcaMais = marca;
      const repetida = telaMais && !lida.pergunta && !telaMais.pergunta && telaMais.esq.nome === lida.esq.nome && telaMais.esq.cartas === lida.esq.cartas;
      telaMais = lida;
      if (continuo && repetida) {
        lida.salva = true;
        guardarMais(lida.esq);
      }
      guardarMais(lida.dir);
      if (lida.pergunta) palpiteMais = { ...lida, sugestao: Mais.sugerir(dados.cartasMais, lida.esq, lida.dir, HOJE(), dados.cartasVistas) };
      else if (!continuo) {
        lida.salva = true;
        guardarMais(lida.esq);
      }
      salvar();
      renderMais();
      status('');
    } catch (e) {
      status(`Não consegui ler as cartas: ${e && e.message ? e.message : e}`);
    } finally {
      lendoMais = false;
    }
  }

  function desenharFoto() {
    if (!imagem) return;
    const tela = $('#telaFoto');
    tela.width = imagem.width;
    tela.height = imagem.height;
    const cx = tela.getContext('2d');
    cx.drawImage(imagem, 0, 0);
    const a = selecao;
    if (!a) return;
    cx.strokeStyle = '#ffffff';
    cx.lineWidth = Math.max(2, imagem.width / 300);
    cx.strokeRect(a.x, a.y, a.w, a.h);
  }

  function processar(nova, continuo, url = '') {
    const agora = Date.now();
    if (continuo && agora - ultimaLeitura < INTERVALO_LEITURA) return;
    ultimaLeitura = agora;
    imagem = nova;

    if (dados.aba === 'quem') {
      processarQuem(continuo, url);
      return;
    }

    if (dados.aba === 'mais') {
      processarMais(continuo);
      return;
    }

    if (dados.aba === 'obra') {
      processarObra(continuo);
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
        const lidas = Leitor.trincasVerticais(nums);
        if (lidas.length === 2 && !ladoALado(lidas)) {
          status(`Só consegui ler 2 das 3 cartas.${arena ? ' A sugestão acima é da leitura anterior.' : ''} Deixe os números das três visíveis ou use Capturar.`);
          avisoArena = true;
          return;
        }
        if (!continuo) status('Não achei os números da Arena. Deixe Força, Fama e Desejo visíveis.');
        return;
      }
      if (lido.tipo === 'batalha') {
        verCartaNaBatalha(cartas[0], lido.vez);
        lerResultado(imagem, px, cartas[0]);
      } else if (vistaNaBatalha.length || dados.rodadasArena.some((r) => r.partida === dados.partidaArena)) {
        vistaNaBatalha = [];
        faixaLida = null;
        dados.partidaArena++;
        dados.batalhaArena = 1;
        salvar();
      }
      const resumo = (l) => l && [l.tipo, l.vez, l.posicao, ...l.cartas.map((c) => [c.forca, c.fama, c.desejo].join())].join('|');
      if (continuo && resumo(arena) === resumo(lido)) {
        if (avisoArena) status('Cartas da Arena lidas.');
        return;
      }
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
    if (!continuo || novas) status(`${Ui.plural(inteiras, 'carta lida', 'cartas lidas')} nesta tela.`);
  }

  function trocar(aba) {
    const ordem = [...document.querySelectorAll('[data-aba]')].map((b) => b.dataset.aba);
    const sentido = Math.sign(ordem.indexOf(aba) - ordem.indexOf(dados.aba));
    dados.aba = aba;
    leituraAnterior = '';
    salvar();
    if (aba === 'obra') renderObra();
    if (aba === 'mais') renderMais();
    if (['quem', 'arena', 'obra', 'mais'].includes(aba)) Texto.iniciar().catch(() => {});
    document.querySelectorAll('[data-aba]').forEach((b) => {
      b.classList.toggle('ativo', b.dataset.aba === aba);
      b.setAttribute('aria-current', String(b.dataset.aba === aba));
    });
    document.querySelectorAll('[data-painel]').forEach((p) => { p.hidden = p.dataset.painel !== aba; });
    status('');
    aoTrocar(aba);
    Anima.trocarAba(document.querySelector(`[data-painel="${aba}"]`), sentido);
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
      guardarFoto(selecao, true);
      marcandoFoto = false;
      $('#btnMarcarFoto').classList.remove('ativo');
      status('Foto marcada.');
    }
    selecao = null;
    desenharFoto();
    renderQuem();
  });

  document.querySelectorAll('[data-aba]').forEach((b) => { b.onclick = () => trocar(b.dataset.aba); });
  $('#posicaoArena').onchange = renderArena;
  $('#criterioDuelo').value = dados.criterioDuelo;
  $('#criterioDuelo').onchange = (e) => { dados.criterioDuelo = e.target.value; salvar(); renderDuelo(); };
  $('#btnLimparDuelo').onclick = async () => {
    if (!(await Ui.confirmar('Apagar as cartas lidas?', 'O Duelo fica vazio até você passar pela coleção de novo.', 'Apagar'))) return;
    dados.colecao = [];
    salvar();
    renderDuelo();
  };
  $('#quemFiltro').oninput = renderQuem;
  function listarConhecidas() {
    const l = $('#obrasConhecidas');
    l.innerHTML = '';
    [...new Set(Object.values(dados.obras).map((o) => o.nome))].sort().forEach((nome) => {
      const o = elemento('option');
      o.value = nome;
      l.appendChild(o);
    });
  }

  $('#quemBusca').onsubmit = async (e) => {
    e.preventDefault();
    if (Busca.ativa()) {
      Busca.cancelar();
      return;
    }
    const obras = $('#quemObra').value.split(/[,;]/).map((t) => t.trim()).filter(Boolean);
    if (!foto) return status('Primeiro capture a foto no Quem é?.');
    if (!obras.length) return status('Digite uma ou mais obras. Pode ser só um pedaço do nome.');
    Ui.rotular($('#btnBuscar'), 'parar', 'Parar busca');
    $('#quemNome').value = '';
    vistosMudae = [];
    const r = await Busca.procurar(obras, foto.v, dados.obras, (t) => { $('#quemDica').textContent = t; });
    Ui.rotular($('#btnBuscar'), 'buscar', 'Achar no Mudae');
    salvar();
    listarConhecidas();
    if (!r) return;
    vistosMudae = r.melhores.filter((m) => m.img);
    const certo = vistosMudae.find(bateu);
    if (certo) $('#quemNome').value = certo.nome;
    renderQuem();
    const avisos = [];
    if (r.erro) avisos.push(`A busca parou: ${r.erro}.`);
    if (r.cancelada) avisos.push('Busca interrompida.');
    if (r.semObra.length) avisos.push(`Não achei no Mudae: ${r.semObra.join(', ')}.`);
    avisos.push(`${Ui.plural(r.total, 'personagem comparado', 'personagens comparados')}${r.extras ? ` e ${Ui.plural(r.extras, 'foto extra', 'fotos extras')}` : ''}.`);
    status(avisos.join(' '));
  };
  [['', 'Formato: não sei'], ...Object.entries(Obra.FORMATOS)].forEach(([v, t]) => $('#obraFormato').add(new Option(t, v)));
  [['', 'Todos os tipos'], ...Object.entries(Obra.TIPOS).filter(([, t]) => t)].forEach(([v, t]) => $('#obraTipo').add(new Option(t, v)));
  [['formato', '#obraFormato'], ['tipo', '#obraTipo'], ['desejo', '#obraDesejo'], ['tamanho', '#obraTamanho'], ['personagens', '#obraPersonagem']].forEach(([k, s]) => {
    $(s).oninput = (e) => { obraDia()[k] = e.target.value; salvar(); renderObra(); };
  });
  $('#btnObraErrei').onclick = () => { if (sugestoesObra[0]) errarObra(sugestoesObra[0].nome); };
  $('#btnObraAcertei').onclick = () => { if (sugestoesObra[0]) fecharObra(sugestoesObra[0].nome); };
  $('#btnObraZerar').onclick = () => { dados.obraDia = null; salvar(); renderObra(); };
  Obra.juntar(dados.obrasAnotadas).forEach((o) => $('#obrasCatalogo').appendChild(new Option(o.nome, o.nome)));
  $('#obraNova').onsubmit = (e) => {
    e.preventDefault();
    const nome = $('#obraNovaNome').value.trim();
    if (!nome) return;
    const conhecida = Obra.juntar(dados.obrasAnotadas).find((o) => Obra.limpar(o.nome) === Obra.limpar(nome));
    anotarObra(conhecida ? conhecida.nome : nome, conhecida ? conhecida.formato : obraDia().formato || 'musica', {
      tamanho: Obra.lerIntervalo($('#obraNovaTamanho').value),
      desejo: Obra.lerIntervalo($('#obraNovaDesejo').value),
      membros: $('#obraNovaMembros').value.split(',').map((t) => t.trim()).filter(Boolean),
    });
    ['#obraNovaNome', '#obraNovaTamanho', '#obraNovaDesejo', '#obraNovaMembros'].forEach((c) => { $(c).value = ''; });
    if (salvar()) status(`${nome} anotada.`);
    renderObra();
  };
  $('#maisBusca').oninput = renderMais;
  $('#vistasBusca').oninput = renderVistas;
  $('#vistasSo').onchange = renderVistas;
  $('#vistasAdicionar').onclick = () => {
    if (editandoVista) fecharVista();
    const f = formVista(null, $('#vistasBusca').value.trim());
    editandoVista = true;
    $('#vistasNova').appendChild(f);
    f.querySelector('input').focus();
  };
  $('#vistas').ontoggle = renderVistas;
  $('#maisNova').onsubmit = (e) => {
    e.preventDefault();
    const novas = Mais.lerLista($('#maisTexto').value);
    novas.forEach((c) => { dados.cartasMais = Mais.guardar(dados.cartasMais, c, HOJE()); });
    if (!novas.length) {
      status('Escreva o nome e a quantidade, por exemplo: Izzy Stradlin 217');
      return;
    }
    $('#maisTexto').value = '';
    if (salvar()) status(`${Ui.plural(novas.length, 'carta guardada', 'cartas guardadas')}.`);
    renderMais();
  };
  $('#quemForm').onsubmit = (e) => {
    e.preventDefault();
    const nome = $('#quemNome').value.trim(), obra = $('#quemObra').value.trim();
    if (!foto) return status('Capture a foto antes de salvar.');
    if (!nome) return status('Digite o nome do personagem.');
    dados.album.push({ nome, obra, v: foto.v, img: foto.img });
    if (!salvar()) {
      dados.album.pop();
      return;
    }
    $('#quemNome').value = '';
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
  listarConhecidas();

  return {
    atual: () => dados.aba,
    processar,
    iniciar: (fn) => { aoTrocar = fn; trocar(dados.aba); },
    iniciarMarcacaoFoto,
    temImagem: () => Boolean(imagem),
  };
})();
