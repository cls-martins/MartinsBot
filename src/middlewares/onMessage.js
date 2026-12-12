/**
 * Evento chamado quando uma mensagem
 * é recebida no grupo do WhatsApp.
 *
 * Entrada/saída de participantes NÃO passa mais por aqui:
 * o zapo emite isso como um evento "group" próprio, tratado
 * diretamente em loader.js.
 *
 * @author Dev Gui
 */
import { BOT_LID, DEVELOPER_MODE, OWNER_LID } from "../config.js";
import { badMacHandler } from "../utils/badMacHandler.js";
import {
  checkIfMemberIsMuted,
  incrementMutedMessageCount,
  unmuteMember,
} from "../utils/database.js";
import { dynamicCommand } from "../utils/dynamicCommand.js";
import { isAtLeastMinutesInPast } from "../utils/index.js";
import { loadCommonFunctions } from "../utils/loadCommonFunctions.js";
import { errorLog, infoLog } from "../utils/logger.js";
import { recordMessageEnvelope } from "../utils/messageEnvelopeRegistry.js";
import { hasPaymentMessage } from "../utils/paymentMessage.js";
import { handleAfkReferences } from "./afkHandler.js";
import { customMiddleware } from "./customMiddleware.js";
import { messageHandler } from "./messageHandler.js";
import { handleAntiPhotoSpam } from "../utils/antiPhotoSpam.js";

function normalizeId(jid) {
  if (!jid) return "";
  return String(jid).split(":")[0].split("@")[0].trim();
}

function unwrapMessage(message) {
  if (!message) return null;
  if (message.ephemeralMessage?.message) {
    return unwrapMessage(message.ephemeralMessage.message);
  }
  if (message.viewOnceMessage?.message) {
    return unwrapMessage(message.viewOnceMessage.message);
  }
  if (message.viewOnceMessageV2?.message) {
    return unwrapMessage(message.viewOnceMessageV2.message);
  }
  if (message.documentWithCaptionMessage?.message) {
    return unwrapMessage(message.documentWithCaptionMessage.message);
  }
  return message;
}

function isMentionOrReplyToMe(webMessage, socket) {
  if (!webMessage?.message || webMessage.key?.fromMe) return false;

  const myIds = new Set(
    [
      socket?.user?.id,
      socket?.user?.lid,
      socket?.authState?.creds?.me?.id,
      socket?.authState?.creds?.me?.lid,
      BOT_LID,
      OWNER_LID,
    ]
      .map(normalizeId)
      .filter(Boolean),
  );

  if (!myIds.size) return false;

  const msg = unwrapMessage(webMessage.message);
  if (!msg) return false;

  const content =
    msg.extendedTextMessage ||
    msg.imageMessage ||
    msg.videoMessage ||
    msg.audioMessage ||
    msg.stickerMessage ||
    msg.documentMessage ||
    msg.reactionMessage ||
    null;

  const ctx = content?.contextInfo || msg.contextInfo;
  if (!ctx) return false;

  const mentioned = (ctx.mentionedJid || []).map(normalizeId);
  const isMentioned = mentioned.some((id) => myIds.has(id));

  const quotedParticipant = normalizeId(ctx.participant);
  const isReplyToMe = Boolean(quotedParticipant) && myIds.has(quotedParticipant);

  return isMentioned || isReplyToMe;
}

