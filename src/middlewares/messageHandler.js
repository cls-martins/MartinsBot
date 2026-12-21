/**
 * Validador de mensagens
 *
 */
import { extractMessageContent } from "baileys";
import { BOT_LID, OWNER_LID } from "../config.js";
import { isGemidao } from "../services/sonik.js";
import {
  applyAntiPaymentRestriction,
  handleQuotedPaymentRestriction,
} from "../utils/antiPaymentAction.js";
import {
  getAudioStickerAudio,
  getQuotedAudioSticker,
} from "../utils/audioSticker.js";
import {
  readGroupRestrictions,
  readRestrictedMessageTypes,
} from "../utils/database.js";
import { hasGroupStatusMessage } from "../utils/groupStatusMessage.js";
import { hasDirectMedia } from "../utils/index.js";
import { errorLog } from "../utils/logger.js";
import { hasPaymentMessage } from "../utils/paymentMessage.js";
import { handleQuotedLinkRestriction } from "../utils/quotedLinkAction.js";
import { addWarn, getWarnLimit } from "../utils/warnSystem.js";
import { rememberName } from "../utils/names.js";
import { isStickerBlocked, stickerHash } from "../utils/blockedStickers.js";
import { guardarJuntar } from "../utils/juntar.js";
import { getPrefix } from "../utils/database.js";
import { isAdmin } from "./index.js";
import { isAntiImune } from "../utils/antiImunes.js";

// Gemidões seguidos por grupo+membro: 3º, 5º e 7º viram warn.
const gemidoesSeguidos = new Map();

