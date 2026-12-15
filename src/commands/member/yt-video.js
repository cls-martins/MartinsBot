/*
Comando para fazer o bot enviar video do yt.
*/

import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import yts from "yt-search";
import { TEMP_DIR, PREFIX } from "../../config.js";
import { getRandomName } from "../../utils/index.js";


const execFileAsync = promisify(execFile);

function mensagemDeErro(error) {
  const detalhe = `${error?.stderr || ""} ${error?.message || ""}`;
  if (/confirm your age|age-restricted|inappropriate for some users/i.test(detalhe)) {
    return "❌ O bot não vai enviar esse vídeo por restrição de termo (palavras inapropriadas).";
  }
  if (/private video|video unavailable|not available/i.test(detalhe)) {
    return "❌ Esse vídeo está privado ou indisponível no YouTube.";
  }
  return "❌ Ocorreu um erro ao baixar ou enviar o vídeo.";
}

export default {
  name: "yt-video",
  description: "Baixa um vídeo do YouTube por nome ou link",
  commands: ["yt-video", "video", "baixar-video"],
  usage: `${PREFIX}yt-video <nome ou link do vídeo>`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    socket,
    remoteJid,
    webMessage,
    sendSuccessReact,
    sendErrorReply,
  }) => {
    const query = args.join(" ").trim();
    if (!query) {
      return await sendErrorReply(
        `❌ Digite o nome ou link do vídeo!\nExemplo: \`${PREFIX}yt-video Lo-fi hip hop\``
      );
    }

    let statusKey = null;
    let videoUrl = query;
    let videoTitle = "Vídeo do YouTube";

    try {
      await sendSuccessReact();

      // Se não for link direto, pesquisa no YouTube
      if (!query.startsWith("http://") && !query.startsWith("https://")) {
        const status = await socket.sendMessage(
          remoteJid,
          { text: "🔍 Pesquisando vídeo no YouTube..." },
          { quoted: webMessage }
        );
        statusKey = status?.key;

        const searchResult = await yts(query);
        if (!searchResult || searchResult.videos.length === 0) {
          return await sendErrorReply("❌ Nenhum vídeo encontrado com esse termo.");
        }
        videoUrl = searchResult.videos[0].url;
        videoTitle = searchResult.videos[0].title;
      }

      if (statusKey) {
        await socket.sendMessage(remoteJid, {
          text: `📥 Baixando e comprimindo vídeo: *${videoTitle}*...`,
          edit: statusKey,
        });
      } else {
        await socket.sendMessage(
          remoteJid,
          { text: `📥 Baixando e comprimindo vídeo: *${videoTitle}*...` },
          { quoted: webMessage }
        );
      }

      const rawVideoPath = path.resolve(TEMP_DIR, getRandomName("mp4"));
      const finalVideoPath = path.resolve(TEMP_DIR, getRandomName("mp4"));

      // 1. Baixa o vídeo com yt-dlp limitando a qualidade para evitar arquivos gigantes (máx 720p)
      await execFileAsync("yt-dlp", [
        "--js-runtimes", "node",
        "--no-playlist",
        "-f", "bestvideo[height<=720]+bestaudio/best[height<=720]/best",
        "--merge-output-format", "mp4",
        "-o", rawVideoPath,
        videoUrl,
      ]);

      if (!fs.existsSync(rawVideoPath)) {
        return await sendErrorReply("❌ Falha ao processar o arquivo bruto do vídeo.");
      }

      // 2. Otimiza, redimensiona e comprime via FFmpeg para garantir compatibilidade e tamanho leve para o WhatsApp
      await execFileAsync("ffmpeg", [
        "-y", "-i", rawVideoPath,
        "-c:v", "libx264", "-preset", "ultrafast",
        "-vf", "scale=-2:720", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart",
        finalVideoPath,
      ]);

      // Remove o arquivo bruto pesado
      if (fs.existsSync(rawVideoPath)) {
        fs.unlinkSync(rawVideoPath);
      }

      if (!fs.existsSync(finalVideoPath)) {
        return await sendErrorReply("❌ Falha ao gerar o vídeo final.");
      }

      // Verifica o tamanho do arquivo final gerado
      const stats = fs.statSync(finalVideoPath);
      const fileSizeInMegabytes = stats.size / (1024 * 1024);

      if (fileSizeInMegabytes > 50) {
        if (fs.existsSync(finalVideoPath)) fs.unlinkSync(finalVideoPath);
        return await sendErrorReply("❌ O vídeo ficou muito grande para ser enviado pelo WhatsApp. Tente um vídeo mais curto.");
      }

      // Envia o vídeo otimizado para o WhatsApp
      await socket.sendMessage(
        remoteJid,
        {
          video: { url: finalVideoPath },
          caption: `🎬 *${videoTitle}*`,
        },
        { quoted: webMessage }
      );

      // Limpa o arquivo final após o envio
      if (fs.existsSync(finalVideoPath)) {
        fs.unlinkSync(finalVideoPath);
      }
    } catch (error) {
      const motivo = (error?.stderr || error?.message || "erro desconhecido")
        .split("\n").filter(Boolean).pop();
      console.error(`[yt-video] Não baixou: ${motivo}`);
      await sendErrorReply(mensagemDeErro(error));
    }
  },
};
