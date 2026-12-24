# Ajudante da Cartinha (cartinha.net)

## Extensão com painel lateral (`extensao/`)

Painel lateral do próprio Chrome (fica ao lado da página, fora do site). Não injeta nada no site e não lê o código dele: só captura a imagem da aba visível, como um print.

Instalação:
1. Baixe o repositório (Code → Download ZIP) e extraia, ou use `git clone`.
2. Abra `chrome://extensions`, ative o **Modo do desenvolvedor** e clique em **Carregar sem compactação**.
3. Escolha a pasta `extensao`.
4. Fixe o ícone da extensão na barra e clique nele com o jogo aberto: o painel lateral abre.

Abas do painel (escolha a do jogo que está aberto):
- **Memória**: anota as cartas viradas e sugere qual abrir.
- **Arena**: na escolha, indica a carta que mais combina com a posição no time (nas rodadas 1, 3 e 5 você escolhe o atributo; nas 2 e 4, o adversário). Na batalha, indica o atributo com mais chance de vencer. Ele lê a linha com o resultado de cada rodada (atributo, os dois valores e quem venceu), mostra o histórico da partida e usa essas rodadas para corrigir as chances: um atributo que perdeu com a mesma carta cai na próxima batalha e, se houver outro com chance próxima, a sugestão troca. As chances são estimadas com as cartas e rodadas da Arena já vistas.
- **Duelo**: só para montar o time. Vá passando as páginas da coleção e o painel guarda as melhores 5 e as próximas da lista.
- **Obra**: lê as dicas da Obra do dia na tela (formato, tamanho, quanto é desejada e nome do personagem) e ordena palpites de uma lista que vem na extensão (`catalogo.js`). A lista é aproximada e não vem do site: o painel lê as respostas erradas e a certa nas etiquetas do jogo e guarda a obra do dia com as dicas dela. Com o botão de lápis dá para anotar o que você viu no jogo (quantidade de personagens, desejo e nomes).
- **Mais/Menos**: lê na tela os dois nomes e a quantidade de cartas, sugere mais ou menos e guarda cada número que aparece durante o jogo para comparar nas próximas partidas. Com a coleção aberta, guarda também o nome, quantas pessoas têm e quantas querem cada carta enquanto você rola a página, e usa isso nos palpites. Também dá para adicionar, editar e apagar essas cartas à mão. Não consulta o site: só guarda o que já está na tela ou o que você anotar.
- **Quem é?**: guarda a foto pixelada sozinho. Quando o jogo mostra as obras, o painel lê os nomes na imagem e preenche o campo (dá para digitar também, separando por vírgula). Clique em "Achar no Mudae": o painel abre uma aba do Mudae, percorre os personagens dessas obras comparando com a foto, fecha a aba e volta ao jogo com o nome mais parecido. Só as obras digitadas são abertas, e só os links delas ficam guardados. O álbum guarda apenas os personagens que você salvar. Na Cartinha nada é lido do código nem clicado.

O painel não clica nem responde pelo jogador.

Uso:
- **Ao vivo**: acompanha a aba como vídeo, para não perder cartas que fecham rápido. Ao ligar, escolha a aba do jogo na janela de compartilhamento.
- **Capturar** (ou `Alt+Shift+K`, que dá para trocar em `chrome://extensions/shortcuts`): tira uma captura da aba e anota as cartas viradas.
- **Auto**: captura sozinho duas vezes por segundo enquanto o jogo estiver na aba ativa. A carta é anotada na primeira captura em que aparece; capturas seguintes só trocam a imagem por uma mais nítida.
- A permissão "ler e alterar dados em todos os sites" é exigida pelo Chrome para capturar a aba visível. Na Cartinha a extensão não roda nenhum script: só tira a captura. O único site em que ela roda script é o Mudae, na aba que ela mesma abre para a busca do Quem é?.
- O tabuleiro é encontrado sozinho em cada captura (detecção automática), inclusive a grade (5 × 4 etc.). Se você rolar a página, ele é procurado de novo; se aparecer cortado, o painel avisa e não apaga nada.
- O verso das cartas é aprendido sozinho em cada captura (funciona mesmo quando o jogo troca o tema das cartas).
- Quando as duas cartas de um par ficam abertas ao mesmo tempo, o par é marcado como pego automaticamente.
- A caixa de sugestão indica qual carta abrir: primeiro pares já conhecidos, depois a posição que mais vezes foi par no histórico.
- No fim da rodada o jogo revela todas as cartas: o tabuleiro completo é salvo no histórico. A seção "Padrões" compara as rodadas (repetição de posições, distância mais comum entre pares) com o que seria esperado se fosse aleatório.
- As anotações são zeradas sozinhas quando começa uma rodada nova (00:00, 08:00, 14:00, 20:00); o histórico é mantido.
- Se a detecção falhar, use "Configurar tabuleiro" → "Marcar manualmente" e arraste um retângulo em volta de todas as cartas. Para voltar ao automático, clique em "Detecção automática".

