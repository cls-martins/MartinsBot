/*
Plano do grupo: mostra quanto tempo resta, os preços e o
código de indicação. O pedido é feito aqui no grupo e o
pagamento é finalizado no PV do bot.
Resgatar indicação: no PV do bot, !plano codigo XXXXXX
*/

import { PREFIX } from "../../config.js";
import { DESCONTO_INDICACAO, NUMERO_BOT, PLANOS } from "../../planos.js";
import {
  formatarData,
  getGrupoPlano,
  planosAtivos,
  registrarGrupo,
  resgatarCodigoPessoa,
} from "../../utils/planos.js";

export default {
  name: "plano",
  description: "Mostra o plano do grupo e como renovar.",
  commands: ["plano", "planos-grupo"],
  usage: `${PREFIX}plano ou, no PV, ${PREFIX}plano codigo XXXXXX`,
  handle: async ({ fullArgs, remoteJid, socket, userLid, sendButtons, sendReply, sendSuccessReply }) => {
    const args = (fullArgs || "").trim().split(/\s+/).filter(Boolean);

    if (!planosAtivos()) {
      return await sendReply("O sistema de planos está desativado no momento.");
    }

    // No PV do bot é onde o código de indicação é resgatado:
    // gera tráfego pro PV e os dois lados ganham o desconto.
    if (!remoteJid.endsWith("@g.us")) {
      if (args[0]?.toLowerCase() === "codigo" && args[1]) {
        const indicou = resgatarCodigoPessoa(userLid, args[1]);
        if (indicou === "ja-usado") {
          return await sendReply(
            "🚫 Tu já usou esse código antes. Cada código vale uma vez por pessoa.",
          );
        }
        if (!indicou) {
          return await sendReply("❌ Código inválido. Confira e tente de novo.");
        }
        return await sendSuccessReply(
          `🎉 Código resgatado! Você ganhou desconto no MartinsBot: plano de ${DESCONTO_INDICACAO.meses} meses por R$ ${DESCONTO_INDICACAO.preco},00 ou vitalício por R$ ${DESCONTO_INDICACAO.vitalicio},00, no grupo que você adicionar o bot. O grupo "${indicou.nome}", que te indicou, ganhou o mesmo desconto.`,
        );
      }
      return await sendReply(
        "Pra resgatar um código de indicação, mande aqui no PV:\n`!plano codigo XXXXXX`\n\nPra ver o plano de um grupo, use !plano dentro dele.",
      );
    }

    if (args[0]?.toLowerCase() === "compartilhar") {
      const grupoAtual = getGrupoPlano(remoteJid);
      if (grupoAtual) {
        return await sendReply(
          `MartinsBot no seu grupo!\n\nQuer ter um bot de figurinhas, áudios, IA, brincadeiras e muito mais no seu grupo? Mande o codigo abaixo para o número: +55 85 9858-3136 e ganhe desconto!\n\ncodigo: ${grupoAtual.codigo}\n\n👉 É só mandar esse código no PV do bot que ele ativa seu desconto na hora.`,
        );
      }
    }

    const nome = await socket
      .groupMetadata(remoteJid)
      .then((m) => m.subject)
      .catch(() => null);
    const grupo = getGrupoPlano(remoteJid) || registrarGrupo(remoteJid, nome);

    if (grupo.vitalicio) {
      return await sendButtons({
        text:
        `╭══─「 Plano do grupo 」─══\n\nGrupo: ${grupo.nome}\n♾️ Plano vitalício ativo!\nO MartinsBot fica neste grupo pra sempre, sem renovação.\n\nCódigo de indicação: *${grupo.codigo}*\nCompartilhe e ganhe desconto: toque no botão e encaminhe a mensagem.\n┗════─「 ⚜️ 」─════`,
        footer: "MartinsBot • Planos",
        interactiveButtons: [
          {
            name: "quick_reply",
            buttonParamsJson: {
              display_text: "Compartilhar",
              id: `${PREFIX}plano compartilhar`,
            },
          },
        ],
        viewOnce: true,
      });
    }

    const precos = PLANOS.map((p) =>
      p.meses
        ? `${p.meses} meses — R$ ${p.preco},00`
        : `${p.nome} — R$ ${p.preco},00`,
    ).join("\n");
    const desconto = grupo.desconto
      ? `\n🎁 Desconto de indicação ativo: ${DESCONTO_INDICACAO.meses} meses por R$ ${DESCONTO_INDICACAO.preco},00 ou vitalício por R$ ${DESCONTO_INDICACAO.vitalicio},00.\n`
      : "";
    const tempo = `⏳ O bot fica neste grupo até ${formatarData(grupo.expiraEm)}.`;
    const link = `https://wa.me/${NUMERO_BOT}?text=${encodeURIComponent(
      `Quero renovar o plano do MartinsBot do grupo "${grupo.nome}".`,
    )}`;

    return await sendButtons({
      text: `╭══─「 Plano do grupo 」─══\n\nGrupo: ${grupo.nome}\n${tempo}\n\n${precos}\n\nCódigo de indicação: *${grupo.codigo}*\nCompartilhe e ganhe desconto: toque no botão e encaminhe a mensagem.\n┗════─「 ⚜️ 」─════\n${desconto}\n💳 Para pagar, toque no botão e finalize no PV do bot.`,
      footer: "MartinsBot • Planos",
      interactiveButtons: [
        {
          name: "cta_url",
          buttonParamsJson: {
            display_text: "Finalizar no PV do bot",
            url: link,
          },
        },
        {
          name: "quick_reply",
          buttonParamsJson: {
            display_text: "Compartilhar",
            id: `${PREFIX}plano compartilhar`,
          },
        },
      ],
      viewOnce: true,
    });
  },
};
