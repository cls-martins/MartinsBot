/*
Desbloqueia a figurinha respondida neste grupo.
*/

import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { stickerHash, unblockSticker } from "../../utils/blockedStickers.js";

export default {
  name: "desbloquear-figurinha",
  description: "Desbloqueia a figurinha respondida neste grupo.",
  commands: ["desbloquear-figurinha", "desbloquearfig", "unblock-sticker"],
  usage: `${PREFIX}desbloquear-figurinha (responda a figurinha)`,
  handle: async ({ webMessage, remoteJid, sendSuccessReply }) => {
    const quoted =
      webMessage?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    const hash = stickerHash(quoted?.stickerMessage);

    if (!hash) {
      throw new InvalidParameterError(
        "Responda a figurinha que você quer desbloquear neste grupo.",
      );
    }

    unblockSticker(remoteJid, hash);
    await sendSuccessReply("Figurinha desbloqueada neste grupo.");
  },
};
