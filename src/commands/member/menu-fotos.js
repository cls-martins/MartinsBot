/*
Aqui é onde fica as configurações do menu de audios.
*/

import path from "node:path";
import { ASSETS_DIR, PREFIX } from "../../config.js";
import { menuMessage } from "../../menu-fotos.js";

export default {
  name: "menu-fotos",
  description: "Menu de fotos",
  commands: ["menu-fotos", "fotos", "foto"],
  usage: `${PREFIX}menu-fotos`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    remoteJid,
    sendSuccessReact,
    sendImageFromFile,
    sendGifFromFile,
  }) => {
    await sendSuccessReact();

    await sendImageFromFile(
      path.join(ASSETS_DIR, "images", "takeshi-bot.png"),
      `\n\n${menuMessage(remoteJid)}`,
    );
  },
};
