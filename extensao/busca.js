const Busca = (() => {
  const SITE = 'https://mudae.net';
  const INTERVALO_CAPTURA = 560;
  const CERTEZA = 14;
  const ZOOM = 0.5;

  let ativa = false;
  let cancelada = false;
  let ultimaCaptura = 0;

  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

  function limpar(t) {
    return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  function listarObras() {
    const links = [...document.querySelectorAll('main td a[href^="/series/"], main a[href^="/series/"]')];
    return {
      pronta: Boolean(document.querySelector('main')),
      obras: links.map((a) => ({ nome: a.textContent.trim(), caminho: a.getAttribute('href') })).filter((o) => o.nome),
    };
  }

  function abrirTodos() {
    const botao = [...document.querySelectorAll('button')].find((b) => /see more characters/i.test(b.textContent) && b.offsetParent);
    if (botao) botao.click();
    return Boolean(document.querySelector('main a[href*="/character/"] img'));
  }

  async function proximaTela(vistos) {
    const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const jaVistos = new Set(vistos);
    const cartas = [...document.querySelectorAll('main a[href*="/character/"]')]
      .map((a) => ({ a, img: a.querySelector('img') }))
      .filter((c) => c.img && c.img.getBoundingClientRect().height > 40);
    const faltam = cartas.filter((c) => !jaVistos.has(c.a.getAttribute('href')));
    if (!faltam.length) return { cartas: [], total: cartas.length };
    const topo = faltam[0].img.getBoundingClientRect().top + scrollY;
    scrollTo({ top: Math.max(0, topo - 125), behavior: 'instant' });
    const naTela = () => faltam.filter((c) => {
      const r = c.img.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
    });
    for (let k = 0; k < 25; k++) {
      await pausa(100);
      if (naTela().every((c) => c.img.complete && c.img.naturalWidth > 0)) break;
    }
    await pausa(200);
    const livre = (c) => {
      const r = c.img.getBoundingClientRect();
      return [0.06, 0.5, 0.94].every((f) => {
        const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * f);
        return e && (c.a.contains(e) || e.contains(c.img));
      });
    };
    const prontas = naTela().filter((c) => c.img.naturalWidth > 0 && livre(c));
    const dpr = devicePixelRatio;
    return {
      total: cartas.length,
      pular: prontas.length ? [] : [faltam[0].a.getAttribute('href')],
      cartas: prontas.map((c) => {
        const r = c.img.getBoundingClientRect();
        return {
          id: c.a.getAttribute('href'),
          nome: (c.a.textContent.trim() || decodeURIComponent(c.a.getAttribute('href').split('/').pop())),
          x: r.left * dpr, y: r.top * dpr, w: r.width * dpr, h: r.height * dpr,
        };
      }),
    };
  }

  async function executar(tabId, func, args = []) {
    const [r] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
    return r && r.result;
  }

  async function navegar(tabId, url) {
    await chrome.tabs.update(tabId, { url });
    await esperar(250);
    for (let k = 0; k < 80; k++) {
      if (cancelada) return;
      const t = await chrome.tabs.get(tabId);
      if (t.status === 'complete') return;
      await esperar(150);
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

  function escolherObra(texto, obras) {
    const alvo = limpar(texto);
    const simples = obras.filter((o) => !/\(bundle\)/i.test(o.nome));
    return simples.find((o) => limpar(o.nome) === alvo) || simples.find((o) => limpar(o.nome).startsWith(alvo)) || simples[0] || null;
  }

  async function percorrerObra(tab, texto, conhecidas, foto, aviso, resultado) {
    let obra = conhecidas[limpar(texto)];
    if (!obra) {
      aviso(`Procurando ${texto}...`);
      await navegar(tab.id, `${SITE}/search?type=series&name=${encodeURIComponent(texto)}`);
      const lista = await ate(15, async () => {
        const r = await executar(tab.id, listarObras);
        return r && r.obras.length ? r : null;
      });
      if (cancelada) return false;
      if (!lista) {
        const r = await executar(tab.id, listarObras).catch(() => null);
        if (!r || !r.pronta) throw new Error('o Mudae não abriu a busca (pode estar pedindo verificação)');
        resultado.semObra.push(texto);
        return false;
      }
      obra = escolherObra(texto, lista.obras);
      if (!obra) {
        resultado.semObra.push(texto);
        return false;
      }
      conhecidas[limpar(texto)] = obra;
      conhecidas[limpar(obra.nome)] = obra;
    }
    aviso(`Abrindo ${obra.nome}...`);
    await navegar(tab.id, SITE + obra.caminho);
    await chrome.tabs.setZoomSettings(tab.id, { scope: 'per-tab' }).catch(() => {});
    await chrome.tabs.setZoom(tab.id, ZOOM).catch(() => {});
    if (!(await ate(20, () => executar(tab.id, abrirTodos)))) {
      if (!cancelada) resultado.semObra.push(obra.nome);
      return false;
    }
    await esperar(500);
    const vistos = [];
    while (!cancelada) {
      const tela = await executar(tab.id, proximaTela, [vistos]);
      if (!tela || (!tela.cartas.length && !(tela.pular || []).length)) break;
      vistos.push(...(tela.pular || []));
      if (!tela.cartas.length) continue;
      const imagem = await capturarAba(tab);
      tela.cartas.forEach((c) => {
        vistos.push(c.id);
        const d = Quem.menorDiferenca(foto, Quem.variantes(imagem, c));
        resultado.melhores.push({ nome: c.nome, obra: obra.nome, d, img: d < 45 ? Visao.recorte(imagem, c, 110) : null });
        resultado.total++;
      });
      resultado.melhores.sort((a, b) => a.d - b.d);
      resultado.melhores = resultado.melhores.slice(0, 3);
      aviso(`${obra.nome}: ${vistos.length} de ${tela.total}`);
      if (resultado.melhores[0].d <= CERTEZA) return true;
    }
    return false;
  }

  async function procurar(textos, foto, conhecidas, aviso) {
    if (ativa) return null;
    ativa = true;
    cancelada = false;
    const resultado = { melhores: [], semObra: [], total: 0, erro: null, cancelada: false };
    let tab = null;
    const [origem] = await chrome.tabs.query({ active: true, currentWindow: true });
    try {
      tab = await chrome.tabs.create({ url: 'about:blank', active: true });
      for (const texto of textos) {
        if (cancelada || (await percorrerObra(tab, texto, conhecidas, foto, aviso, resultado))) break;
      }
    } catch (e) {
      resultado.erro = e && e.message ? e.message : String(e);
    }
    resultado.cancelada = cancelada;
    const manter = /verificação/.test(resultado.erro || '');
    if (!manter) {
      if (origem) await chrome.tabs.update(origem.id, { active: true }).catch(() => {});
      if (tab) await chrome.tabs.remove(tab.id).catch(() => {});
    }
    ativa = false;
    return resultado;
  }

  return { procurar, cancelar: () => { cancelada = true; }, ativa: () => ativa };
})();
