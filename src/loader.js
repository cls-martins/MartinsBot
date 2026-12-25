/**
 * Este script é responsável
 * por carregar os eventos
 * que serão escutados pelo
 * socket da Baileys.
 *
 */
import {
  isJidBroadcast,
  isJidNewsletter,
  isJidStatusBroadcast,
} from "baileys";
import { PREFIX } from "./config.js";
import { customMiddleware } from "./middlewares/customMiddleware.js";
import { onCall } from "./middlewares/onCall.js";
import { onGroupParticipantsUpdate } from "./middlewares/onGroupParticipantsUpdate.js";
import { onMessage } from "./middlewares/onMessage.js";
import { badMacHandler } from "./utils/badMacHandler.js";
import { registrarHistorico } from "./utils/atividade.js";
import { getPrefix } from "./utils/database.js";
import { errorLog, infoLog } from "./utils/logger.js";
import {
  getAudioStickerAudio,
  rememberAudioSticker,
} from "./utils/audioSticker.js";
import { resolveStealthRetry } from "./utils/stealthRetry.js";
import {
  conferirPlanos,
  pessoaTemDesconto,
  planosAtivos,
  registrarGrupo,
} from "./utils/planos.js";
import { TEMPO_INICIAL_DIAS } from "./planos.js";
import {
  attachViewOncePending,
  hasMediaLocation,
  hasUsableMediaKey,
  rememberViewOnceMessage,
  viewOnceFromEvent,
} from "./utils/viewOnceCache.js";

function captureViewOnce(socket, event) {
  const found = viewOnceFromEvent(event);

  if (!found) {
    // A Baileys só marca key.isViewOnce e não entrega o corpo. O celular
    // ainda tem a mídia: pede o reenvio para o cache do revelar.
    if (event.key?.isViewOnce && typeof socket?.requestPlaceholderResend !== "function") {
      errorLog(`[!revelar] visu única sem corpo e sem como pedir reenvio chat=${event.key?.remoteJid}`);
    }
    if (event.key?.isViewOnce && typeof socket?.requestPlaceholderResend === "function") {
      socket.requestPlaceholderResend(event.key, { key: event.key }).catch((error) => {
        errorLog(`[!revelar] pedido de reenvio falhou: ${error.message}`);
      });
    }

    return;
  }

  const { type, content } = found;

  rememberViewOnceMessage({
    chatJid: event.key?.remoteJid,
    id: event.key?.id,
    type,
    content,
    messageKey: event.key,
  });

  if (
    type === "extendedTextMessage" ||
    hasMediaLocation(content) ||
    !hasUsableMediaKey(content) ||
    typeof socket?.updateMediaMessage !== "function"
  ) {
    return;
  }

  const pending = socket
    .updateMediaMessage({ key: event.key, message: event.message })
    .then(() => {})
    .catch((error) => {
      errorLog(`[!revelar] não consegui recuperar a mídia: ${error.message}`);
    });

  attachViewOncePending({
    chatJid: event.key?.remoteJid,
    id: event.key?.id,
    pending,
  });
}


/**
 * Mensagem do próprio número do bot só entra se for comando: é assim que o
 * dono usa o bot pelo mesmo número (digitando ou clicando no painel).
 * O resto que o bot envia continua ignorado pra não responder a si mesmo.
 */
export function isOwnCommandMessage(event) {
  const message = event?.message;
  if (!message) {
    return false;
  }

  const interactiveId =
    message.buttonsResponseMessage?.selectedButtonId ||
    message.templateButtonReplyMessage?.selectedId ||
    message.listResponseMessage?.singleSelectReply?.selectedRowId;

  if (interactiveId) {
    return true;
  }

  const paramsJson =
    message.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
  if (paramsJson) {
    try {
      const params = JSON.parse(paramsJson);
      if (params?.id || params?.selectedId || params?.selectedRowId) {
        return true;
      }
    } catch {}
  }

  const text =
    message.conversation ||
    message.extendedTextMessage?.text ||
    message.imageMessage?.caption ||
    message.videoMessage?.caption ||
    "";

  const prefix = getPrefix(event.key?.remoteJid) || PREFIX;
  return text.trimStart().startsWith(prefix);
}

