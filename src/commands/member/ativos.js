/*
Mostra quem mais manda mensagem no grupo, só com o nome de
perfil, sem marcar ninguém. Quem saiu do grupo não entra.
*/

import { PREFIX } from "../../config.js";
import { maisAtivos, resumoAtividade } from "../../utils/atividade.js";
import { knownName } from "../../utils/names.js";

export default {
  name: "ativos",
  description: "Mostra quem é mais ativo no grupo.",
  commands: ["ativos", "atividade"],
  usage: `${PREFIX}ativos`,
  handle: async ({ remoteJid, sendReply, socket, webMessage }) => {
    if (!remoteJid.endsWith("@g.us")) {
      return await sendReply("Esse comando só funciona dentro de um grupo.");
    }
    // Só quem ainda está no grupo: quem saiu não entra, mesmo
    // que o bot tenha lido mensagem antiga da pessoa.
    const participantes = await socket
      .groupMetadata(remoteJid)
      .then(
        (m) =>
          new Set(
            (m.participants || []).flatMap((p) =>
              [p.id, p.lid, p.phoneNumber]
                .filter(Boolean)
                .map((jid) => jid.split(":")[0]),
            ),
          ),
      )
      .catch(() => null);
    console.log(
      "[ATIVOS] participantes:",
      [...(participantes || [])].slice(0, 5),
      "contados:",
      maisAtivos(remoteJid, 5).map((p) => p.jid),
      "grupos:",
      resumoAtividade(),
    );
    const lista = maisAtivos(remoteJid, 100)
      .filter((pessoa) => !participantes || participantes.has(pessoa.jid))
      .slice(0, 10);
    if (!lista.length) {
      return await sendReply(
        "Ainda não contei mensagens neste grupo. A contagem começa agora, manda umas mensagens e tenta de novo.",
      );
    }
    const medalhas = ["🥇", "🥈", "🥉"];
    const linhas = lista.map((pessoa, i) => {
      const nome = pessoa.nome || knownName(pessoa.jid) || "Sem nome";
      return `${medalhas[i] || `${i + 1}.`} ${nome} — ${pessoa.mensagens} mensagens`;
    });
    return await sendReply(
      `*Mais ativos do grupo*\n\n${linhas.join("\n")}`,
    );
  },
};
