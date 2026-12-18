/*
Converte figurinha animada ou vídeo curto em GIF.
*/

import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { PREFIX, TEMP_DIR } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import { podeUsarVisu } from "../../utils/viewOnceGuard.js";
import { getRandomName } from "../../utils/index.js";

const execFileAsync = promisify(execFile);

export default {
  name: "to-gif",
  description: "Converte figurinha animada ou vídeo em GIF",
  commands: ["togif", "to-gif", "gif"],
  usage: `${PREFIX}togif (responda uma figurinha animada ou um vídeo)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    isSticker,
    isVideo,
    webMessage,
    sendWaitReact,
    sendSuccessReact,
    sendGifFromFile,
    downloadSticker,
    downloadVideo,
    userLid,
  }) => {
    if (!podeUsarVisu(webMessage, userLid)) {
      throw new WarningError(
        "Essa é uma visualização única de outra pessoa. Só quem enviou pode fazer figurinha dela.",
      );
    }
    if (!isSticker && !isVideo) {
      throw new InvalidParameterError(
        "Responda uma figurinha animada ou um vídeo com esse comando.",
      );
    }

    await sendWaitReact();

    const inputPath = isSticker
      ? await downloadSticker(webMessage, getRandomName("webp"))
      : await downloadVideo(webMessage, getRandomName("mp4"));
    const outputPath = path.resolve(TEMP_DIR, getRandomName("mp4"));

    try {
      await execFileAsync("ffmpeg", [
        "-y", "-i", inputPath,
        "-vf", "scale=512:-2:flags=lanczos,fps=20",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an",
        "-movflags", "+faststart",
        outputPath,
      ]);

      await sendSuccessReact();
      await sendGifFromFile(outputPath);
    } finally {
      if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
    }
  },
};
