/*
Comando para jogar Forca Individual ou Multiplayer (!forca) no grupo,
com 10 temas (30 palavras cada), boneco ASCII, ranking e timeout de 5 min por inatividade.
*/

import { PREFIX } from "../../config.js";
import {
  cleanJid,
  createForcaSession,
  endForca,
  findTheme,
  FORCA_THEMES,
  formatBoardMessage,
  formatThemeMenu,
  getActiveForca,
  getRankingText,
  processGuess,
  resetInactivityTimer,
  selectThemeForSession,
} from "../../services/forcaGame.js";

const READ_MORE = "\u200B".repeat(4001);

const RULES_TEXT = (prefix) =>
  `🪢🎮 *JOGO DA FORCA (INDIVIDUAL & MULTIPLAYER)*\n${READ_MORE}\n` +
  `Como jogar:\n` +
  `• *${prefix}forca individual* — inicia uma partida só sua (ninguém mais pode dar palpites).\n` +
  `• *${prefix}forca multiplayer* — inicia uma partida onde *qualquer pessoa do grupo* pode chutar letras e gastar as vidas compartilhadas!\n` +
  `• *${prefix}forca tema <1 a 10 ou nome>* — escolhe o tema da rodada.\n` +
  `• *${prefix}forca <letra>* — chuta uma letra (ex: *${prefix}forca a*, *${prefix}forca b*).\n` +
  `• *${prefix}forca <palavra>* — arrisca a palavra inteira de uma vez.\n` +
  `• *${prefix}forca status* — mostra o boneco e as letras atuais.\n` +
  `• *${prefix}forca rank* — ranking de quem mais acertou palavras no grupo.\n` +
  `• *${prefix}forca encerrar* — encerra a partida atual (também encerra sozinho após 5 min sem resposta).\n\n` +
  `📚 *10 Temas disponíveis (30 palavras cada):*\n` +
  FORCA_THEMES.map((t) => `${t.id}. ${t.name}`).join("\n");

function getSenderInfo(webMessage, userLid) {
  const senderJid =
    userLid ||
    webMessage?.key?.participant ||
    webMessage?.participant ||
    webMessage?.key?.remoteJid;
  const pushName = webMessage?.pushName || cleanJid(senderJid) || "Jogador";
  return { jid: senderJid, name: pushName };
}

function bindInactivityWatch(socket, remoteJid) {
  resetInactivityTimer(remoteJid, async () => {
    await socket.sendMessage(remoteJid, {
      text: "⌛ *Jogo da Forca encerrado por 5 minutos de inatividade!*",
    });
  });
}

