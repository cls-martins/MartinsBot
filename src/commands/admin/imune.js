/*
Deixa o membro imune aos anti-* do grupo: ele pode divulgar link,
catálogo e o resto sem ser apagado nem banido pelas restrições
automáticas. Responda a mensagem dele ou mencione com @.
Para tirar: !imune remover @usuario. Sozinho, lista os imunes.
*/

import { PREFIX } from "../../config.js";
import {
  addAntiImune,
  getAntiImunes,
  removeAntiImune,
} from "../../utils/antiImunes.js";
import { knownName } from "../../utils/names.js";

export default {
  name: "imune",
  description: "Deixa o membro imune aos anti-* do grupo.",
  commands: ["imune", "anti-imune", "liberar-anti"],
  usage: `${PREFIX}imune @usuario ou responda a mensagem dele; ${PREFIX}imune remover @usuario; ${PREFIX}imune lista`,
  handle: async ({ args, isReply, replyLid, remoteJid, sendReply, sendSuccessReply }) => {
    const remover = args[0]?.toLowerCase() === "remover";
    const mencao = args.find((a) => a.includes("@"));
    const alvo = isReply
      ? replyLid
      : mencao
        ? `${mencao.replace(/[^0-9]/g, "")}@lid`
        : null;

    if (!alvo) {
      const lista = getAntiImunes(remoteJid);
      if (!lista.length) {
        return await sendReply("Ninguém imune aos anti-* neste grupo.");
      }
      const linhas = lista
        .map((jid) => `┠ ${knownName(jid) || `@${jid.split("@")[0]}`}`)
        .join("\n");
      return await sendReply(
        `╭══─「 Imunes aos anti-* 」─══\n┃\n${linhas}\n┃\n┗════─「⚜️」─════`,
        lista,
      );
    }

    const nome = knownName(alvo) || `@${alvo.split("@")[0]}`;
    if (remover) {
      removeAntiImune(remoteJid, alvo);
      return await sendSuccessReply(
        `${nome} não é mais imune: os anti-* voltam a valer pra ele.`,
        [alvo],
      );
    }

    addAntiImune(remoteJid, alvo);
    return await sendSuccessReply(
      `${nome} agora é imune aos anti-* deste grupo: pode divulgar link, catálogo e o resto sem ser apagado nem banido.`,
      [alvo],
    );
  },
};
