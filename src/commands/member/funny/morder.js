/*
Comando para morder um usuário.
Para usar este comando, basta digitar o comando seguido do nome de usuário do destinatário.
O bot enviará uma mensagem de que o usuário mencionado ou o usuário que respondeu à mensagem foi mordido.
*/

import path from "node:path";
import { ASSETS_DIR, PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { onlyNumbers } from "../../../utils/index.js";

export default {
  name: "morder",
  description: "Morda um usuário desejado.",
  commands: ["morder", "morde", "mordida"],
  usage: `${PREFIX}morder @usuario`,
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
        "Você precisa mencionar um usuário ou responder uma mensagem para morder."
      );

      return;
    }

    const userNumber = onlyNumbers(userLid);
    const targetNumber = onlyNumbers(targetLid);

    await sendGifFromFile(
      path.resolve(ASSETS_DIR, "images", "funny", "bite-mod.mp4"),
      `@${userNumber} deu uma mordida em @${targetNumber}!`,
      [userLid, targetLid]
    );
  },
};