export default {
  name: "forca",
  description:
    "Jogo da Forca Individual ou Multiplayer com 10 temas (30 palavras cada) e ranking.",
  commands: ["forca"],
  usage: `${PREFIX}forca multiplayer`,
  /**
   * @param {CommandHandleProps} paramsHandler
   */
  handle: async (paramsHandler) => {
    const {
      args = [],
      socket,
      remoteJid,
      isGroup,
      webMessage,
      userLid,
      sendReply,
    } = paramsHandler;

    const replyText = async (text, mentions = []) => {
      if (typeof sendReply === "function" && mentions.length === 0) {
        return sendReply(text);
      }
      return socket.sendMessage(
        remoteJid,
        { text, mentions },
        { quoted: webMessage }
      );
    };

    if (!isGroup) {
      await replyText("Esse jogo da forca foi feito pra rodar em *grupos*!");
      return;
    }

    const sender = getSenderInfo(webMessage, userLid);
    const sub = String(args[0] || "").toLowerCase().trim();

    if (!sub) {
      await replyText(RULES_TEXT(PREFIX));
      return;
    }

    if (sub === "rank" || sub === "ranking") {
      const rank = getRankingText(remoteJid, PREFIX);
      await replyText(rank.text, rank.mentions);
      return;
    }

    if (sub === "encerrar" || sub === "parar" || sub === "sair" || sub === "fim") {
      const active = getActiveForca(remoteJid);
      if (!active) {
        await replyText("Não tem nenhum jogo da forca rolando agora.");
        return;
      }
      endForca(remoteJid);
      await replyText(
        `🛑 *Jogo da Forca encerrado!*` +
          (active.secretWord ? ` A palavra era: *${active.secretWord}*.` : "")
      );
      return;
    }

    if (sub === "individual" || sub === "solo") {
      const existing = getActiveForca(remoteJid);
      if (existing) {
        await replyText(
          `Já existe uma partida de Forca rolando neste grupo! Termine ela ou use *${PREFIX}forca encerrar* antes de abrir outra.`
        );
        return;
      }

      const preTheme = args.slice(1).join(" ");
      const res = createForcaSession(remoteJid, "individual", sender, PREFIX, preTheme);
      bindInactivityWatch(socket, remoteJid);
      await replyText(res.text, res.mentions);
      return;
    }

    if (sub === "multiplayer" || sub === "multi" || sub === "grupo") {
      const existing = getActiveForca(remoteJid);
      if (existing) {
        await replyText(
          `Já existe uma partida de Forca rolando neste grupo! Termine ela ou use *${PREFIX}forca encerrar* antes de abrir outra.`
        );
        return;
      }

      const preTheme = args.slice(1).join(" ");
      const res = createForcaSession(remoteJid, "multiplayer", sender, PREFIX, preTheme);
      bindInactivityWatch(socket, remoteJid);
      await replyText(res.text, res.mentions);
      return;
    }

    const active = getActiveForca(remoteJid);

    if (sub === "tema" || sub === "temas") {
      if (!active) {
        await replyText(
          `Comece primeiro com *${PREFIX}forca individual* ou *${PREFIX}forca multiplayer*!`
        );
        return;
      }

      if (active.stage !== "theme") {
        await replyText(
          `A partida já está em andamento com o tema *${active.theme.name}*! Use *${PREFIX}forca status* para ver a palavra.`
        );
        return;
      }

      if (
        active.mode === "individual" &&
        cleanJid(sender.jid) !== active.owner.cleanId
      ) {
        await replyText(
          `Apenas @${active.owner.cleanId} pode escolher o tema desta partida individual!`,
          [active.owner.jid]
        );
        return;
      }

      const query = args.slice(1).join(" ");
      const theme = findTheme(query);
      if (!theme) {
        const menu = formatThemeMenu(active, PREFIX);
        await replyText(
          `❌ Tema não encontrado. Escolha um número de *1 a 10* ou o nome do tema:\n\n` +
            menu.text,
          menu.mentions
        );
        return;
      }

      const res = selectThemeForSession(remoteJid, theme, PREFIX);
      bindInactivityWatch(socket, remoteJid);
      await replyText(res.text, res.mentions);
      return;
    }

    if (sub === "status" || sub === "ver" || sub === "palavra") {
      if (!active) {
        await replyText(
          `Nenhuma partida ativa! Comece com *${PREFIX}forca individual* ou *${PREFIX}forca multiplayer*.`
        );
        return;
      }
      if (active.stage === "theme") {
        const menu = formatThemeMenu(active, PREFIX);
        await replyText(menu.text, menu.mentions);
        return;
      }
      const board = formatBoardMessage(active, PREFIX);
      await replyText(board.text, board.mentions);
      return;
    }

    // Se a partida ainda está esperando escolha de tema e a pessoa digitou "!forca 1" ou "!forca animais"
    if (active && active.stage === "theme") {
      if (
        active.mode === "individual" &&
        cleanJid(sender.jid) !== active.owner.cleanId
      ) {
        await replyText(
          `Apenas @${active.owner.cleanId} pode escolher o tema desta partida individual!`,
          [active.owner.jid]
        );
        return;
      }

      const theme = findTheme(args.join(" "));
      if (!theme) {
        const menu = formatThemeMenu(active, PREFIX);
        await replyText(
          `Escolha primeiro um tema válido (1 a 10):\n\n` + menu.text,
          menu.mentions
        );
        return;
      }

      const res = selectThemeForSession(remoteJid, theme, PREFIX);
      bindInactivityWatch(socket, remoteJid);
      await replyText(res.text, res.mentions);
      return;
    }

    // Caso contrário, trata como chute de letra (!forca a) ou palavra (!forca chutar abacaxi / !forca abacaxi)
    if (!active) {
      await replyText(
        `Nenhuma partida de Forca ativa no grupo! Comece com *${PREFIX}forca individual* ou *${PREFIX}forca multiplayer*.`
      );
      return;
    }

    const rawGuess =
      sub === "chutar" || sub === "letra" || sub === "palavra"
        ? args.slice(1).join(" ")
        : args.join(" ");

    const result = processGuess(remoteJid, sender, rawGuess, PREFIX);
    if (result.ok && !result.ended) {
      bindInactivityWatch(socket, remoteJid);
    }
    await replyText(result.text, result.mentions);
  },
};
