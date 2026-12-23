/**
 * Direcionador
 * de comandos.
 *
 * Aqui estão funções para lidar com comandos recebidos, verificando permissões, prefixos, grupos ativos e outros critérios antes de executar o comando apropriado.
 * As funções verificam se o comando é válido, se o usuário tem permissão para executá-lo, se o grupo está ativo e se o comando está habilitado no grupo.
 * Além disso, o módulo lida com respostas automáticas, anti-link, auto-sticker e outras funcionalidades relacionadas a grupos.
 * Ele também captura erros durante a execução do comando e fornece mensagens de erro apropriadas para o usuário.
 */
import { BOT_EMOJI, ONLY_GROUP_ID, OWNER_LID } from "../config.js";
import {
  DangerError,
  InvalidParameterError,
  WarningError,
} from "../errors/index.js";
import {
  checkPermission,
  hasTypeAndCommand,
  isAdmin,
  isBotOwner,
  isLink,
  verifyPrefix,
} from "../middlewares/index.js";
import { processAutoSticker } from "../services/sticker.js";
import { badMacHandler } from "./badMacHandler.js";
import {
  getAutoResponderResponse,
  getPrefix,
  getDisabledCommandsGroup,
  isActiveAntiLinkGroup,
  isActiveAutoResponderGroup,
  isActiveAutoStickerGroup,
  isActiveGroup,
  isActiveOnlyAdmins,
} from "./database.js";
import { findCommandImport } from "./index.js";
import { errorLog } from "./logger.js";
// Importa a verificação de ajudantes por grupo
import { isHelper } from "../commands/admin/ajudante.js";
import { isAntiImune } from "./antiImunes.js";

/**
 * @param {CommandHandleProps} paramsHandler
 * @param {number} startProcess
 */
