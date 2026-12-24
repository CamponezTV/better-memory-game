// Ícones: lucide (ISC), https://lucide.dev
const Ui = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const ICONES = {
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    lapis: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
    lixeira: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
    certo: '<path d="M20 6 9 17l-5-5"/>',
    fechar: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    mais: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    buscar: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    parar: '<rect width="14" height="14" x="5" y="5" rx="2"/>',
    sobe: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
    desce: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    igual: '<path d="M5 9h14"/><path d="M5 15h14"/>',
    traco: '<path d="M5 12h14"/>',
  };

  function icone(nome, classe) {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('class', 'icone' + (classe ? ` ${classe}` : ''));
    s.innerHTML = ICONES[nome];
    return s;
  }

  function botaoIcone(nome, titulo, aoClicar) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'so-icone';
    b.title = titulo;
    b.dataset.tooltipPlacement = 'left';
    b.setAttribute('aria-label', titulo);
    b.appendChild(icone(nome));
    b.onclick = aoClicar;
    return b;
  }

  function rotular(botao, nome, texto) {
    botao.replaceChildren(icone(nome), texto);
  }

  function ligar(botao, ligado) {
    botao.classList.toggle('ativo', ligado);
    botao.setAttribute('aria-pressed', String(ligado));
  }

  function indice(n) {
    const s = document.createElement('span');
    s.className = 'indice';
    s.textContent = n;
    return s;
  }

  function confirmar(titulo, detalhe, acao) {
    const d = document.createElement('dialog');
    d.innerHTML = '<form method="dialog"><header><h3></h3><p></p></header><footer><button value="">Cancelar</button><button value="sim" class="principal"></button></footer></form>';
    d.querySelector('h3').textContent = titulo;
    d.querySelector('p').textContent = detalhe;
    d.querySelector('.principal').textContent = acao;
    document.body.appendChild(d);
    d.showModal();
    return new Promise((ok) => {
      d.addEventListener('close', () => {
        ok(d.returnValue === 'sim');
        setTimeout(() => d.remove(), 300);
      }, { once: true });
    });
  }

  function barra(nome, valor, destaque) {
    const l = document.createElement('div');
    l.className = 'chance' + (destaque ? ' melhor' : '');
    const n = document.createElement('span');
    n.textContent = nome;
    const p = document.createElement('progress');
    p.max = 1;
    p.value = 0;
    p.setAttribute('aria-label', nome || 'Chance');
    const v = document.createElement('b');
    v.textContent = `${Math.round(valor * 100)}%`;
    l.append(n, p, v);
    requestAnimationFrame(() => requestAnimationFrame(() => { p.value = valor; }));
    return l;
  }

  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  document.querySelectorAll('[data-icone]').forEach((b) => b.prepend(icone(b.dataset.icone)));

  return { icone, botaoIcone, rotular, ligar, indice, confirmar, barra, plural };
})();
