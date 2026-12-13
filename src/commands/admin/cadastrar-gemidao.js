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
  usage: `${PREFIX}cadastrar-gemidao (responda a figurinha com áudio ou um áudio)`,
  handle: async ({ webMessage, remoteJid, sendSuccessReply, sendWaitReact }) => {
    const quoted =
      webMessage?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    const audio =
      getQuotedAudioSticker(webMessage, remoteJid) ?? quoted?.audioMessage;

    if (!audio) {
      throw new InvalidParameterError(
        "Responda a uma figurinha com áudio ou a um áudio comum.",
      );
    }

    await sendWaitReact();
    await registerGemidao(audio);
    await sendSuccessReply(
      "Gemidão cadastrado. O anti-gemidão reconhece esse áudio das próximas vezes.",
    );
  },
};
