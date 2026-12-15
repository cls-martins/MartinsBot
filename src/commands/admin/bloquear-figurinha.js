/*
Bloqueia a figurinha respondida neste grupo: quem enviar ela de novo
tem a figurinha apagada na hora, igual ao anti-gemidão.
*/

import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { blockSticker, stickerHash } from "../../utils/blockedStickers.js";

export default {
  name: "bloquear-figurinha",
  description: "Bloqueia a figurinha respondida neste grupo.",
  commands: ["bloquear-figurinha", "bloquearfig", "block-sticker"],
  usage: `${PREFIX}bloquear-figurinha (responda a figurinha)`,
  handle: async ({ webMessage, remoteJid, socket, sendSuccessReply }) => {
    const quoted =
      webMessage?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    const hash = stickerHash(quoted?.stickerMessage);

    if (!hash) {
      throw new InvalidParameterError(
        "Responda a figurinha que você quer bloquear neste grupo.",
      );
    }

    blockSticker(remoteJid, hash);

    const contextInfo =
      webMessage?.message?.extendedTextMessage?.contextInfo;
    if (contextInfo?.stanzaId) {
      await socket
        .sendMessage(remoteJid, {
          delete: {
            remoteJid,
            fromMe: false,
            id: contextInfo.stanzaId,
            participant: contextInfo.participant,
          },
        })
        .catch(() => {});
    }
    await sendSuccessReply(
      "Figurinha bloqueada. Quem enviar ela neste grupo tem ela apagada na hora.",
    );
  },
};
