/*
Comando de conselhos com temas e 30 conselhos por tema
Uso: !conselho (mostra os temas) | !conselho <tema> | !conselho aleatorio
*/

import { PREFIX } from "../../config.js";

const CONSELHOS_POR_TEMA = {
  vida: [
    "Nem toda opinião merece espaço na sua cabeça, principalmente de quem não vive o que você vive.",
    "Respeite o seu tempo: apressar um processo só faz você pular etapas importantes.",
    "Às vezes, paz vale mais do que ter razão numa discussão sem fim.",
    "Não espere o momento perfeito pra começar; o momento vai se ajustando enquanto você anda.",
    "Aprenda a dizer não sem precisar inventar uma novela inteira pra se justificar.",
    "As pessoas mostram quem são nos detalhes pequenos, não nos discursos grandes.",
    "Errar faz parte do jogo, repetir o mesmo erro sabendo o motivo é que complica.",
    "Cuide do seu corpo e do seu sono como quem cuida da ferramenta principal do dia.",
    "Nem todo silêncio significa falta de consideração; às vezes a pessoa só tá cansada.",
    "Compare-se apenas com quem você era ontem, não com o recorte bonito que os outros postam.",
    "Valorize quem chega junto quando tá tudo difícil, não só quando tá tudo fácil.",
    "Soltar o que você não controla tira um peso enorme das costas.",
    "Tenha paciência com o que tá crescendo; raiz forte demora pra aparecer.",
    "Não romantize o cansaço extremo achando que sofrer é prova de esforço.",
    "Seja honesto com você mesmo antes de tentar convencer qualquer outra pessoa.",
    "Mudar de ideia quando você aprende algo novo é sinal de evolução, não de fraqueza.",
    "Evite tomar decisões grandes quando você tá com raiva, fome ou sono.",
    "A vida melhora bastante quando você para de correr atrás de quem não faz questão.",
    "Tenha suas próprias metas, senão você passa o dia cumprindo a agenda dos outros.",
    "Pequenos hábitos diários constroem muito mais do que promessas de ano novo.",
    "Aceite que certas fases precisam acabar pra outras começarem.",
    "Não guarde mágoa como troféu; isso só pesa pra você.",
    "Esteja presente de verdade onde você tá, em vez de viver só no celular.",
    "Peça ajuda quando precisar, mas não jogue tudo nas costas dos outros o tempo todo.",
    "O básico bem feito todo dia já deixa muita gente pra trás.",
    "Não tente agradar todo mundo: quem tenta agradar todos acaba se perdendo de si.",
    "Tenha um espaço só seu pra respirar e organizar as ideias.",
    "Gratidão não é fingir que tá tudo perfeito, é reconhecer o que já deu certo.",
    "Coragem não é não sentir medo, é ir mesmo sentindo.",
    "No fim das contas, o jeito como você trata os outros diz muito mais sobre você do que sobre eles.",
  ],

  grana: [
    "Gastar tudo o que ganha só pra parecer que tem mais dinheiro é a armadilha mais comum.",
    "Antes de comprar algo por impulso, espere pelo menos 24 horas e veja se ainda faz sentido.",
    "Dinheiro bem usado compra liberdade e tranquilidade, não só status.",
    "Anote pra onde seu dinheiro tá indo por uma semana; o susto já ajuda a organizar.",
    "Fazer renda extra costuma ser mais rápido do que cortar tudo, mas fazer os dois ajuda demais.",
    "Cuidado com promessa de dinheiro fácil e rápido: quase sempre o custo vem depois.",
    "Construa uma reserva de emergência antes de arriscar em coisa incerta.",
    "Não entre em dívida pra impressionar gente que não paga seus boletos.",
    "Aprenda a negociar preço, prazo e condição: muita coisa só parece fechada.",
    "Separe o dinheiro que é seu do dinheiro que é do seu projeto ou negócio.",
    "Valorize o seu tempo: ganhar pouco e perder horas demais pode sair caro.",
    "Assinaturas pequenas somadas no fim do mês viram um rombo silencioso.",
    "Invista em conhecimento prático que você consegue aplicar já, não só em acumular curso.",
    "Tenha clareza do seu custo real de vida pra saber quanto você precisa fazer.",
    "Não gaste o lucro inteiro antes de reinvestir no que faz o dinheiro girar.",
    "Ter calma na hora de fechar negócio evita aceitar proposta ruim por desespero.",
    "Organização financeira não é falta de liberdade, é ter controle do próprio jogo.",
    "Evite misturar amizade com dinheiro sem combinar tudo antes de forma clara.",
    "Se um produto não resolve um problema real seu, provavelmente você só quer a novidade.",
    "Acompanhe entradas e saídas toda semana pra não tomar susto no fim do mês.",
    "Diversificar fontes de renda protege quando uma falha.",
    "Não subestime ganhos pequenos e constantes; eles somam mais que sorte pontual.",
    "Leia os termos e condições antes de assinar ou aceitar qualquer acordo.",
    "Mantenha uma folga pra imprevistos: imprevisto sempre aparece quando a gente tá no limite.",
    "Dinheiro é consequência de resolver problema ou entregar valor, não mágica.",
    "Evite comprar no crédito aquilo que você não conseguiria pagar à vista hoje.",
    "Tenha um objetivo claro pro dinheiro que você guarda, senão fica fácil gastar.",
    "Aprenda o básico de finanças e impostos do seu dia a dia o quanto antes.",
    "Não compare seu começo de caixa com a estrutura de quem já tá nisso há anos.",
    "Construir patrimônio leva tempo; consistência ganha de pressa.",
  ],

  foco: [
    "Faça uma coisa importante por vez: tentar fazer cinco ao mesmo tempo geralmente entrega zero.",
    "Deixe o celular longe enquanto você precisa resolver algo sério.",
    "Clareza vem da ação; ficar só pensando no que fazer costuma gerar trava.",
    "Defina qual é a prioridade número um do dia antes de abrir rede social.",
    "Ambiente bagunçado ou cheio de notificação rouba atenção sem você perceber.",
    "Descanso planejado é parte do foco; exaustão só gera erro bobo.",
    "Divida um problema grande em passos pequenos que você consiga fazer hoje.",
    "Não confunda estar ocupado com estar avançando de verdade.",
    "Quando bater a preguiça, faça só os primeiros 5 minutos da tarefa pra quebrar a inércia.",
    "Corte o que te distrai nos horários em que sua mente tá mais afiada.",
    "Terminar o que começou vale mais do que começar dez coisas e deixar pela metade.",
    "Tenha um horário definido pra parar e desligar a cabeça.",
    "Se o plano não tá funcionando depois de testar de verdade, ajuste a rota sem drama.",
    "Menos abas abertas, menos notificações e mais execução.",
    "Disciplina é fazer o que precisa ser feito mesmo quando a motivação não aparece.",
    "Anote as ideias soltas num bloco pra não ficar segurando tudo na cabeça.",
    "Evite começar o dia respondendo todo mundo antes de resolver o que é seu.",
    "Meça seu progresso por entregas reais, não só por horas sentado na cadeira.",
    "Diga não pras urgências dos outros que não são suas prioridades.",
    "Pequenos avanços diários mantêm o ritmo vivo sem queimar sua energia.",
    "Revise o que deu certo e o que travou no fim da semana.",
    "Não espere inspiração pra fazer o trabalho de base.",
    "Mantenha o seu objetivo visível pra não se perder no meio do caminho.",
    "Se travou numa parte, mude pra outra tarefa útil e volte depois com a cabeça fresca.",
    "Foco também é escolher o que você vai ignorar hoje.",
    "Crie rituais simples de início e fim do seu dia de trabalho ou estudo.",
    "Não mude de estratégia toda hora só porque o resultado não veio no primeiro dia.",
    "Proteja suas primeiras horas do dia pra coisas de alto impacto.",
    "Consistência simples vence intensidade de um dia só.",
    "Terminou o que precisava? Aproveite o tempo livre sem culpa.",
  ],

  amizade: [
    "Amizade de verdade não exige presença todo minuto, mas aparece quando importa.",
    "Seja leal nas costas de quem tá com você; isso constrói confiança de verdade.",
    "Nem todo mundo que ri junto tá torcendo pelo seu crescimento.",
    "Conversa sincera resolve muita coisa que o orgulho transforma em climão.",
    "Respeite o espaço e o momento de cada amigo sem cobrar atenção o tempo todo.",
    "Amizade boa te puxa pra cima, mas também te avisa quando você tá vacilando.",
    "Não force relação onde só você faz esforço pra manter.",
    "Ouça de verdade em vez de só esperar a sua vez de falar.",
    "Guarde o que o outro te contou em confiança como se fosse seu.",
    "Pessoas mudam de fase e às vezes os caminhos se afastam sem precisar de briga.",
    "Celebrar a vitória de um amigo sem inveja mostra maturidade.",
    "Peça desculpas quando errar, sem jogar a culpa de volta pro outro.",
    "Brincadeira só é legal quando os dois lados acham graça.",
    "Valorize quem fala a verdade na sua cara com respeito, não quem só passa a mão na cabeça.",
    "Mantenha por perto quem traz leveza e clareza pro seu dia.",
    "Não coloque expectativas irreais em ninguém; todo mundo tem suas falhas.",
    "Um 'tá tudo bem?' sincero na hora certa vale mais que mensagem pronta.",
    "Não use os problemas dos outros como assunto de rodinha.",
    "Saiba se afastar em silêncio de quem só aparece quando precisa de algo.",
    "Rir junto é ótimo, mas ter apoio nos dias ruins é o que sustenta.",
    "Respeite os limites de cada um, inclusive os seus.",
    "Confiança se constrói devagar e pode quebrar num vacilo só.",
    "Seja o tipo de amigo que você gostaria de ter por perto.",
    "Não leve tudo pro pessoal quando o outro tá só num dia ruim.",
    "Cultive poucas amizades fortes em vez de dezenas vazias.",
    "Reconheça quando alguém esteve ali por você sem você nem pedir.",
    "Evite fofoca: quem fala mal dos outros contigo provavelmente fala de ti pros outros.",
    "Dê espaço pra amizade respirar e voltar natural.",
    "Apoie os projetos dos seus amigos quando fizer sentido pra eles.",
    "No fim, quem fica de verdade já provou isso com atitude.",
  ],

  mente: [
    "Você não precisa acreditar em todo pensamento ansioso que passa pela sua cabeça às 2h da manhã.",
    "Respirar fundo e desacelerar o ritmo já muda bastante o estado da mente.",
    "Overthinking parece resolução de problema, mas muitas vezes é só desgaste à toa.",
    "Falar sobre o que tá pesando alivia mais do que engolir tudo sozinho.",
    "Sua mente cansada exagera os problemas; descanse antes de tirar conclusão.",
    "Aceitar que você não tem resposta pra tudo agora traz bastante alívio.",
    "Mude de ambiente por alguns minutos quando a cabeça começar a rodar em círculo.",
    "Não se cobre perfeição em tudo; feito e bem cuidado já é suficiente.",
    "Separe fato do que é só suposição da sua cabeça.",
    "Cuide da sua saúde mental antes que o corpo peça arrego.",
    "Dar um tempo de telas e notícias ajuda a clarear os pensamentos.",
    "Ter dias ruins não significa que você tá retrocedendo.",
    "Seja tão paciente com você mesmo quanto você tenta ser com quem você gosta.",
    "Colocar o que tá na cabeça no papel ajuda a tirar o nó dos pensamentos.",
    "Não alimente brigas imaginárias com coisas que nem aconteceram.",
    "Procure conversas que te acalmam, não só gente que coloca mais lenha na fogueira.",
    "Perdoar a si mesmo por não saber tudo antes da hora faz parte de crescer.",
    "Movimentar o corpo ajuda a liberar tensão acumulada na mente.",
    "Você não precisa resolver a vida inteira hoje; resolva só o próximo passo.",
    "Autocobrança demais vira bloqueio, não combustível.",
    "Reconheça seus limites antes de chegar no esgotamento.",
    "Silêncio às vezes cura mais do que tentar explicar tudo pra todo mundo.",
    "Lembre do que você já superou quando o medo tentar te convencer do contrário.",
    "Não transforme cada tropeço em prova de fracasso.",
    "Tenha momentos de lazer sem sentir que tá perdendo tempo.",
    "Cuide do sono: mente sem descanso distorce até coisa simples.",
    "Acolher o que você sente é diferente de deixar isso mandar nas suas decisões.",
    "Fale com você mesmo com mais respeito no dia a dia.",
    "Se tá pesado demais, buscar apoio profissional ou de alguém de confiança é sinal de força.",
    "Uma mente mais leve enxerga saídas que uma mente sobrecarregada não vê.",
  ],
};

