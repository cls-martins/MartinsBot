/*
Comando para transformar figurinha estatica em foto novamente
*/

import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import { podeUsarVisu } from "../../utils/viewOnceGuard.js";
import { Ffmpeg } from "../../services/ffmpeg.js";
import { getRandomName, removeFileIfExists } from "../../utils/index.js";

export default {
  name: "toimage",
  description: "Transformo figurinhas estáticas em imagem",
  commands: ["toimage", "toimg"],
  usage: `${PREFIX}toimage (marque a figurinha) ou ${PREFIX}toimage (responda a figurinha)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    userLid,
    isSticker,
    downloadSticker,
    webMessage,
    sendWaitReact,
    sendSuccessReact,
    sendImageFromFile,
  }) => {
    if (!podeUsarVisu(webMessage, userLid)) {
      throw new WarningError(
        "Essa é uma visualização única de outra pessoa. Só quem enviou pode usar esse comando nela.",
      );
    }

    if (!isSticker) {
      throw new InvalidParameterError("Você precisa enviar uma figurinha!");
    }

    await sendWaitReact();

    const ffmpeg = new Ffmpeg();
    let inputPath = null;
    let outputPath = null;

    try {
      inputPath = await downloadSticker(webMessage, getRandomName());
      outputPath = await ffmpeg.convertStickerToImage(inputPath);
      await sendSuccessReact();
      await sendImageFromFile(outputPath);
    } finally {
      removeFileIfExists(inputPath);
      removeFileIfExists(outputPath);
    }
  },
};
