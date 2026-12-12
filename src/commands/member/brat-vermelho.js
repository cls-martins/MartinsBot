/*
O bot irá gerar uma imagem com o texto que você digitar, no estilo Brat azul bebê.
A imagem será enviada como resposta à mensagem que você respondeu ou como uma nova mensagem, dependendo de como você usar o comando.
*/

import fs from "node:fs";
import { PREFIX } from "../../config.js";
import { gerarBratArquivo } from "../../utils/bratGerador.js";

export default {
  name: "brat-vermelho",
  description: "Cria imagem ou figurinha estilo Brat vermelho",
  commands: ["brat-vermelho"],
  usage: `${PREFIX}brat-vermelho <texto> [fig]`,
  handle: async ({
    args,
    replyText,
    socket,
    remoteJid,
    webMessage,
    sendSuccessReact,
    sendErrorReply,
  }) => {
    const palavras = [...args];
    let virarFig = false;

    if (
      palavras.length > 0 &&
      ["fig", "figurinha", "sticker"].includes(
        palavras[palavras.length - 1].toLowerCase()
      )
    ) {
      virarFig = true;
      palavras.pop();
    }

    // O texto da mensagem respondida já vem pronto em `replyText`
    // (o bot extrai da mensagem citada). O fallback lê direto da
    // mensagem citada, cobrindo também legenda de vídeo.
    const citada =
      webMessage?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    const textoCitado =
      replyText ||
      citada?.conversation ||
      citada?.extendedTextMessage?.text ||
      citada?.imageMessage?.caption ||
      citada?.videoMessage?.caption ||
      "";
    const texto = (palavras.join(" ").trim() || textoCitado).toLowerCase();

    if (!texto) {
      return await sendErrorReply(
        `Responda a uma mensagem ou escreva na frente do comando\n\nExemplo: ${PREFIX}brat-vermelho martins bot`
      );
    }

    let arquivo = null;

    try {
      await sendSuccessReact();
      arquivo = await gerarBratArquivo(texto, { fundo: "#FF3B30", riscado: false });

      if (virarFig) {
        await socket.sendMessage(
          remoteJid,
          { sticker: fs.readFileSync(arquivo) },
          { quoted: webMessage }
        );
      } else {
        await socket.sendMessage(
          remoteJid,
          { image: fs.readFileSync(arquivo), caption: `Quer transformar em figurinha? Responda com "${PREFIX}sticker"` },
          { quoted: webMessage }
        );
      }
    } catch (err) {
      console.error("Erro no brat-vermelho:", err);
      await sendErrorReply("❌ Deu erro ao gerar o brat azul.");
    } finally {
      if (arquivo && fs.existsSync(arquivo)) {
        await fs.promises.rm(arquivo, { force: true }).catch(() => {});
      }
    }
  },
};
