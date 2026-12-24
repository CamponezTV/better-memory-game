// Sugestões ao digitar, no lugar da lista nativa do <datalist>. data-varias aceita itens separados por vírgula.
(() => {
  const MAX = 50;
  const limpar = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  function montar(campo) {
    const fonte = document.getElementById(campo.dataset.lista);
    const varias = 'varias' in campo.dataset;
    const menu = document.createElement('div');
    menu.id = `${campo.id}Opcoes`;
    menu.className = 'opcoes';
    menu.popover = 'manual';
    menu.setAttribute('role', 'listbox');
    campo.after(menu);
    campo.setAttribute('role', 'combobox');
    campo.setAttribute('aria-autocomplete', 'list');
    campo.setAttribute('aria-controls', menu.id);
    campo.setAttribute('aria-expanded', 'false');
    let atual = -1;

    const aberto = () => menu.matches(':popover-open');
    const corte = () => (varias ? Math.max(campo.value.lastIndexOf(','), campo.value.lastIndexOf(';')) + 1 : 0);

    function fechar() {
      if (aberto()) menu.hidePopover();
      atual = -1;
      campo.setAttribute('aria-expanded', 'false');
      campo.removeAttribute('aria-activedescendant');
    }

    function marcar(i) {
      const itens = [...menu.children];
      atual = (i + itens.length) % itens.length;
      itens.forEach((o, k) => o.setAttribute('aria-selected', String(k === atual)));
      itens[atual].scrollIntoView({ block: 'nearest' });
      campo.setAttribute('aria-activedescendant', itens[atual].id);
    }

    function escolher(nome) {
      const inicio = campo.value.slice(0, corte());
      campo.value = inicio ? `${inicio.trimEnd()} ${nome}` : nome;
      fechar();
      campo.focus();
    }

    function abrir() {
      const busca = limpar(campo.value.slice(corte()));
      const nomes = [...new Set([...fonte.children].map((o) => o.value))]
        .map((nome) => ({ nome, em: limpar(nome).indexOf(busca) }))
        .filter((o) => o.em >= 0)
        .sort((a, b) => Number(a.em > 0) - Number(b.em > 0))
        .slice(0, MAX);
      if (!nomes.length || (nomes.length === 1 && limpar(nomes[0].nome) === busca)) {
        fechar();
        return;
      }
      menu.replaceChildren(...nomes.map(({ nome }, i) => {
        const o = document.createElement('div');
        o.id = `${menu.id}${i}`;
        o.setAttribute('role', 'option');
        o.setAttribute('aria-selected', 'false');
        o.textContent = nome;
        o.onclick = () => escolher(nome);
        return o;
      }));
      atual = -1;
      campo.removeAttribute('aria-activedescendant');
      if (!aberto()) menu.showPopover();
      campo.setAttribute('aria-expanded', 'true');
      const r = campo.getBoundingClientRect();
      const abaixo = innerHeight - r.bottom - 12, acima = r.top - 12;
      const sobe = abaixo < Math.min(menu.scrollHeight, 160) && acima > abaixo;
      Object.assign(menu.style, {
        left: `${r.left}px`, width: `${r.width}px`,
        maxHeight: `${Math.min(240, sobe ? acima : abaixo)}px`,
        top: sobe ? 'auto' : `${r.bottom + 4}px`,
        bottom: sobe ? `${innerHeight - r.top + 4}px` : 'auto',
      });
      menu.scrollTop = 0;
    }

    campo.addEventListener('input', abrir);
    campo.addEventListener('click', () => { if (!aberto()) abrir(); });
    campo.addEventListener('blur', fechar);
    menu.addEventListener('mousedown', (e) => e.preventDefault());
    campo.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const passo = e.key === 'ArrowDown' ? 1 : -1;
        if (!aberto()) abrir();
        if (aberto()) marcar(atual < 0 && passo < 0 ? -1 : atual + passo);
      } else if (e.key === 'Enter' && aberto() && atual >= 0) {
        e.preventDefault();
        escolher(menu.children[atual].textContent);
      } else if (e.key === 'Enter' || e.key === 'Tab') fechar();
      else if (e.key === 'Escape' && aberto()) {
        e.preventDefault();
        fechar();
      }
    });
    document.addEventListener('scroll', (e) => { if (e.target !== menu && aberto()) fechar(); }, true);
    window.addEventListener('resize', fechar);
  }

  document.querySelectorAll('[data-lista]').forEach(montar);
})();
