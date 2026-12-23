const Arena = (() => {
  const ATRIBUTOS = ['forca', 'fama', 'desejo'];
  const NOMES = { forca: 'Força', fama: 'Fama', desejo: 'Desejo' };
  const INICIAL = [
    [50, 79, 47], [18, 78, 69], [18, 77, 40], [34, 77, 10], [26, 78, 16], [90, 80, 78],
    [50, 76, 36], [66, 79, 52], [42, 77, 30], [34, 78, 59],
  ].map(([forca, fama, desejo]) => ({ forca, fama, desejo }));

  const soma = (c) => c.forca + c.fama + c.desejo;
  const minhaVez = (posicao) => posicao % 2 === 1;

  function adversarios(base) {
    const ordem = [...base].sort((a, b) => soma(a) - soma(b));
    const n = ordem.length;
    return ordem.map((c, i) => ({ c, peso: ((i + 1) ** 3 - i ** 3) / n ** 3 }));
  }

  function chance(carta, atributo, rivais) {
    return rivais.reduce((s, { c, peso }) => s + peso * (carta[atributo] > c[atributo] ? 1 : carta[atributo] === c[atributo] ? 0.5 : 0), 0);
  }

  function melhorAtributo(carta, base) {
    const rivais = adversarios(base);
    return ATRIBUTOS
      .map((a) => ({ atributo: a, nome: NOMES[a], chance: chance(carta, a, rivais) }))
      .sort((x, y) => y.chance - x.chance || carta[y.atributo] - carta[x.atributo]);
  }

  function chanceDefendendo(carta, base) {
    return adversarios(base).reduce((s, { c, peso }) => {
      const a = ATRIBUTOS.reduce((m, k) => (c[k] > c[m] ? k : m), 'forca');
      return s + peso * (carta[a] > c[a] ? 1 : carta[a] === c[a] ? 0.5 : 0);
    }, 0);
  }

  function nota(carta, posicao, base) {
    const atacando = melhorAtributo(carta, base)[0].chance;
    const defendendo = chanceDefendendo(carta, base);
    if (!posicao) return (atacando * 3 + defendendo * 2) / 5;
    return minhaVez(posicao) ? atacando : defendendo;
  }

  function valeTrocar(melhorNota, posicao, base) {
    const piores = base.filter((c) => nota(c, posicao, base) <= melhorNota).length / base.length;
    return 1 - piores ** 3 > 0.75;
  }

  function lerPosicao(img, trincas) {
    return procurarFileira(img, trincas, 0.08) || procurarFileira(img, trincas, 0.025);
  }

  function procurarFileira(img, trincas, f) {
    const { width: W, height: H, data } = img;
    const p = (trincas[2].dir - trincas[0].dir) / 2;
    const esq = trincas[0].dir - p * 1.014, passo = p * 0.632;
    const lum = (x, y) => {
      const i = (Math.round(y) * W + Math.round(x)) * 4;
      return data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    };
    const amostra = (k, y0) => {
      const v = [];
      for (let a = 0; a < 6; a++) for (let b = 0; b < 4; b++) v.push(lum(esq + (k + 0.25 + b * 0.15) * passo, y0 + a * p * f));
      const m = v.reduce((s, x) => s + x, 0) / v.length;
      return { m, d: Math.max(...v) - Math.min(...v) };
    };
    for (let y = trincas[0].y + p * 0.5; y + p * f * 5.2 < H && y < trincas[0].y + p * 2.2; y += p * 0.06) {
      if (esq < 0 || esq + passo * 5 > W) return null;
      let vaosEscuros = true;
      for (let k = 1; k < 5 && vaosEscuros; k++) {
        for (let a = 0; a < 6; a++) if (lum(esq + k * passo - p * 0.018, y + a * p * f) > 16) vaosEscuros = false;
      }
      if (!vaosEscuros) continue;
      const casas = [0, 1, 2, 3, 4].map((k) => amostra(k, y));
      const vazia = casas.map((c) => c.d < 5 && c.m > 22 && c.m < 50);
      const cheias = vazia.indexOf(true);
      if (cheias < 0 || vazia.slice(cheias).includes(false)) continue;
      if (casas.slice(0, cheias).some((c) => c.d < 15)) continue;
      return cheias + 1;
    }
    return null;
  }

  function lerVez(img, trinca) {
    const y = Math.round(trinca.y + trinca.passo * 5 + trinca.h * 0.6);
    if (y >= img.height) return null;
    let r = 0, b = 0, n = 0;
    for (let x = Math.round(trinca.dir - trinca.passo * 13); x < trinca.dir - trinca.passo; x += 4) {
      if (x < 0) continue;
      const i = (y * img.width + x) * 4;
      r += img.data[i];
      b += img.data[i + 2];
      n++;
    }
    if (!n) return null;
    if ((r - b) / n > 50) return 'dele';
    return (b - r) / n > 12 ? 'minha' : null;
  }

  return { INICIAL, NOMES, minhaVez, melhorAtributo, chanceDefendendo, nota, valeTrocar, lerPosicao, lerVez };
})();
if (typeof module !== 'undefined') module.exports = Arena;
