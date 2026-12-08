/*
Comando para enviar uma flor para um usuário.
Para usar este comando, basta digitar o comando seguido do nome de usuário do destinatário.
O bot enviará uma flor para o usuário mencionado ou para o usuário que respondeu à mensagem.
*/

import path from "node:path";
import { ASSETS_DIR, PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { onlyNumbers } from "../../../utils/index.js";

export default {
  name: "flor",
  description: "Envia uma flor para um usuário.",
  commands: ["flor", "flora", "flores"],
  usage: `${PREFIX}flor @usuario`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    sendGifFromFile,
    sendErrorReply,
    userLid,
    replyLid,
    args,
    isReply,
  }) => {
    if (!args.length && !isReply) {
      throw new InvalidParameterError(
        "Você precisa mencionar ou marcar um membro!"
      );
    }

    const targetLid = isReply
      ? replyLid
      : args[0]
      ? `${onlyNumbers(args[0])}@lid`
      : null;

    if (!targetLid) {
      await sendErrorReply(
        "Você precisa mencionar um usuário ou responder uma mensagem para enviar uma flor."
      );

      return;
    }

    const userNumber = onlyNumbers(userLid);
    const targetNumber = onlyNumbers(targetLid);

    await sendGifFromFile(
      path.resolve(ASSETS_DIR, "images", "funny", "flower-cat.mp4"),
      `@${userNumber} entregou uma flor para @${targetNumber}!`,
      [userLid, targetLid]
    );
  },
};
