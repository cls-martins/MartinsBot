/*
Junta o áudio de arquivo que a pessoa respondeu numa figurinha,
virando figurinha com som. Sozinho, explica como usar.
*/

import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { buffer } from "node:stream/consumers";
import { downloadContentFromMessage } from "baileys";
import { PREFIX, TEMP_DIR } from "../../config.js";
import { sendJoinedSoundSticker } from "../../services/soundSticker.js";
import { getRandomName } from "../../utils/index.js";
import { pegarJuntar } from "../../utils/juntar.js";

const execFileAsync = promisify(execFile);

export default {
  name: "juntar",
  description: "Junta um áudio de arquivo com uma figurinha.",
  commands: ["juntar"],
  usage: `${PREFIX}juntar`,
  handle: async ({
    socket,
    remoteJid,
    userLid,
    webMessage,
    sendReply,
    sendWaitReact,
    sendSuccessReact,
  }) => {
    const pendente = pegarJuntar(remoteJid, userLid);

    if (!pendente) {
      return await sendReply(
        `Para juntar áudio com figurinha:\n\n1. Responda a figurinha com um áudio de arquivo (o amarelo/laranja, não nota de voz).\n2. Eu pergunto se quer juntar.\n3. Aí você escreve ${PREFIX}juntar e eu mando a figurinha com som.`,
      );
    }

    await sendWaitReact();

    const stickerPath = path.resolve(TEMP_DIR, getRandomName("webp"));
    const audioPath = path.resolve(TEMP_DIR, getRandomName("audio"));
    const oggPath = path.resolve(TEMP_DIR, getRandomName("ogg"));

    try {
      fs.writeFileSync(
        stickerPath,
        await buffer(
          await downloadContentFromMessage(pendente.sticker, "sticker"),
        ),
      );
      fs.writeFileSync(
        audioPath,
        await buffer(
          await downloadContentFromMessage(pendente.audio, pendente.audioTipo || "document"),
        ),
      );

      await execFileAsync("ffmpeg", [
        "-y", "-i", audioPath,
        "-t", "12",
        "-c:a", "libopus", "-b:a", "64k", "-ar", "48000", "-ac", "1",
        "-f", "ogg", oggPath,
      ]);

      await sendJoinedSoundSticker(
        socket,
        remoteJid,
        stickerPath,
        oggPath,
        Math.max(1, Math.round(pendente.audio.seconds || 5)),
        webMessage,
      );
      await sendSuccessReact();
    } finally {
      for (const file of [stickerPath, audioPath, oggPath]) {
        if (fs.existsSync(file)) fs.unlinkSync(file);
      }
    }
  },
};
