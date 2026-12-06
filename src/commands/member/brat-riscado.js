/*
Aqui está o código do comando Brat, que gera uma imagem com o texto fornecido pelo usuário.
O bot irá gerar uma imagem com o texto que você digitar, no estilo Brat verde riscado.
A imagem será enviada como resposta à mensagem que você respondeu ou como uma nova mensagem, dependendo de como você usar o comando.
*/

import fs from "node:fs";
import { PREFIX } from "../../config.js";
import { gerarBratArquivo } from "../../utils/bratGerador.js";

export default {
  name: "brat-riscado",
  description: "Cria imagem ou figurinha estilo Brat verde riscado",
  commands: ["brat-riscado"],
  usage: `${PREFIX}brat-riscado <texto> [fig]`,
  handle: async ({
    args,
    quotedMsg,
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

    const textoCitado =
      quotedMsg?.conversation || quotedMsg?.extendedTextMessage?.text || "";
    const texto = (palavras.join(" ").trim() || textoCitado).toLowerCase();

    if (!texto) {
      return await sendErrorReply(`❌ Manda o texto! Ex: \`${PREFIX}brat-riscado martins bot\``);
    }

    let arquivo = null;

    try {
      await sendSuccessReact();
      arquivo = await gerarBratArquivo(texto, { fundo: "#8ACE00", riscado: true });

      if (virarFig) {
        await socket.sendMessage(
          remoteJid,
          { sticker: fs.readFileSync(arquivo) },
          { quoted: webMessage }
        );
      } else {
        await socket.sendMessage(
          remoteJid,
          { image: fs.readFileSync(arquivo) },
          { quoted: webMessage }
        );
      }
    } catch (err) {
      console.error("Erro no brat-riscado:", err);
      await sendErrorReply("❌ Deu erro ao gerar o brat riscado.");
    } finally {
      if (arquivo && fs.existsSync(arquivo)) {
        await fs.promises.rm(arquivo, { force: true }).catch(() => {});
      }
    }
  },
};