export function load(socket) {
  const safeEventHandler = async (callback, eventName) => {
    try {
      await callback();
    } catch (error) {
      if (badMacHandler.handleError(error, eventName)) {
        return;
      }
      errorLog(`Erro ao processar evento ${eventName}: ${error.message}`);
      if (error.stack) {
        errorLog(`Stack trace: ${error.stack}`);
      }
    }
  };

  socket.ev.on("messages.upsert", ({ messages }) => {
    for (const event of messages || []) {
      const jid = event.key?.remoteJid ?? "";

      if (
        isJidBroadcast(jid) ||
        isJidStatusBroadcast(jid) ||
        isJidNewsletter(jid)
      ) {
        continue;
      }

      const startProcess = Date.now();

      resolveStealthRetry(event);
      captureViewOnce(socket, event);
      rememberAudioSticker(event.key?.remoteJid, event.key?.id, event.message);

      // Mensagem do próprio bot: só processa se for comando (dono usando o
      // mesmo número). Sem isso, ele ignora os comandos dele mesmo.
      const isOwnAudioSticker =
        event.key?.fromMe &&
        !!getAudioStickerAudio(event.message?.audioStickerMessage?.message || event.message);

      if (event.key?.fromMe && !isOwnCommandMessage(event) && !isOwnAudioSticker) {
        continue;
      }

      if (event.key?.fromMe && !event.key.participant) {
        event.key.participant =
          socket.user?.lid || socket.user?.id || event.key.participant;
      }

      safeEventHandler(
        () => onMessage({ socket, event, startProcess }),
        "message",
      );
    }
  });

  // Histórico antigo que o WhatsApp sincroniza: alimenta a
  // contagem do !ativos com as mensagens de antes do comando.
  socket.ev.on("messaging-history.set", ({ messages }) => {
    try {
      registrarHistorico(messages);
      if (messages?.length) {
        infoLog(`Histórico sincronizado: ${messages.length} mensagens.`);
      }
    } catch {}
  });

  socket.ev.on("call", (calls) => {
    safeEventHandler(() => onCall({ socket, calls }), "call");
  });

  socket.ev.on("group-participants.update", (event) => {
    if (event.action !== "add" && event.action !== "remove") {
      return;
    }

    for (const participant of event.participants || []) {
      const jid = participant?.id || participant;

      // O próprio bot entrou no grupo: começa a contagem do plano
      // e avisa como funciona.
      const numeroBot = String(socket.user?.id || "").replace(/[^0-9]/g, "");
      const lidBot = String(socket.user?.lid || "").replace(/[^0-9]/g, "");
      const numeroParticipante = String(jid || "").replace(/[^0-9]/g, "");
      if (
        event.action === "add" &&
        planosAtivos() &&
        numeroParticipante &&
        (numeroParticipante === numeroBot || numeroParticipante === lidBot)
      ) {
        safeEventHandler(async () => {
          const nome = await socket
            .groupMetadata(event.id)
            .then((m) => m.subject)
            .catch(() => null);
          registrarGrupo(event.id, nome, pessoaTemDesconto(event.author));
          await socket.sendMessage(event.id, {
            text: `⚜️ Olá! Sou o MartinsBot. Vocês têm ${TEMPO_INICIAL_DIAS} dias pra testar. Pra ver os planos e renovar, qualquer pessoa do grupo pode usar o comando ${getPrefix(event.id)}plano.`,
          });
        }, "planos");
      }

      safeEventHandler(async () => {
        await customMiddleware({
          socket,
          webMessage: null,
          type: "participant",
          action: event.action,
          data: jid,
          commonFunctions: null,
        });

        await onGroupParticipantsUpdate({
          data: jid,
          remoteJid: event.id,
          socket,
          action: event.action,
        });
      }, "group");
    }
  });

  // Planos: confere quando conecta (antes disso a busca de grupos
  // volta vazia) e depois de hora em hora.
  socket.ev.on("connection.update", (update) => {
    if (update.connection === "open") {
      conferirPlanos(socket).catch(() => {});
    }
  });
  setInterval(() => conferirPlanos(socket).catch(() => {}), 60 * 60 * 1000);

  process.on("uncaughtException", (error) => {
    if (badMacHandler.handleError(error, "uncaughtException")) {
      return;
    }
    errorLog(`Erro não capturado: ${error.message}`);
  });

  process.on("unhandledRejection", (reason) => {
    if (badMacHandler.handleError(reason, "unhandledRejection")) {
      return;
    }
    errorLog(`Promessa rejeitada não tratada: ${reason}`);
  });
}