/*
Coloca advertencia em um membro de grupo
*/

import { BOT_LID, OWNER_LID, PREFIX } from "../../config.js";
import { DangerError, InvalidParameterError } from "../../errors/index.js";
import { onlyNumbers } from "../../utils/index.js";
import { errorLog } from "../../utils/logger.js";
import { addWarn, getWarnLimit } from "../../utils/warnSystem.js";
import { isHelper } from "./ajudante.js";
import { deleteQuotedMessage } from "../../utils/quoted.js";

export default {
  name: "warn",
  description: "Aplica advertência a um membro.",
  commands: ["warn", "advertir", "adverter", "advt"],
  usage: `${PREFIX}warn @usuario <motivo> ou responda a mensagem com ${PREFIX}warn <motivo>`,
  handle: async ({
    args,
    isReply,
    replyLid,
    remoteJid,
    userLid,
    sendReply,
    sendErrorReply,
    socket,
    isGroup,
    getGroupMetadata,
    webMessage,
  }) => {
    try {
      if (isGroup) {
        const senderJid = webMessage.key.participant || webMessage.key.remoteJid;
        const cleanSenderNumber = senderJid ? senderJid.replace(/[^0-9]/g, "") : "";

        const groupMetadata = await getGroupMetadata();
        const senderParticipant = groupMetadata.participants.find(p => {
          const pNumber = p.id.replace(/[^0-9]/g, "");
          return pNumber === cleanSenderNumber;
        });
        const isAdmin = senderParticipant?.admin === "admin" || senderParticipant?.admin === "superadmin";

        const isAuthorizedHelper = isHelper(remoteJid, senderJid) || (userLid && isHelper(remoteJid, userLid));

        if (!isAdmin && !isAuthorizedHelper) {
          throw new DangerError("Apenas administradores e ajudantes podem usar este comando!");
        }
      }

      if (!args.length && !isReply) {
        throw new InvalidParameterError(
          "Mencione um usuário ou responda a uma mensagem.",
        );
      }

      // Respondendo uma mensagem, o alvo é quem mandou a mensagem citada
      // e todo o texto depois do comando é o motivo, sem precisar mencionar.
      // Sem responder, o primeiro argumento precisa ser a menção.
      const primeiroEhMencao = args.length > 0 && args[0].includes("@");
      if (!isReply && args.length && !primeiroEhMencao) {
        throw new InvalidParameterError('Use "@" ao mencionar um usuário.');
      }

      const targetLid = isReply ? replyLid : `${onlyNumbers(args[0])}@lid`;

      if (!targetLid) {
        throw new InvalidParameterError("Membro inválido!");
      }

      if (targetLid === userLid) {
        throw new DangerError("Você não pode se advertir!");
      }

      if (targetLid === BOT_LID || targetLid === OWNER_LID) {
        throw new DangerError("Não é possível advertir este usuário.");
      }

      const reason =
        (primeiroEhMencao ? args.slice(1) : args).join(" ").trim() ||
        "Advertência genérica";
      const newCount = addWarn(remoteJid, targetLid, reason);
      if (isReply) await deleteQuotedMessage(socket, remoteJid, webMessage);
      const limit = getWarnLimit(remoteJid);

      await sendReply(
        `⚠️ *@${targetLid.split("@")[0]}* foi advertido!\n` +
          `Motivo: _"${reason}"_\n` +
          `Total: ${newCount}/${limit} advertências`,
        [targetLid],
      );

      if (newCount >= limit) {
        await socket.groupParticipantsUpdate(remoteJid, [targetLid], "remove");

        await sendReply(
          "❌ Limite de advertências atingido. Usuário removido.",
        );
      }
    } catch (error) {
      errorLog(JSON.stringify(error, null, 2));
      await sendErrorReply(`Erro: ${error.message}`);
    }
  },
};