Atualização: o painel avisa quando há versão nova no GitHub (requer repositório público). Para atualizar, baixe os arquivos novos por cima da pasta (ou `git pull`) e clique em **Recarregar** na extensão em `chrome://extensions`. Para publicar uma versão nova, aumente `version` no `extensao/manifest.json`.

Quando o jogo cita uma geração de Pokémon, a busca usa as listas de geração do Mudae. Se nenhuma foto principal bater, o painel abre os 12 personagens mais parecidos de cada obra e compara as primeiras fotos extras de cada um, porque a foto do jogo nem sempre é a que aparece na lista.

A leitura de texto usa o [Tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0 (Apache-2.0), incluído em `extensao/lib` com os idiomas português e inglês. Ele roda no seu computador e não envia nada.

A interface usa partes do [anime.js](https://animejs.com/) 5.1.0 (MIT) e do [Oat](https://github.com/knadh/oat) 1.1.1 (MIT) e a fonte [Onest](https://fonts.google.com/specimen/Onest) (OFL). Tudo vem em `extensao/lib`, nada é baixado da internet. As animações respeitam a opção de reduzir movimento do sistema.

## Anotador por print (`anotador.html`)

Página separada que não interage com o site: você cola prints da tela e ela organiza as cartas.

1. Abra o `anotador.html` no navegador (duplo clique no arquivo).
2. Tire um print da tela inteira (`PrtSc`) e aperte `Ctrl+V` na página.
3. Na primeira vez, arraste um retângulo envolvendo todas as cartas do tabuleiro. A marcação fica salva.
4. A cada jogada, tire outro print e cole. As cartas viradas são recortadas e guardadas na posição certa, e os pares iguais ficam destacados com a mesma cor (P1, P2...).
5. Use "Já peguei" para marcar um par concluído e "Nova rodada" para limpar.

Dica: use sempre print da tela inteira (ou sempre o mesmo recorte), com a janela no mesmo lugar e o mesmo zoom, para as posições baterem.

## Userscript (`jogo-da-memoria.user.js`)

Userscript que anota as cartas que você vira em https://cartinha.net/memoria e mostra um painel com a posição de cada uma.

- Painel flutuante (arrastável) com a grade espelhada do tabuleiro
- Pares conhecidos destacados em verde
- Nome da carta aparece por cima das cartas viradas para baixo que você já viu (botão "Nomes")
- As anotações ficam salvas por rodada (00:00, 08:00, 14:00, 20:00) e sobrevivem a recarregar a página

## Instalação

1. Instale a extensão [Tampermonkey](https://www.tampermonkey.net/) no Chrome.
2. Em `chrome://extensions`, ative o **Modo do desenvolvedor** (necessário para userscripts no Chrome recente) e, nos detalhes do Tampermonkey, ative **Permitir scripts do usuário**.
3. Abra este link: https://raw.githubusercontent.com/SkymerLight/Jogo-da-memoria/main/jogo-da-memoria.user.js
4. Clique em **Instalar**.

## Atualização automática

O Tampermonkey verifica o `@updateURL` periodicamente. Para publicar uma atualização, aumente o `@version` no cabeçalho do script e faça push para a branch `main`.
Para forçar a checagem: Tampermonkey → Painel → Utilitários → "Verificar atualizações de scripts".
