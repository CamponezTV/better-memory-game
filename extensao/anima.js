// Só anima transform e opacity, nada em loop: parado, o painel não gasta nada.
const Anima = (() => {
  const { waapi, stagger, spring } = Anime;
  const mola = spring({ bounce: 0.3, duration: 380 });
  const suave = 'cubic-bezier(.22, 1, .36, 1)';
  const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)');

  function animar(alvos, props) {
    const lista = [...alvos].filter((e) => e && e.isConnected);
    if (!lista.length || reduzido.matches || document.hidden) return;
    waapi.animate(lista, {
      ...props,
      onComplete: () => lista.forEach((e) => { e.style.transform = ''; e.style.opacity = ''; }),
    });
  }

  const abas = document.querySelector('.abas');
  const marca = document.createElement('span');
  marca.className = 'marca';
  abas.prepend(marca);
  let destino = '';

  function moverMarca(animada) {
    const b = abas.querySelector('.ativo');
    if (!b) return;
    const novo = `translate(${b.offsetLeft}px, ${b.offsetTop}px)`;
    const antes = getComputedStyle(marca).transform;
    marca.style.width = `${b.offsetWidth}px`;
    marca.style.height = `${b.offsetHeight}px`;
    if (novo === destino) return;
    const primeira = !destino;
    destino = novo;
    marca.getAnimations().forEach((a) => a.cancel());
    marca.style.transform = novo;
    if (!animada || primeira || reduzido.matches || document.hidden) return;
    waapi.animate(marca, { transform: [antes, novo], ease: mola, onComplete: () => { marca.style.transform = destino; } });
  }

  new ResizeObserver(() => moverMarca(false)).observe(abas);

  function trocarAba(painel, sentido) {
    moverMarca(true);
    if (!painel || !sentido) return;
    animar([painel], { opacity: [0, 1], transform: [`translateX(${sentido * 12}px)`, 'translateX(0px)'], duration: 260, ease: suave });
  }

  const virar = (cels) => animar(cels, { transform: ['perspective(500px) rotateY(90deg)', 'perspective(500px) rotateY(0deg)'], ease: mola, delay: stagger(30) });
  const pulsar = (els) => animar(els, { transform: ['scale(1)', 'scale(1.06)', 'scale(1)'], duration: 320, ease: 'ease-out', delay: stagger(60) });
  const distribuir = (els) => animar(els, { opacity: [0, 1], transform: ['translateY(16px) rotate(-4deg)', 'translateY(0px) rotate(0deg)'], ease: mola, delay: stagger(50) });
  const entrar = (els) => animar(els, { opacity: [0, 1], transform: ['translateY(6px)', 'translateY(0px)'], duration: 240, ease: suave, delay: stagger(30) });
  const saltar = (el, dy) => animar([el], { transform: [`translateY(${dy}px)`, 'translateY(0px)'], ease: mola });

  document.addEventListener('toggle', (e) => {
    if (e.target.tagName === 'DETAILS' && e.target.open) entrar([...e.target.children].slice(1));
  }, true);

  return { trocarAba, virar, pulsar, distribuir, entrar, saltar };
})();