export async function messageHandler(socket, webMessage) {
  try {
    if (!webMessage?.key) {
      return;
    }

    const { remoteJid, fromMe, id: messageId } = webMessage.key;

    if (!remoteJid?.endsWith("@g.us")) {
      return;
    }

    const userLid =
      webMessage.key?.participant || webMessage.key?.participantAlt;

    rememberName(userLid, webMessage.pushName);
    rememberName(webMessage.key?.participantAlt, webMessage.pushName);

    const antiGroups = readGroupRestrictions();
    const imuneAnti = isAntiImune(remoteJid, userLid);

    // Áudio de arquivo respondendo uma figurinha: oferece juntar os dois.
    // O WhatsApp manda esse áudio de jeitos diferentes: documento,
    // documento com legenda ou audioMessage sem ser nota de voz.
    const conteudoMsg =
      extractMessageContent(webMessage.message) || webMessage.message;
    const docComLegenda =
      webMessage.message?.documentWithCaptionMessage?.message;
    const audioArquivo =
      conteudoMsg?.documentMessage ||
      docComLegenda?.documentMessage ||
      (conteudoMsg?.audioMessage && !conteudoMsg.audioMessage.ptt
        ? conteudoMsg.audioMessage
        : null);
    const citada =
      audioArquivo?.contextInfo?.quotedMessage ||
      conteudoMsg?.extendedTextMessage?.contextInfo?.quotedMessage;
    const ehAudioArquivo =
      audioArquivo &&
      (audioArquivo === conteudoMsg?.audioMessage ||
        String(audioArquivo.mimetype || "").startsWith("audio/"));
    if (ehAudioArquivo && citada?.stickerMessage && userLid) {
      const figurinha = citada.stickerMessage;
      const tipo = figurinha.audioMessage
        ? "figurinha com som"
        : figurinha.isAnimated
          ? "figurinha animada"
          : "figurinha parada";
      guardarJuntar(remoteJid, userLid, {
        sticker: figurinha,
        audio: audioArquivo,
        audioTipo:
          audioArquivo === conteudoMsg?.audioMessage ? "audio" : "document",
      });
      await socket.sendMessage(
        remoteJid,
        {
          text: `Você respondeu uma ${tipo} com um áudio de arquivo. Quer juntar o áudio com a figurinha?\n\nEscreva \`${getPrefix(remoteJid)}juntar\` que eu mando ela com som.`,
        },
        { quoted: webMessage },
      );
      return;
    }

    // O contrário também: figurinha respondendo um áudio de arquivo.
    const figurinhaEnviada = conteudoMsg?.stickerMessage;
    const citadaFig = figurinhaEnviada?.contextInfo?.quotedMessage;
    const audioCitado =
      citadaFig?.documentMessage ||
      citadaFig?.documentWithCaptionMessage?.message?.documentMessage ||
      (citadaFig?.audioMessage && !citadaFig.audioMessage.ptt
        ? citadaFig.audioMessage
        : null);
    const ehAudioCitado =
      audioCitado &&
      (audioCitado === citadaFig?.audioMessage ||
        String(audioCitado.mimetype || "").startsWith("audio/"));
    if (figurinhaEnviada && ehAudioCitado && userLid) {
      const tipo = figurinhaEnviada.audioMessage
        ? "figurinha com som"
        : figurinhaEnviada.isAnimated
          ? "figurinha animada"
          : "figurinha parada";
      guardarJuntar(remoteJid, userLid, {
        sticker: figurinhaEnviada,
        audio: audioCitado,
        audioTipo:
          audioCitado === citadaFig?.audioMessage ? "audio" : "document",
      });
      await socket.sendMessage(
        remoteJid,
        {
          text: `Você respondeu um áudio de arquivo com uma ${tipo}. Quer juntar o áudio com a figurinha?\n\nEscreva \`${getPrefix(remoteJid)}juntar\` que eu mando ela com som.`,
        },
        { quoted: webMessage },
      );
      return;
    }

    const conteudoFigurinha =
      extractMessageContent(webMessage.message) || webMessage.message;
    if (
      isStickerBlocked(
        remoteJid,
        stickerHash(conteudoFigurinha?.stickerMessage),
      )
    ) {
      await socket.sendMessage(remoteJid, {
        delete: { remoteJid, fromMe, id: messageId, participant: userLid },
      });
      await socket.sendMessage(remoteJid, {
        text: "🚫 Figurinha bloqueada! O membro foi banido por enviar ela nesse grupo!",
      });
      if (userLid) {
        await socket
          .groupParticipantsUpdate(remoteJid, [userLid], "remove")
          .catch(() => {});
      }
      return;
    }

    const conteudoInicial =
      extractMessageContent(webMessage.message) || webMessage.message;
    const audioInicial =
      getAudioStickerAudio(conteudoInicial) ??
      (conteudoInicial?.stickerMessage || conteudoInicial?.audioStickerMessage
        ? getQuotedAudioSticker(webMessage, remoteJid)
        : undefined);

    // Anti-gemidão analisa figurinha com áudio e áudio comum cadastrado.
    // Anti-sticker-audio continua só pra figurinha.
    const audioParaGemidao = audioInicial ?? conteudoInicial?.audioMessage;

    const ehGemidao =
      !!audioParaGemidao &&
      !imuneAnti &&
      !!antiGroups[remoteJid]?.["anti-gemidao"] &&
      (await isGemidao(audioParaGemidao));

    if (
      (audioInicial && !imuneAnti && antiGroups[remoteJid]?.["anti-sticker-audio"]) ||
      ehGemidao
    ) {
      await socket.sendMessage(remoteJid, {
        delete: { remoteJid, fromMe, id: messageId, participant: userLid },
      });

      if (ehGemidao) {
        await socket.sendMessage(remoteJid, {
          text: "🚫 Gemidão apagado com sucesso! Não envie gemidões nesse grupo!",
        });

        const chave = `${remoteJid}:${userLid}`;
        const seguidos = (gemidoesSeguidos.get(chave) || 0) + 1;
        gemidoesSeguidos.set(chave, seguidos);

        if ([3, 5, 7].includes(seguidos) && userLid) {
          const total = addWarn(
            remoteJid,
            userLid,
            "enviou gemidão mesmo com aviso.",
          );
          const limite = getWarnLimit(remoteJid);
          const numero = userLid.replace(/[^0-9]/g, "");

          await socket.sendMessage(remoteJid, {
            text: `⚠️ @${numero} foi advertido!\nMotivo: enviou gemidão mesmo com aviso.\nTotal: ${total}/${limite}`,
            mentions: [userLid],
          });

          if (seguidos >= 7 || total >= limite) {
            gemidoesSeguidos.delete(chave);
            await socket.sendMessage(remoteJid, {
              text: `🚫 @${numero} foi banido por insistência em enviar gemidão.`,
              mentions: [userLid],
            });
            await socket
              .groupParticipantsUpdate(remoteJid, [userLid], "remove")
              .catch(() => {});
          }
        }
      }

      return;
    }

    if (fromMe || !userLid) {
      return;
    }

    const isBotOrOwner = userLid === OWNER_LID || userLid === BOT_LID;

    if (isBotOrOwner) {
      return;
    }

    const isAntiLinkActive = !!antiGroups[remoteJid]?.["anti-link"];
    const isAntiPaymentActive = !!antiGroups[remoteJid]?.["anti-payment"];

    if (
      isAntiLinkActive &&
      !imuneAnti &&
      (await handleQuotedLinkRestriction({ socket, remoteJid, webMessage }))
    ) {
      return;
    }

    const userIsAdmin = await isAdmin({ remoteJid, userLid, socket });

    if (userIsAdmin || imuneAnti) {
      return;
    }

    if (isAntiPaymentActive && hasPaymentMessage(webMessage)) {
      await applyAntiPaymentRestriction({
        socket,
        remoteJid,
        userLid,
        messageKey: {
          remoteJid,
          fromMe: false,
          id: messageId,
          participant: userLid,
        },
      });

      return;
    }

    if (
      isAntiPaymentActive &&
      (await handleQuotedPaymentRestriction({ socket, remoteJid, webMessage }))
    ) {
      return;
    }

    if (
      antiGroups[remoteJid]?.["anti-status-grupo"] &&
      hasGroupStatusMessage(webMessage)
    ) {
      try {
        await socket.groupParticipantsUpdate(remoteJid, [userLid], "remove");

        // Status do grupo (stanza <status>) não some com revogação enviada pela
        // zapo (testado em 18/11/2026): tentar apagar à toa parece abuso, só bane.
        if (!webMessage.message?.groupStatusMessageV2) {
          await socket.sendMessage(remoteJid, {
            delete: webMessage.key,
          });
        }
      } catch (error) {
        errorLog(
          `Erro ao aplicar anti-status-grupo. Verifique se eu estou como admin do grupo! Detalhes: ${error.message}`,
        );
      }
      return;
    }

    // Figurinha com áudio chega sem stickerMessage (só o campo 134 desconhecido),
    // então o hasDirectMedia abaixo não a enxerga: checa antes, pelo áudio.
    const conteudo = extractMessageContent(webMessage.message) || webMessage.message;
    // Respondendo uma mensagem, o WhatsApp não copia o campo de áudio da
    // figurinha: busca o áudio guardado quando ela chegou (cache por id).
    const stickerAudio =
      getAudioStickerAudio(conteudo) ??
      (conteudo?.stickerMessage || conteudo?.audioStickerMessage
        ? getQuotedAudioSticker(webMessage, remoteJid)
        : undefined);

    // anti-sticker-audio apaga toda figurinha com áudio; o anti-gemidão só a
    // que bater com um gemidão cadastrado (por isso só checa se o outro estiver off).
    const deleteAudioSticker =
      !!stickerAudio &&
      (!!antiGroups[remoteJid]?.["anti-sticker-audio"] ||
        (!!antiGroups[remoteJid]?.["anti-gemidao"] &&
          (await isGemidao(stickerAudio))));

    const messageType = Object.keys(readRestrictedMessageTypes()).find((type) =>
      hasDirectMedia(webMessage, type),
    );

    if (!deleteAudioSticker && !messageType) {
      return;
    }

    if (
      !deleteAudioSticker &&
      !antiGroups[remoteJid]?.[`anti-${messageType}`]
    ) {
      return;
    }

    await socket.sendMessage(remoteJid, {
      delete: {
        remoteJid,
        fromMe,
        id: messageId,
        participant: userLid,
      },
    });
  } catch (error) {
    errorLog(
      `Erro ao processar mensagem restrita. Verifique se eu estou como admin do grupo! Detalhes: ${error.message}`,
    );
  }
}
