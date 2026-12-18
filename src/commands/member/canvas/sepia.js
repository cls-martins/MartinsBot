import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { podeUsarVisu } from "../../../utils/viewOnceGuard.js";
import { Ffmpeg } from "../../../services/ffmpeg.js";

export default {
  name: "sepia",
  description: "Gero uma montagem com efeito sépia na imagem que você enviar",
  commands: ['sepia', 'sépia'],
  usage: `${PREFIX}sepia (marque a imagem) ou ${PREFIX}gray (responda a imagem)`,
  handle: async ({
    userLid,
    isImage,
    downloadImage,
    sendSuccessReact,
    sendWaitReact,
    sendImageFromFile,
    webMessage,
  }) => {
    if (!podeUsarVisu(webMessage, userLid)) {
      throw new WarningError(
        "Essa é uma visualização única de outra pessoa. Só quem enviou pode usar esse comando nela.",
      );
    }

    if (!isImage) {
      throw new InvalidParameterError(
        "Você precisa marcar uma imagem ou responder a uma imagem"
      );
    }

    await sendWaitReact();
    const filePath = await downloadImage(webMessage);
    const ffmpeg = new Ffmpeg();

    try {
      const outputPath = await ffmpeg.applySepia(filePath);
      await sendSuccessReact();
      await sendImageFromFile(outputPath);
    } catch (error) {
      console.error(error);
      throw new Error("Erro ao aplicar efeito sépia");
    } finally {
      await ffmpeg.cleanup(filePath);
    }
  },
};