const TEMAS = Object.keys(CONSELHOS_POR_TEMA);

function pegarConselhoAleatorio(temaEscolhido) {
  const normalizado = (temaEscolhido || "").toLowerCase().trim();

  if (normalizado && CONSELHOS_POR_TEMA[normalizado]) {
    const lista = CONSELHOS_POR_TEMA[normalizado];
    const item = lista[Math.floor(Math.random() * lista.length)];
    return { tema: normalizado, conselho: item };
  }

  const temaSorteado = TEMAS[Math.floor(Math.random() * TEMAS.length)];
  const lista = CONSELHOS_POR_TEMA[temaSorteado];
  const item = lista[Math.floor(Math.random() * lista.length)];
  return { tema: temaSorteado, conselho: item };
}

export default {
  name: "conselho",
  description: "Lista os temas e envia conselhos por tema",
  commands: ["conselho", "conselhos"],
  usage: `${PREFIX}conselho <vida|grana|foco|amizade|mente>`,
  handle: async ({
    args,
    socket,
    remoteJid,
    webMessage,
    sendSuccessReact,
    sendErrorReply,
  }) => {
    const entrada = (args[0] || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();

    if (!entrada || entrada === "temas" || entrada === "tema" || entrada === "lista") {
      return await socket.sendMessage(
        remoteJid,
        {
          text:
            `💡 *Escolha um tema de conselho:*\n\n` +
            TEMAS.map((t) => `• \`${PREFIX}conselho ${t}\``).join("\n") +
            `\n• \`${PREFIX}conselho aleatorio\``,
        },
        { quoted: webMessage }
      );
    }

    if (entrada !== "aleatorio" && !CONSELHOS_POR_TEMA[entrada]) {
      return await sendErrorReply(
        `❌ Tema *"${entrada}"* não existe.\nUse \`${PREFIX}conselho\` para ver os temas disponíveis.`
      );
    }

    try {
      await sendSuccessReact();
      const { tema, conselho } = pegarConselhoAleatorio(
        entrada === "aleatorio" ? "" : entrada
      );

      await socket.sendMessage(
        remoteJid,
        {
          text: `💡 *Conselho (${tema})*\n\n${conselho}`,
        },
        { quoted: webMessage }
      );
    } catch (err) {
      console.error("Erro no comando conselho:", err);
      await sendErrorReply("❌ Não consegui puxar um conselho agora.");
    }
  },
};
