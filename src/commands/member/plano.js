/*
Plano do grupo: mostra quanto tempo resta, os preços e o
código de indicação. O pedido é feito aqui no grupo e o
pagamento é finalizado no PV do bot.
Resgatar indicação: !plano codigo XXXXXX
*/

import { PREFIX } from "../../config.js";
import { DESCONTO_INDICACAO, NUMERO_DONO, PLANOS } from "../../planos.js";
import {
  formatarData,
  getGrupoPlano,
  planosAtivos,
  registrarGrupo,
  resgatarCodigo,
} from "../../utils/planos.js";

export default {
  name: "plano",
  description: "Mostra o plano do grupo e como renovar.",
  commands: ["plano", "planos-grupo"],
  usage: `${PREFIX}plano ou ${PREFIX}plano codigo XXXXXX`,
  handle: async ({ fullArgs, remoteJid, socket, sendReply, sendSuccessReply }) => {
    const args = (fullArgs || "").trim().split(/\s+/).filter(Boolean);
    if (!remoteJid.endsWith("@g.us")) {
      return await sendReply("Use esse comando dentro do grupo.");
    }
    if (!planosAtivos()) {
      return await sendReply("O sistema de planos está desativado no momento.");
    }

    const nome = await socket
      .groupMetadata(remoteJid)
      .then((m) => m.subject)
      .catch(() => null);
    let grupo = getGrupoPlano(remoteJid) || registrarGrupo(remoteJid, nome);

    if (args[0]?.toLowerCase() === "codigo" && args[1]) {
      const indicou = resgatarCodigo(remoteJid, args[1], nome);
      if (!indicou) {
        return await sendReply("❌ Código inválido ou é o código deste próprio grupo.");
      }
      grupo = getGrupoPlano(remoteJid);
      await sendSuccessReply(
        `🎉 Código resgatado! Este grupo e o grupo "${indicou.nome}" ganharam desconto: ${DESCONTO_INDICACAO.meses} meses por R$ ${DESCONTO_INDICACAO.preco},00 pra cada um.`,
      );
    }

    if (grupo.vitalicio) {
      return await sendReply(
        `╭══─「 Plano do grupo 」─══\n┃\n┠ Grupo: ${grupo.nome}\n┠ ♾️ Plano vitalício ativo!\n┠ O MartinsBot fica neste grupo pra sempre, sem renovação.\n┃\n┠ Código de indicação deste grupo: *${grupo.codigo}*\n┠ Compartilhe o bot: quem resgatar seu código ganha desconto.\n┠ Pra resgatar um código, no outro grupo mandem:\n┠ \`!plano codigo ${grupo.codigo}\`\n┗════─「⚜️」─════`,
      );
    }

    const precos = PLANOS.map((p) =>
      p.meses
        ? `┠ ${p.meses} meses — R$ ${p.preco},00`
        : `┠ ${p.nome} — R$ ${p.preco},00`,
    ).join("\n");
    const desconto = grupo.desconto
      ? `\n🎁 Desconto de indicação ativo: ${DESCONTO_INDICACAO.meses} meses por R$ ${DESCONTO_INDICACAO.preco},00.\n`
      : "";
    const tempo = `⏳ O bot fica neste grupo até ${formatarData(grupo.expiraEm)}.`;
    const link = `https://wa.me/${NUMERO_DONO}?text=${encodeURIComponent(
      `Quero renovar o plano do MartinsBot do grupo "${grupo.nome}".`,
    )}`;

    return await sendReply(
      `╭══─「 Plano do grupo 」─══\n┃\n┠ Grupo: ${grupo.nome}\n┠ ${tempo}\n┃\n${precos}\n┃\n┠ Código de indicação deste grupo: *${grupo.codigo}*\n┠ Compartilhe o bot: quem resgatar seu código ganha desconto junto com vocês.\n┠ Pra resgatar um código, no outro grupo mandem:\n┠ \`!plano codigo ${grupo.codigo}\`\n┗════─「⚜️」─════\n${desconto}\n💳 Pra pagar, finalize no PV do bot:\n${link}`,
    );
  },
};
