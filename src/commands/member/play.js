/*
Comando para fazer o bot enviar musica no chat
*/

import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import yts from "yt-search";
import { TEMP_DIR, PREFIX } from "../../config.js";
import { getRandomName } from "../../utils/index.js";


const execFileAsync = promisify(execFile);

// Um único baixador: o yt-dlp instalado no sistema (winget).
// --js-runtimes node usa o Node que o bot já exige, senão o yt-dlp
// reclama que não achou runtime JS e alguns formatos somem.
async function baixarAudio(videoUrl, destino) {
  await execFileAsync("yt-dlp", [
    "--js-runtimes", "node",
    "--no-playlist",
    "-f", "ba[ext=m4a]/ba/b",
    "-o", destino,
    videoUrl,
  ]);
}

// Traduz o erro do yt-dlp numa mensagem curta, sem despejar o log inteiro.
function mensagemDeErro(error) {
  const detalhe = `${error?.stderr || ""} ${error?.message || ""}`;
  if (/confirm your age|age-restricted|inappropriate for some users/i.test(detalhe)) {
    return "❌ O bot não vai enviar essa música por restrição de termo (palavras inapropriadas). Tenta outra versão da música.";
  }
  if (/private video|video unavailable|not available/i.test(detalhe)) {
    return "❌ Esse vídeo está privado ou indisponível no YouTube.";
  }
  if (/sign in to confirm|not a bot/i.test(detalhe)) {
    return "❌ O YouTube pediu login pra baixar esse vídeo agora. Tenta de novo daqui a pouco ou outra música.";
  }
  return "❌ Ocorreu um erro ao baixar ou processar a música.";
}

export default {
  name: "play / yt-musica",
  description: "Baixa música do YouTube por nome ou link e envia como nota de voz compatível com iPhone",
  commands: ["play", "yt-musica", "yt-audio", "musica", "audio"],
  usage: `${PREFIX}play <nome ou link da música>`,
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
    sendAudioFromFile,
  }) => {
    const query = args.join(" ").trim();
    if (!query) {
      return await sendErrorReply(
        `❌ Digite o nome ou link da música!\nExemplo: \`${PREFIX}play Teto - 24H\``
      );
    }

    let statusKey = null;
    let videoUrl = query;
    let videoTitle = "Música do YouTube";

    try {
      await sendSuccessReact();

      // Se não for link direto, pesquisa no YouTube
      if (!query.startsWith("http://") && !query.startsWith("https://")) {
        const status = await socket.sendMessage(
          remoteJid,
          { text: "🔍 Pesquisando música no YouTube..." },
          { quoted: webMessage }
        );
        statusKey = status?.key;

        const searchResult = await yts(query);
        if (!searchResult || searchResult.videos.length === 0) {
          return await sendErrorReply("❌ Nenhuma música encontrada com esse termo.");
        }
        videoUrl = searchResult.videos[0].url;
        videoTitle = searchResult.videos[0].title;
      }

      if (statusKey) {
        await socket.sendMessage(remoteJid, {
          text: `📥 Baixando e convertendo: *${videoTitle}*...`,
          edit: statusKey,
        });
      } else {
        await socket.sendMessage(
          remoteJid,
          { text: `📥 Baixando e convertendo: *${videoTitle}*...` },
          { quoted: webMessage }
        );
      }

      const downloadAudioPath = path.resolve(TEMP_DIR, getRandomName("m4a"));
      const finalOpusPath = path.resolve(TEMP_DIR, getRandomName("opus"));

      // 1. Baixa o áudio com yt-dlp salvando no disco
      await baixarAudio(videoUrl, downloadAudioPath);

      if (!fs.existsSync(downloadAudioPath)) {
        return await sendErrorReply("❌ O arquivo de áudio não foi gerado.");
      }

      // 2. Converte para Opus/OGG (Nota de voz compatível com iPhone e Android)
      await execFileAsync("ffmpeg", [
        "-y", "-i", downloadAudioPath,
        "-c:a", "libopus", "-b:a", "64k", "-ar", "48000", "-ac", "1",
        "-f", "ogg", finalOpusPath,
      ]);

      // Limpa o arquivo intermediário baixado
      if (fs.existsSync(downloadAudioPath)) {
        fs.unlinkSync(downloadAudioPath);
      }

      if (!fs.existsSync(finalOpusPath)) {
        return await sendErrorReply("❌ Falha ao processar a nota de voz.");
      }

      // Envia como nota de voz (ptt: true)
      await sendAudioFromFile(finalOpusPath, true);

      // Limpa o arquivo final
      if (fs.existsSync(finalOpusPath)) {
        fs.unlinkSync(finalOpusPath);
      }
    } catch (error) {
      // Log curto no PowerShell, sem o textão do yt-dlp
      const motivo = (error?.stderr || error?.message || "erro desconhecido")
        .split("\n").filter(Boolean).pop();
      console.error(`[play] Não baixou: ${motivo}`);
      await sendErrorReply(mensagemDeErro(error));
    }
  },
};
