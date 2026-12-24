/*
Mostra quem mais manda mensagem no grupo, com o nome de perfil
e o número do lado, sem marcar ninguém.
*/

import { PREFIX } from "../../config.js";
import { maisAtivos } from "../../utils/atividade.js";
import { knownName } from "../../utils/names.js";

export default {
  name: "ativos",
  description: "Mostra quem é mais ativo no grupo.",
  commands: ["ativos", "atividade"],
  usage: `${PREFIX}ativos`,
  handle: async ({ remoteJid, sendReply }) => {
    if (!remoteJid.endsWith("@g.us")) {
      return await sendReply("Esse comando só funciona dentro de um grupo.");
    }
    const lista = maisAtivos(remoteJid, 10);
    if (!lista.length) {
      return await sendReply(
        "Ainda não contei mensagens neste grupo. A contagem começa agora, manda umas mensagens e tenta de novo.",
      );
    }
    const medalhas = ["🥇", "🥈", "🥉"];
    const linhas = lista.map((pessoa, i) => {
      const nome = pessoa.nome || knownName(pessoa.jid) || "Sem nome";
      const tel = pessoa.numero ? ` (${pessoa.numero})` : "";
      return `${medalhas[i] || `${i + 1}.`} ${nome}${tel} — ${pessoa.mensagens} mensagens`;
    });
    return await sendReply(
      `⚜️ *Mais ativos do grupo*\n\n${linhas.join("\n")}`,
    );
  },
};
