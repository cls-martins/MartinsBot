import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { podeUsarVisu } from "../../../utils/viewOnceGuard.js";
import { Ffmpeg } from "../../../services/ffmpeg.js";

export default {
  name: "contraste",
  description:
    "Gero uma montagem que ajusta o contraste da imagem que você enviar",
  commands: ["contraste", "contrast", "melhora", "melhorar", "hd", "tohd"],
  usage: `${PREFIX}contraste (marque a imagem) ou ${PREFIX}contraste (responda a imagem)`,
  /**
   * @param {CommandHandleProps} props
   */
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
      const outputPath = await ffmpeg.adjustContrast(filePath);
      await sendSuccessReact();
      await sendImageFromFile(outputPath);
    } catch (error) {
      console.error(error);
      throw new Error("Erro ao aplicar efeito de contraste");
    } finally {
      await ffmpeg.cleanup(filePath);
    }
  },
};
