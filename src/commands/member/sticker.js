/*
Configurações do comando de sticker.
- Imagem/GIF: cria a figurinha direto.
- Vídeo: cria a figurinha normal ou com áudio (quando pedir áudio/som).
*/

import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import { podeUsarVisu } from "../../utils/viewOnceGuard.js";
import { createSticker } from "../../services/sticker.js";
import { createSoundSticker, videoTemSom } from "../../services/soundSticker.js";
import { getRandomName } from "../../utils/index.js";

const AUDIO_COMMANDS = new Set([
  "sticker-audio",
  "stickeraudio",
  "fig-audio",
  "figaudio",
  "s-audio",
  "saudio",
  "audiofig",
  "audio-fig",
  "figurinha-audio",
  "figurinhaaudio",
  "sound-sticker",
  "soundsticker",
]);

function requestedAudio(paramsHandler) {
  const cmd = String(paramsHandler?.commandName || "").toLowerCase().trim();
  if (AUDIO_COMMANDS.has(cmd)) return true;

  const argsText = [
    paramsHandler?.args,
    Array.isArray(paramsHandler?.args) ? paramsHandler.args.join(" ") : "",
    paramsHandler?.fullArgs,
    paramsHandler?.text,
  ]
    .filter((v) => typeof v === "string" && v.trim())
    .join(" ")
    .toLowerCase();

  // Sem tirar o acento, "áudio" não casava: o \b do JS só conhece letra sem acento.
  const semAcento = argsText.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return /\b(audio|som)\b/.test(semAcento);
}

export default {
  name: "sticker",
  description:
    "Cria figurinhas de imagem, gif ou vídeo. Use com áudio para gerar figurinha sonora.",
  commands: [
    "f",
    "s",
    "sticker",
    "fig",
    "figurinha",
    "figu",
    "sticker-audio",
    "stickeraudio",
    "fig-audio",
    "figaudio",
    "figurinha-audio",
    "figurinhaaudio",
    "sound-sticker",
    "soundsticker",
  ],
  usage: `${PREFIX}fig (imagem/gif/vídeo)`,
  /**
   * @param {CommandHandleProps} paramsHandler
   */
  handle: async (paramsHandler) => {
    const {
      isImage,
      isVideo,
      sendWaitReact,
      sendSuccessReact,
      reply,
    } = paramsHandler;

    if (!podeUsarVisu(paramsHandler.webMessage, paramsHandler.userLid)) {
      throw new WarningError(
        "Essa é uma visualização única de outra pessoa. Só quem enviou pode fazer figurinha dela.",
      );
    }

    const wantsAudio = requestedAudio(paramsHandler);

    if (!isImage && !isVideo) {
      throw new InvalidParameterError(
        `Você precisa marcar ou responder a uma imagem/gif/vídeo!`
      );
    }

    await sendWaitReact();

    // Um comando só: foto vira figurinha parada, vídeo com som vira
    // figurinha com som, gif/vídeo sem som vira figurinha sem som.
    let temSom = false;
    if (isVideo) {
      const videoPath = await paramsHandler.downloadVideo(
        paramsHandler.webMessage,
        getRandomName(),
      );
      temSom = videoPath ? await videoTemSom(videoPath) : false;
    }

    if (temSom) {
      await createSoundSticker(paramsHandler);
    } else {
      await createSticker(paramsHandler);
      if (wantsAudio && reply) {
        await reply(
          "⚠️ A figurinha foi sem som porque essa mídia não tem áudio."
        );
      }
    }

    await sendSuccessReact();
  },
};
