/*
Coloca a pessoa na lista negra do grupo: bane na hora e remove de
novo se ela tentar entrar. Responda a mensagem dela ou mencione com @.
Para tirar: !blacklist remover @usuario. Sozinho, lista quem está nela.
*/

import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import {
  addBlacklist,
  getBlacklist,
  removeBlacklist,
} from "../../utils/blacklist.js";
import { knownName } from "../../utils/names.js";

export default {
  name: "blacklist",
  description: "Bane a pessoa e impede ela de voltar ao grupo.",
  commands: ["blacklist", "lista-negra"],
  usage: `${PREFIX}blacklist @usuario ou responda a mensagem dela; ${PREFIX}blacklist remover @usuario; ${PREFIX}blacklist lista`,
  handle: async ({
    args,
    isReply,
    replyLid,
    remoteJid,
    socket,
    sendReply,
    sendSuccessReply,
  }) => {
    const remover = args[0]?.toLowerCase() === "remover";
    const mencao = args.find((a) => a.includes("@"));
    const alvo = isReply
      ? replyLid
      : mencao
        ? `${mencao.replace(/[^0-9]/g, "")}@lid`
        : null;

    if (!alvo) {
      const lista = getBlacklist(remoteJid);
      if (!lista.length) {
        return await sendReply("Ninguém na blacklist deste grupo.");
      }
      const linhas = lista
        .map((jid) => `┠ ${knownName(jid) || `@${jid.split("@")[0]}`}`)
        .join("\n");
      return await sendReply(
        `╭══─「 Blacklist 」─══\n┃\n${linhas}\n┃\n┗════─「⚜️」─════`,
        lista,
      );
    }

    if (remover) {
      removeBlacklist(remoteJid, alvo);
      return await sendSuccessReply(
        `@${alvo.split("@")[0]} saiu da blacklist e pode entrar no grupo de novo.`,
        [alvo],
      );
    }

    addBlacklist(remoteJid, alvo);
    await socket
      .groupParticipantsUpdate(remoteJid, [alvo], "remove")
      .catch(() => {});
    await sendSuccessReply(
      `🚫 @${alvo.split("@")[0]} entrou na blacklist, foi banido e não consegue mais entrar neste grupo.`,
      [alvo],
    );
  },
};