export async function dynamicCommand(paramsHandler, startProcess) {
  const {
    commandName,
    fullMessage,
    prefix,
    remoteJid,
    sendErrorReply,
    sendReact,
    sendReply,
    sendWarningReply,
    socket,
    userLid,
    webMessage,
  } = paramsHandler;

  const activeGroup = isActiveGroup(remoteJid);

  // A palavra "prefixo" sozinha sempre responde, mesmo com o grupo
  // desativado ou no privado.
  if (fullMessage.trim().toLocaleLowerCase() === "bot") {
    const groupPrefix = getPrefix(remoteJid);
    await sendReact(BOT_EMOJI);
    await sendReply(
      `Para acessar meus comandos, use ${groupPrefix}menu.`
    );
    return;
  }

  if (fullMessage.trim().toLocaleLowerCase() === "prefixo") {
    const groupPrefix = getPrefix(remoteJid);
    await sendReact(BOT_EMOJI);
    await sendReply(
      `O padrão é: ${groupPrefix}\n\nUse ${groupPrefix}menu para ver os comandos disponíveis!`
    );
    return;
  }

  if (activeGroup && isActiveAntiLinkGroup(remoteJid) && isLink(fullMessage) && !isAntiImune(remoteJid, userLid)) {
    if (!userLid) {
      return;
    }

    if (!(await isAdmin({ remoteJid, userLid, socket }))) {
      await socket.groupParticipantsUpdate(remoteJid, [userLid], "remove");

      await sendReply(
        "Anti-link ativado! Você foi removido por enviar um link!"
      );

      await socket.sendMessage(remoteJid, {
        delete: {
          remoteJid,
          fromMe: false,
          id: webMessage.key.id,
          participant: webMessage.key.participant,
        },
      });

      return;
    }
  }

  // Auto-sticker não atropela o comando de figurinha com áudio.
  const isSoundStickerCommand = [
    "stickeraudio",
    "figaudio",
    "figurinhaaudio",
    "soundsticker",
  ].includes(commandName);

  if (activeGroup && isActiveAutoStickerGroup(remoteJid) && !isSoundStickerCommand) {
    const processed = await processAutoSticker(paramsHandler);

    if (processed) {
      return;
    }
  }

  const { type, command } = await findCommandImport(commandName);

  if (ONLY_GROUP_ID && ONLY_GROUP_ID !== remoteJid) {
    return;
  }

  if (activeGroup) {
    if (
      !verifyPrefix(prefix, remoteJid) ||
      !hasTypeAndCommand({ type, command })
    ) {
      if (isActiveAutoResponderGroup(remoteJid)) {
        const response = getAutoResponderResponse(fullMessage);

        if (response) {
          await sendReply(response);
        }
      }

      if (fullMessage.toLocaleLowerCase().includes("prefixo")) {
        await sendReact(BOT_EMOJI);
        const groupPrefix = getPrefix(remoteJid);
        await sendReply(
          `O padrão é: ${groupPrefix}\n\nUse ${groupPrefix}menu para ver os comandos disponíveis!`
        );
      }

      return;
    }

    // --- LIBERAÇÃO DOS AJUDANTES NO MIDDLEWARE ---
    const senderJid = webMessage.key.participant || webMessage.key.remoteJid;
    const HELPER_ALLOWED = ["delete", "warn", "unwarn", "mute", "unmute", "bloquear-figurinha", "cadastrar-gemidao"];
    const isAuthorizedHelper =
      (isHelper(remoteJid, userLid) || isHelper(remoteJid, senderJid)) &&
      HELPER_ALLOWED.includes(command?.name);
    let hasStandardPermission = await checkPermission({ type, ...paramsHandler });

    // Planos é só do dono do bot: nem dono do grupo entra.
    if (["planos", "adc"].includes(command?.name) && userLid !== OWNER_LID) {
      hasStandardPermission = false;
    }

    // Se for comando da pasta admin, permite se tiver a permissão normal OU se for um ajudante válido do grupo
    if (!hasStandardPermission && !isAuthorizedHelper && command?.name !== "ajudantes") {
      // Membro confunde !planos (do dono) com !plano (do grupo):
      // mostra a mensagem do plano do grupo em vez do erro.
      if (command?.name === "planos") {
        const { default: plano } = await import(
          "../commands/member/plano.js"
        );
        await plano.handle(paramsHandler);
        return;
      }
      await sendErrorReply(
        "Você não tem permissão para executar este comando!"
      );
      return;
    }

    if (
      isActiveOnlyAdmins(remoteJid) &&
      !(await isAdmin({ remoteJid, userLid, socket })) &&
      !isAuthorizedHelper
    ) {
      await sendWarningReply(
        "Somente administradores podem executar comandos!"
      );
      return;
    }
  }

  if (!isBotOwner({ userLid }) && !activeGroup) {
    if (
      verifyPrefix(prefix, remoteJid) &&
      hasTypeAndCommand({ type, command })
    ) {
      if (command.name !== "on") {
        await sendWarningReply(
          "Este grupo está desativado! Peça para o dono do grupo ativar o bot!"
        );
        return;
      }

      const senderJid = webMessage.key.participant || webMessage.key.remoteJid;
      const isAuthorizedHelper =
        (isHelper(remoteJid, userLid) || isHelper(remoteJid, senderJid)) &&
        ["delete", "warn", "unwarn", "mute", "unmute", "bloquear-figurinha", "cadastrar-gemidao"].includes(command?.name);

      if (!(await checkPermission({ type, ...paramsHandler })) && !isAuthorizedHelper) {
        await sendErrorReply(
          "Você não tem permissão para executar este comando!"
        );
        return;
      }
    } else {
      return;
    }
  }

  if (!verifyPrefix(prefix, remoteJid)) {
    return;
  }

  const groupPrefix = getPrefix(remoteJid);

  if (fullMessage === groupPrefix) {
    await sendReact(BOT_EMOJI);
    await sendReply(
      `Este é meu prefixo! Use ${groupPrefix}menu para ver os comandos disponíveis!`
    );

    return;
  }

  if (!hasTypeAndCommand({ type, command })) {
    await sendWarningReply(
      `Comando não encontrado! Use ${groupPrefix}menu para ver os comandos disponíveis!`
    );

    return;
  }

  // --- VERIFICAÇÃO DE COMANDO BLOQUEADO NO GRUPO ---
  if (activeGroup && command) {
    const disabledCommands = getDisabledCommandsGroup(remoteJid);
    
    // Verifica por nome oficial, termo digitado ou qualquer alias/sinônimo do comando
    const isBlocked =
      disabledCommands.includes(command.name) ||
      disabledCommands.includes(commandName) ||
      (command.commands && command.commands.some((alias) => disabledCommands.includes(alias)));

    if (isBlocked) {
      await sendWarningReply(
        `⚠️ O comando \`${commandName}\` está desativado neste grupo pelos administradores!`
      );
      return;
    }
  }

  try {
    await command.handle({
      ...paramsHandler,
      type,
      startProcess,
    });
  } catch (error) {
    if (badMacHandler.handleError(error, `command:${command?.name}`)) {
      await sendWarningReply(
        "Erro temporário de sincronização. Tente novamente em alguns segundos."
      );
      return;
    }

    if (badMacHandler.isSessionError(error)) {
      errorLog(
        `Erro de sessão durante execução de comando ${command?.name}: ${error.message}`
      );
      await sendWarningReply(
        "Erro de comunicação. Tente executar o comando novamente."
      );
      return;
    }

    if (error instanceof InvalidParameterError) {
      await sendWarningReply(`Parâmetros inválidos! ${error.message}`);
    } else if (error instanceof WarningError) {
      await sendWarningReply(error.message);
    } else if (error instanceof DangerError) {
      await sendErrorReply(error.message);
    } else if (error.isAxiosError) {
      const messageText = error.response?.data?.message || error.message;
      const url = error.config?.url || "URL não disponível";

      const isSpiderAPIError = url.includes("api.spiderx.com.br");

      await sendErrorReply(
        `Ocorreu um erro ao executar uma chamada remota para ${
          isSpiderAPIError ? "a Spider X API" : url
        } no comando ${command.name}!
      
📄 *Detalhes*: ${messageText}`
      );
    } else {
      errorLog("Erro ao executar comando", error);
      await sendErrorReply(
        `Ocorreu um erro ao executar o comando ${command.name}!
      
📄 *Detalhes*: ${error.message}`
      );
    }
  }
}