export async function onMessage({ socket, event, startProcess }) {
  if (!event) {
    return;
  }

  const webMessage = event;

  if (DEVELOPER_MODE) {
    infoLog(
      `\n\n⪨========== [ MENSAGEM RECEBIDA ] ==========⪩ \n\n${JSON.stringify(
        webMessage,
      )}`,
    );
  }

  try {
    if (!webMessage?.key?.remoteJid?.endsWith("@g.us")) {
      return;
    }

    const timestamp = Number(
      webMessage.messageTimestamp?.toNumber?.() ??
        webMessage.messageTimestamp ??
        webMessage.timestampSeconds ??
        0,
    );

    // Registra o envelope (id -> autor/estado) de TODA mensagem de grupo,
    // para corroborar marcações de pagamento e impedir forja (banir inocente).
    recordMessageEnvelope(webMessage, hasPaymentMessage(webMessage));

    if (webMessage?.message) {
      messageHandler(socket, webMessage);
    }

    if (isAtLeastMinutesInPast(timestamp)) {
      return;
    }

    // Marca como lida apenas mensagens novas que mencionam ou respondem o bot.
    if (isMentionOrReplyToMe(webMessage, socket)) {
      const delayMs = 400 + Math.floor(Math.random() * 500);
      setTimeout(() => {
        socket.readMessages([webMessage.key]).catch(() => {});
      }, delayMs);
    }

    const remoteJid = webMessage?.key?.remoteJid;
    const rawParticipant = webMessage?.key?.participant || webMessage?.participant;
    const cleanParticipantId = rawParticipant?.replace(/:[0-9][0-9]|:[0-9]/g, "");

    if (checkIfMemberIsMuted(remoteJid, cleanParticipantId)) {
      try {
        const { id } = webMessage.key;

        const deleteKey = {
          remoteJid,
          fromMe: false,
          id,
          participant: rawParticipant,
        };

        await socket.sendMessage(remoteJid, { delete: deleteKey });

        const deletedCount = incrementMutedMessageCount(remoteJid, cleanParticipantId);
        const targetNumber = cleanParticipantId ? cleanParticipantId.replace(/[^0-9]/g, "") : "";
        const userMention = rawParticipant || cleanParticipantId;

        if (deletedCount === 2) {
          await socket.sendMessage(remoteJid, {
            text: `⚠️ *1º AVISO* ⚠️\n\n@${targetNumber}, você está mutado e suas mensagens estão a ser apagadas! Pare de enviar mensagens ou sofrerá consequências. *(2/8)*`,
            mentions: [userMention],
          });
        } else if (deletedCount === 5) {
          await socket.sendMessage(remoteJid, {
            text: `🚨 *ÚLTIMO AVISO* 🚨\n\n@${targetNumber}, se continuar a enviar mensagens enquanto estiver mutado, será banido automaticamente do grupo! *(5/8)*`,
            mentions: [userMention],
          });
        } else if (deletedCount >= 8) {
          await socket.sendMessage(remoteJid, {
            text: `🔨 *BANIDO POR INSISTÊNCIA* 🔨\n\n@${targetNumber} atingiu o limite de 8 mensagens enviadas enquanto estava mutado e foi removido do grupo.`,
            mentions: [userMention],
          });

          await socket.groupParticipantsUpdate(remoteJid, [cleanParticipantId], "remove");
          unmuteMember(remoteJid, cleanParticipantId);
        }
      } catch (error) {
        errorLog(
          `Erro ao processar mensagem de membro silenciado (verifique se sou administrador): ${error.message}`,
        );
      }

      return;
    }

    const commonFunctions = loadCommonFunctions({ socket, webMessage });

    if (!commonFunctions) {
      return;
    }

    const spammed = await handleAntiPhotoSpam({
      socket,
      webMessage,
      remoteJid,
      userLid: commonFunctions?.userLid || rawParticipant,
    });

    if (spammed) {
      return;
    }

    await customMiddleware({
      socket,
      webMessage,
      type: "message",
      commonFunctions,
    });

    await handleAfkReferences({ webMessage, commonFunctions });

    await dynamicCommand(commonFunctions, startProcess);
  } catch (error) {
    if (badMacHandler.handleError(error, "message-processing")) {
      return;
    }

    if (badMacHandler.isSessionError(error)) {
      errorLog(`Erro de sessão ao processar mensagem: ${error.message}`);
      return;
    }

    errorLog(
      `Erro ao processar mensagem: ${error.message} | Stack: ${error.stack}`,
    );
  }
}
