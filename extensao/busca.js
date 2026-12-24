const Busca = (() => {
  const SITE = 'https://mudae.net';
  const INTERVALO_CAPTURA = 560;
  const CERTEZA = 14;
  const CERTEZA_EXTRA = 12;
  const MAX_CARTAS = 600;
  const EXTRAS_POR_OBRA = 12;
  const ABAS_EXTRAS = 4;
  const ROMANOS = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
  const ZOOM = 0.5;

  let ativa = false;
  let cancelada = false;
  let ultimaCaptura = 0;

  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

  function limpar(t) {
    return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  function listarObras() {
    const nomeDaPagina = document.title.replace(/\s*[-|/]\s*Mudae.*$/i, '').trim();
    if (/^\/series\/\d+/.test(location.pathname)) {
      return { pronta: true, unica: true, obras: nomeDaPagina ? [{ nome: nomeDaPagina, caminho: location.pathname }] : [] };
    }
    const links = [...document.querySelectorAll('main td a[href^="/series/"]')];
    return {
      pronta: Boolean(document.querySelector('main')),
      obras: links.map((a) => {
        const nome = a.textContent.trim();
        const grupo = /\(bundle\)/i.test(a.closest('td').textContent) && !/\(bundle\)/i.test(nome);
        return { nome: nome + (grupo ? ' (Bundle)' : ''), caminho: a.getAttribute('href') };
      }).filter((o) => o.nome),
    };
  }

  function expandir(tipo, limite) {
    const contar = () => (tipo === 'fotos'
      ? [...document.querySelectorAll('main img.charimage')]
      : [...document.querySelectorAll('main a[href*="/character/"] img')]).filter((i) => i.getBoundingClientRect().height > 40).length;
    const n = contar();
    if (tipo === 'fotos') document.querySelectorAll('main img.charimage').forEach((i) => { if (i.getBoundingClientRect().height > 40) i.loading = 'eager'; });
    if (tipo === 'personagens' && location.pathname === '/search' && !n) {
      const grade = document.querySelector('main button[aria-label="Toggle grid view"]')
        || [...document.querySelectorAll('main button')].find((b) => b.textContent.trim() === 'grid_view');
      const marca = document.documentElement.dataset;
      if (document.querySelector('main td img') && grade && Date.now() - Number(marca.grade || 0) > 4000) {
        marca.grade = Date.now();
        const antes = localStorage.getItem('list-view');
        grade.click();
        if (antes === null) localStorage.removeItem('list-view');
        else localStorage.setItem('list-view', antes);
      }
      return { n: 0, mais: true };
    }
    const alvo = tipo === 'fotos' ? /see more images/i : /see more characters/i;
    const botao = [...document.querySelectorAll('main button, main a.more')].find((b) => alvo.test(b.textContent) && b.offsetParent);
    if (botao && n < limite) botao.click();
    const resultados = tipo === 'personagens' && location.pathname === '/search'
      ? document.querySelector('main').textContent.match(/([\d,]+)\s+results/i) : null;
    const total = resultados ? Number(resultados[1].replace(/,/g, '')) : 0;
    return { n, mais: n < limite && (Boolean(botao) || n < total), falta: n < limite && n < total };
  }

  async function proximaTela(vistos, tipo) {
    const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const jaVistos = new Set(vistos);
    const lista = tipo === 'fotos'
      ? [...document.querySelectorAll('main img.charimage')].map((img) => ({
        a: img, img, id: img.dataset.id || img.getAttribute('src'), nome: img.dataset.name || '', numero: img.dataset.number || '',
      }))
      : [...document.querySelectorAll('main a[href*="/character/"]')].map((a) => ({
        a, img: a.querySelector('img'), id: a.getAttribute('href'), nome: a.textContent.trim(), numero: '',
      }));
    const cartas = lista.filter((c) => c.img && c.img.getBoundingClientRect().height > 40);
    const faltam = cartas.filter((c) => !jaVistos.has(c.id));
    const feitas = cartas.length - faltam.length;
    if (!faltam.length) return { cartas: [], pular: [], feitas, total: cartas.length };
    const topo = faltam[0].img.getBoundingClientRect().top + scrollY;
    scrollTo({ top: Math.max(0, topo - 125), behavior: 'instant' });
    const naTela = () => faltam.filter((c) => {
      const r = c.img.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
    });
    const carregada = (c) => c.img.complete && c.img.naturalWidth > 0;
    for (let k = 0; k < 25; k++) {
      await pausa(100);
      if (naTela().every(carregada)) break;
    }
    await pausa(200);
    const livre = (c) => {
      const r = c.img.getBoundingClientRect();
      return [0.06, 0.5, 0.94].every((f) => {
        const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * f);
        return e && (c.a.contains(e) || e.contains(c.img));
      });
    };
    const visiveis = naTela();
    const prontas = visiveis.filter((c) => carregada(c) && livre(c));
    const dpr = devicePixelRatio;
    return {
      total: cartas.length,
      feitas: feitas + prontas.length,
      pular: prontas.length ? [] : [faltam[0], ...visiveis.filter((c) => !carregada(c))].map((c) => c.id),
      cartas: prontas.map((c) => {
        const r = c.img.getBoundingClientRect();
        return {
          id: c.id, numero: c.numero,
          nome: c.nome || decodeURIComponent(c.id.split('/').pop()),
          x: r.left * dpr, y: r.top * dpr, w: r.width * dpr, h: r.height * dpr,
        };
      }),
    };
  }

  function comPrazo(promessa, ms) {
    return Promise.race([promessa, new Promise((ok, falhou) => setTimeout(() => falhou(new Error('a página do Mudae demorou demais')), ms))]);
  }

  async function executar(tabId, func, args = []) {
    const [r] = await comPrazo(chrome.scripting.executeScript({ target: { tabId }, func, args, injectImmediately: true }), 9000);
    return r && r.result;
  }

  async function navegar(tabId, url) {
    const antes = (await chrome.tabs.get(tabId)).url;
    await chrome.tabs.update(tabId, { url });
    for (let k = 0; k < 70; k++) {
      await esperar(100);
      if (cancelada) return;
      const t = await chrome.tabs.get(tabId);
      const mudou = t.url !== antes || antes === url;
      if (t.status === 'complete' && !t.pendingUrl && mudou) return;
    }
  }

  async function ate(tentativas, fn) {
    for (let k = 0; k < tentativas; k++) {
      if (cancelada) return null;
      let r = null;
      try { r = await fn(); } catch (e) {}
      if (r) return r;
      await esperar(200);
    }
    return null;
  }

  async function capturarAba(tab) {
    const falta = INTERVALO_CAPTURA - (Date.now() - ultimaCaptura);
    if (falta > 0) await esperar(falta);
    const atual = await chrome.tabs.get(tab.id);
    if (!atual.active) throw new Error('você trocou de aba durante a busca');
    ultimaCaptura = Date.now();
    const url = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 90 });
    return createImageBitmap(await (await fetch(url)).blob());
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

  function escolherObra(texto, obras) {
    const alvo = limpar(texto);
    const semGrupo = (o) => limpar(o.nome.replace(/\(bundle\)/i, ''));
    const simples = obras.filter((o) => !/\(bundle\)/i.test(o.nome));
    const numeros = (t) => (t.match(/\d+/g) || []).join();
    const exata = simples.find((o) => limpar(o.nome) === alvo) || obras.find((o) => semGrupo(o) === alvo)
      || simples.find((o) => limpar(o.nome).startsWith(alvo))
      || simples.find((o) => alvo.split(' ').every((p) => limpar(o.nome).includes(p)));
    if (exata || !simples.length) return exata || null;
    const perto = simples.map((o) => ({ o, e: edicoes(alvo, limpar(o.nome)) })).sort((a, b) => a.e - b.e)[0];
    const limite = Math.max(1, alvo.length * 0.25);
    return perto.e <= limite && numeros(alvo) === numeros(limpar(perto.o.nome)) ? perto.o : null;
  }

  function geracaoPokemon(texto) {
    const t = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (!/pok[a-z]?mon/.test(t)) return 0;
    const m = t.match(/\bg[ea][nr][a-z]*[\s.:-]*([ivxl|!1-9]+)\s*[ªa]?\s*$/) || t.match(/([1-9])\s*[ªa]?\s*g[ea]r[a-z]*\s*$/);
    if (!m) return 0;
    if (/^[1-9]$/.test(m[1])) return Number(m[1]);
    return ROMANOS.indexOf(m[1].replace(/[|l!1]/g, 'i')) + 1;
  }

  function tentativas(texto) {
    const palavras = texto.split(/\s+/);
    const longa = [...palavras].sort((a, b) => b.length - a.length)[0];
    return [...new Set([texto, palavras.slice(0, 2).join(' '), longa])].filter((t) => t.length >= 3 || t === texto);
  }

  async function acharObra(tab, texto, conhecidas) {
    const salva = conhecidas[limpar(texto)];
    if (salva) return salva;
    for (const busca of tentativas(texto)) {
      await navegar(tab.id, `${SITE}/search?type=series&name=${encodeURIComponent(busca)}`);
      const lista = await ate(8, async () => {
        const r = await executar(tab.id, listarObras);
        return r && r.obras.length ? r : null;
      });
      if (cancelada) return null;
      if (!lista) {
        const r = await executar(tab.id, listarObras).catch(() => null);
        if (!r || !r.pronta) throw new Error('o Mudae não abriu a busca (pode estar pedindo verificação)');
        continue;
      }
      const obra = escolherObra(texto, lista.obras) || (lista.unica && busca === texto ? lista.obras[0] : null);
      if (!obra) continue;
      conhecidas[limpar(texto)] = obra;
      conhecidas[limpar(obra.nome)] = obra;
      return obra;
    }
    return null;
  }

  function fontesDoTexto(texto) {
    const n = geracaoPokemon(texto);
    if (!n) return [{ texto }];
    const nome = `Pokémon Generation ${n}`;
    const q = encodeURIComponent(nome);
    return [
      { texto, obra: { nome: `Pokémon geração ${ROMANOS[n - 1].toUpperCase()}`, caminho: `/search?type=character&tags[]=${q}` } },
      { texto, obra: { nome: `Pokémon geração ${ROMANOS[n - 1].toUpperCase()} (pessoas)`, caminho: `/search?type=character&series[]=${q}` } },
    ];
  }

  async function abrirTudo(tabId, tipo, limite) {
    let anterior = -1, parado = 0, pronto = 0;
    for (let k = 0; k < 150 && !cancelada; k++) {
      const r = await executar(tabId, expandir, [tipo, limite]).catch(() => null);
      pronto = r && r.n && !r.mais && r.n === anterior ? pronto + 1 : 0;
      if (pronto >= 3 || (r && r.n >= limite)) return r.n;
      parado = r && r.n !== anterior ? 0 : parado + 1;
      if (r) anterior = r.n;
      if (parado >= (anterior > 0 ? 12 : 30)) break;
      await esperar(200);
    }
    return Math.max(0, anterior);
  }

  async function reduzir(tab) {
    await chrome.tabs.setZoomSettings(tab.id, { scope: 'per-tab' }).catch(() => {});
    await chrome.tabs.setZoom(tab.id, ZOOM).catch(() => {});
  }

  async function prepararObra(tab, fonte, conhecidas) {
    const obra = fonte.obra || await acharObra(tab, fonte.texto, conhecidas);
    if (!obra || cancelada) return null;
    const nome = obra.nome.replace(/\s*\(bundle\)/i, '');
    const caminho = nome === obra.nome ? obra.caminho : `/search?type=character&series[]=${encodeURIComponent(nome)}`;
    await navegar(tab.id, SITE + caminho);
    await reduzir(tab);
    return (await abrirTudo(tab.id, 'personagens', MAX_CARTAS)) ? { nome, caminho } : null;
  }

  async function percorrer(tab, tipo, vistos, limite, foto, aoVer, aviso) {
    await chrome.tabs.update(tab.id, { active: true });
    await esperar(150);
    const inicio = vistos.size;
    while (!cancelada && vistos.size - inicio < limite) {
      const tela = await executar(tab.id, proximaTela, [[...vistos], tipo]);
      if (!tela || (!tela.cartas.length && !tela.pular.length)) break;
      tela.pular.forEach((id) => vistos.add(id));
      if (!tela.cartas.length) continue;
      const imagem = await capturarAba(tab);
      let certo = false;
      tela.cartas.forEach((c) => {
        vistos.add(c.id);
        if (aoVer(c, Quem.menorDiferenca(foto, Quem.variantes(imagem, c)), imagem)) certo = true;
      });
      aviso(tela);
      if (certo) return true;
    }
    return false;
  }

  function anotar(resultado, p) {
    const igual = resultado.melhores.find((m) => m.id === p.id);
    if (igual && igual.d <= p.d) return;
    resultado.melhores = [...resultado.melhores.filter((m) => m !== igual), p].sort((a, b) => a.d - b.d).slice(0, 3);
  }

  async function compararObra(tab, obra, texto, foto, aviso, resultado, estado) {
    const ver = () => percorrer(tab, 'personagens', estado.vistos, Infinity, foto, (c, d, imagem) => {
      resultado.total++;
      estado.todos.push({ id: c.id, nome: c.nome, obra: obra.nome, texto, d });
      anotar(resultado, { id: c.id, nome: c.nome, obra: obra.nome, d, img: d < 45 ? Visao.recorte(imagem, c, 110) : null });
      return d <= CERTEZA;
    }, (tela) => aviso(`${obra.nome}: ${tela.feitas} de ${tela.total}`));
    for (let k = 0; k < 4 && !cancelada; k++) {
      try {
        if (await ver()) return true;
      } catch (e) {
        if (/trocou de aba/.test(e.message) || k >= 2) throw e;
        aviso(`${obra.nome}: a aba caiu, reabrindo...`);
        await navegar(tab.id, SITE + obra.caminho);
        await reduzir(tab);
        await abrirTudo(tab.id, 'personagens', MAX_CARTAS);
        continue;
      }
      const r = await executar(tab.id, expandir, ['personagens', MAX_CARTAS]).catch(() => null);
      if (!r || !r.falta) break;
      await abrirTudo(tab.id, 'personagens', MAX_CARTAS);
    }
    return false;
  }

  function escolherExtras(todos) {
    const porTexto = new Map();
    [...todos].sort((a, b) => a.d - b.d).forEach((p) => {
      const l = porTexto.get(p.texto) || [];
      if (l.length < EXTRAS_POR_OBRA) l.push(p);
      porTexto.set(p.texto, l);
    });
    return [...porTexto.values()].flat().sort((a, b) => a.d - b.d);
  }

  async function compararExtras(abas, foto, aviso, resultado, estado) {
    const fila = escolherExtras(estado.todos);
    const preparar = async (tab, p) => {
      await navegar(tab.id, SITE + p.id);
      await reduzir(tab);
      const n = await ate(15, async () => ((await executar(tab.id, expandir, ['fotos', 0])) || {}).n);
      return { tab, p, n: n || 0 };
    };
    const emPreparo = [];
    let proximo = 0;
    const livres = abas.slice(0, ABAS_EXTRAS);
    const abastecer = () => {
      while (livres.length && proximo < fila.length) {
        const tab = livres.shift(), p = fila[proximo++];
        emPreparo.push(preparar(tab, p).catch(() => ({ tab, p, n: 0 })));
      }
    };
    abastecer();
    let feitos = 0, falhas = 0;
    while (emPreparo.length && !cancelada) {
      const { tab, p, n } = await emPreparo.shift();
      feitos++;
      aviso(`Outras fotos: ${p.nome} (${feitos} de ${fila.length})`);
      if (n) {
        let achou = false;
        try {
          achou = await percorrer(tab, 'fotos', new Set(), 1, foto, (c, d, imagem) => {
            resultado.extras++;
            anotar(resultado, { id: p.id, nome: p.nome, obra: p.obra, d, extra: c.numero, img: d < 45 ? Visao.recorte(imagem, c, 110) : null });
            return d <= CERTEZA_EXTRA;
          }, () => {});
        } catch (e) {
          if (/trocou de aba/.test(e.message) || ++falhas > 3) throw e;
        }
        if (achou) return true;
      }
      livres.push(tab);
      abastecer();
    }
    return false;
  }

  async function procurar(textos, foto, conhecidas, aviso) {
    if (ativa) return null;
    ativa = true;
    cancelada = false;
    const resultado = { melhores: [], semObra: [], total: 0, extras: 0, erro: null, cancelada: false };
    const estado = { vistos: new Set(), todos: [] };
    const abas = [];
    let origem = null;
    let manter = null;
    try {
      [origem] = await chrome.tabs.query({ active: true, currentWindow: true });
      const fontes = textos.slice(0, 5).flatMap(fontesDoTexto);
      aviso(`Abrindo ${Ui.plural(textos.length, 'obra', 'obras')} no Mudae...`);
      const restantes = new Map();
      for (const [i, fonte] of fontes.entries()) {
        const tab = await chrome.tabs.create({ url: 'about:blank', active: false });
        abas.push(tab);
        restantes.set(i, prepararObra(tab, fonte, conhecidas).then((obra) => ({ i, tab, fonte, obra }), (erro) => ({ i, tab, fonte, erro })));
      }
      const achadas = new Set();
      let certo = false;
      while (restantes.size && !cancelada && !certo) {
        const r = await Promise.race(restantes.values());
        restantes.delete(r.i);
        if (r.erro) {
          resultado.erro = r.erro.message || String(r.erro);
          if (/verificação/.test(resultado.erro)) manter = r.tab;
          continue;
        }
        if (!r.obra) continue;
        achadas.add(r.fonte.texto);
        certo = await compararObra(r.tab, r.obra, r.fonte.texto, foto, aviso, resultado, estado);
      }
      if (!certo && !cancelada && !manter && estado.todos.length) certo = await compararExtras(abas, foto, aviso, resultado, estado);
      if (certo) {
        manter = null;
        resultado.erro = null;
      } else if (!cancelada) resultado.semObra = textos.slice(0, 5).filter((t) => !achadas.has(t));
    } catch (e) {
      resultado.erro = e && e.message ? e.message : String(e);
    }
    resultado.cancelada = cancelada;
    cancelada = true;
    const voltar = manter || origem;
    if (voltar) await chrome.tabs.update(voltar.id, { active: true }).catch(() => {});
    for (const t of abas) if (t !== manter) await chrome.tabs.remove(t.id).catch(() => {});
    ativa = false;
    return resultado;
  }

  return { procurar, cancelar: () => { cancelada = true; }, ativa: () => ativa };
})();
