/*
Cadastra o áudio da figurinha respondida como gemidão conhecido,
para o anti-gemidão reconhecer ela das próximas vezes.
*/
import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { registerGemidao } from "../../services/sonik.js";
import { getQuotedAudioSticker } from "../../utils/audioSticker.js";

export default {
  name: "cadastrar-gemidao",
  description:
    "Cadastra o áudio da figurinha respondida como gemidão conhecido do anti-gemidão.",
  commands: ["cadastrar-gemidao", "cadastrargemidao"],
  usage: `${PREFIX}cadastrar-gemidao (responda a figurinha com áudio)`,
  handle: async ({ webMessage, remoteJid, sendSuccessReply, sendWaitReact }) => {
    const audio = getQuotedAudioSticker(webMessage, remoteJid);

    if (!audio) {
      throw new InvalidParameterError(
        "Responda a uma figurinha com áudio que chegou com o bot ligado.",
      );
    }

    await sendWaitReact();
    await registerGemidao(audio);
    await sendSuccessReply(
      "Gemidão cadastrado. O anti-gemidão reconhece essa figurinha das próximas vezes.",
    );
  },
};
