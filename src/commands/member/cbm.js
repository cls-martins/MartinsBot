/*
Comando para jogar Casa, Beija ou Mata (multiplayer) com sala de inscrição (4+ jogadores),
turnos contínuos, temas, ranking, casamento, vingança e timeout de 5 min por inatividade.
*/

import { PREFIX } from "../../config.js";
import {
  answerMarriage,
  applyChoice,
  advanceTurnOrPrompt,
  clearTurnTimer,
  cycleThemeForGroup,
  decideForChicken,
  endGame,
  formatRoundPrompt,
  getRankingText,
  getSession,
  getThemeForGroup,
  joinLobby,
  leaveLobby,
  MIN_PLAYERS,
  openLobby,
  resetInactivityTimer,
  resolveTarget,
  scheduleTurnTimeout,
  startNextRound,
  triggerRevenge,
  cleanJid,
} from "../../services/cbmGame.js";

const READ_MORE = "\u200B".repeat(4001);

const RULES_TEXT = (prefix) =>
  `💋🔪 *CASA, BEIJA OU MATA (MULTIPLAYER)*${READ_MORE}\n\n` +
  `Como jogar (mínimo ${MIN_PLAYERS} pessoas):\n` +
  `• *${prefix}cbm abrir* — abre uma sala no grupo.\n` +
  `• *${prefix}cbm entrar* — entra na partida (só quem entrar participa!).\n` +
  `• *${prefix}cbm sair* — sai da roda.\n` +
  `• *${prefix}cbm iniciar* — começa quando tiver ${MIN_PLAYERS} ou mais jogadores.\n` +
  `• *${prefix}cbm encerrar* — finaliza a partida atual (também encerra sozinho após 5 min sem resposta).\n` +
  `• *${prefix}cbm tema* — troca a brincadeira:\n` +
  `  1) Casa, Beija ou Mata\n` +
  `  2) Pega, Namora ou Ignora\n` +
  `  3) Viaja, Mora ou Bloqueia\n` +
  `  4) Melhor amigo, Crush ou Inimigo\n` +
  `• *${prefix}cbm rank* — mostra quem mais casou, beijou e morreu (zera após 7 dias sem ninguém jogar).\n\n` +
  `Na hora da jogada:\n` +
  `• *${prefix}casa @pessoa* / *${prefix}beija @pessoa* / *${prefix}mata @pessoa*\n` +
  `• 🐔 Se fugir ou demorar 45s, o bot expõe quem amarelou e decide no lugar!\n` +
  `• 💍 Caiu no CASA? Mande *${prefix}aceito* ou *${prefix}recuso*.\n` +
  `• 🔪 Caiu no MATA? Mande *${prefix}vingança* pra puxar outra rodada com quem te matou no meio!`;

function getSenderInfo(webMessage, userLid) {
  const senderJid =
    userLid ||
    webMessage?.key?.participant ||
    webMessage?.participant ||
    webMessage?.key?.remoteJid;
  const pushName = webMessage?.pushName || cleanJid(senderJid) || "Jogador";
  return { jid: senderJid, name: pushName };
}

function getMentionedJid(webMessage) {
  const ctx =
    webMessage?.message?.extendedTextMessage?.contextInfo ||
    webMessage?.message?.imageMessage?.contextInfo ||
    webMessage?.message?.videoMessage?.contextInfo ||
    null;
  const mentioned = ctx?.mentionedJid || [];
  return mentioned[0] || ctx?.participant || null;
}

function bindInactivityWatch(socket, remoteJid) {
  resetInactivityTimer(remoteJid, async () => {
    await socket.sendMessage(remoteJid, {
      text: "⌛ *Partida de Casa, Beija ou Mata encerrada por 5 minutos de inatividade!*",
    });
  });
}

function armTimeout(socket, remoteJid, prefix) {
  scheduleTurnTimeout(remoteJid, async (session) => {
    const out = decideForChicken(session, prefix);
    await socket.sendMessage(remoteJid, {
      text: out.text,
      mentions: out.mentions || [],
    });
    if (out.startedNextRound) {
      armTimeout(socket, remoteJid, prefix);
    }
  });
}

export default {
  name: "cbm",
  description:
    "Jogo multiplayer Casa, Beija ou Mata com sala de inscrição (4+ jogadores), turnos contínuos, temas, ranking, casamento e vingança.",
  commands: [
    "cbm",
    "casa",
    "mora",
    "namora",
    "melhoramigo",
    "beija",
    "viaja",
    "pega",
    "crush",
    "mata",
    "bloqueia",
    "ignora",
    "inimigo",
    "aceito",
    "recuso",
    "vinganca",
    "vingança",
  ],
  usage: `${PREFIX}cbm abrir`,
  /**
   * @param {CommandHandleProps} paramsHandler
   */
  handle: async (paramsHandler) => {
    const {
      commandName,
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
      await replyText("Esse jogo multiplayer foi feito pra rodar em *grupos*!");
      return;
    }

    const cmd = String(commandName || "").toLowerCase().trim();
    const sender = getSenderInfo(webMessage, userLid);

    if (cmd === "cbm") {
      const sub = String(args[0] || "").toLowerCase().trim();

      if (!sub) {
        await replyText(RULES_TEXT(PREFIX));
        return;
      }

      if (sub === "abrir" || sub === "criar" || sub === "sala") {
        const res = openLobby(remoteJid, sender, PREFIX);
        bindInactivityWatch(socket, remoteJid);
        await replyText(res.text, res.mentions);
        return;
      }

      if (sub === "entrar" || sub === "participar" || sub === "eu") {
        const res = joinLobby(remoteJid, sender, PREFIX);
        bindInactivityWatch(socket, remoteJid);
        await replyText(res.text, res.mentions);
        return;
      }

      if (sub === "sair") {
        const res = leaveLobby(remoteJid, sender, PREFIX);
        if (getSession(remoteJid)) {
          bindInactivityWatch(socket, remoteJid);
        }
        await replyText(res.text, res.mentions);
        return;
      }

      if (sub === "encerrar" || sub === "parar" || sub === "fim") {
        const session = getSession(remoteJid);
        if (!session) {
          await replyText("Não tem nenhuma partida de CBM rolando agora.");
          return;
        }
        endGame(remoteJid);
        await replyText("🛑 *Partida de Casa, Beija ou Mata encerrada!*");
        return;
      }

      if (sub === "tema") {
        const themeName = args.slice(1).join(" ");
        const nextTheme = cycleThemeForGroup(remoteJid, themeName);
        await replyText(
          `🎲 *TEMA ALTERADO!*\n` +
            `Agora estamos jogando: *${nextTheme.label}*\n` +
            `(${nextTheme.opt1.emoji} ${nextTheme.opt1.name} • ${nextTheme.opt2.emoji} ${nextTheme.opt2.name} • ${nextTheme.opt3.emoji} ${nextTheme.opt3.name})`
        );
        return;
      }

      if (sub === "rank" || sub === "ranking") {
        const rank = getRankingText(remoteJid, PREFIX);
        await replyText(rank.text, rank.mentions);
        return;
      }

      if (sub === "fugir" || sub === "amarelar" || sub === "pular") {
        const session = getSession(remoteJid);
        if (!session || session.status !== "playing" || !session.round) {
          await replyText(`Não tem nenhuma rodada rolando. Use *${PREFIX}cbm abrir*!`);
          return;
        }
        if (cleanJid(sender.jid) !== session.round.decider.cleanId) {
          await replyText("Só quem tá na vez pode amarelar da própria decisão!");
          return;
        }
        bindInactivityWatch(socket, remoteJid);
        const out = decideForChicken(session, PREFIX);
        await replyText(out.text, out.mentions || []);
        if (out.startedNextRound) {
          armTimeout(socket, remoteJid, PREFIX);
        }
        return;
      }

      if (sub === "iniciar" || sub === "start" || sub === "comecar" || sub === "começar") {
        const session = getSession(remoteJid);
        if (!session) {
          const res = openLobby(remoteJid, sender, PREFIX);
          bindInactivityWatch(socket, remoteJid);
          await replyText(
            `Nenhuma sala estava aberta, então abri uma agora! Chame mais ${MIN_PLAYERS - 1} pessoa(s) com *${PREFIX}cbm entrar* e depois mande *${PREFIX}cbm iniciar*.\n\n` +
              res.text,
            res.mentions
          );
          return;
        }

        try {
          const round = startNextRound(remoteJid, PREFIX);
          bindInactivityWatch(socket, remoteJid);
          const prompt = formatRoundPrompt(round, PREFIX);
          await replyText(prompt.text, prompt.mentions);
          armTimeout(socket, remoteJid, PREFIX);
        } catch (err) {
          await replyText(err.message);
        }
        return;
      }

      await replyText(RULES_TEXT(PREFIX));
      return;
    }

    const session = getSession(remoteJid);
    const round = session?.round;

    if (cmd === "aceito" || cmd === "recuso") {
      if (!round?.pendingMarriage) {
        await replyText("Não há nenhum pedido de casamento pendente agora.");
        return;
      }
      const res = answerMarriage(session, sender.jid, cmd === "aceito", PREFIX);
      if (res.ok) {
        bindInactivityWatch(socket, remoteJid);
      }
      await replyText(res.text, res.mentions || []);
      if (res.ok && res.startedNextRound) {
        armTimeout(socket, remoteJid, PREFIX);
      }
      return;
    }

    if (cmd === "vinganca" || cmd === "vingança") {
      if (!round?.pendingRevenge) {
        await replyText(`Não tem nenhuma morte aguardando *${PREFIX}vingança* agora.`);
        return;
      }
      const res = triggerRevenge(session, sender.jid, PREFIX);
      if (res.ok) {
        bindInactivityWatch(socket, remoteJid);
      }
      await replyText(res.text, res.mentions || []);
      if (res.ok && res.nextRound) {
        armTimeout(socket, remoteJid, PREFIX);
      }
      return;
    }

    const actionAliases = {
      casa: "casa",
      mora: "casa",
      namora: "casa",
      melhoramigo: "casa",
      beija: "beija",
      viaja: "beija",
      pega: "beija",
      crush: "beija",
      mata: "mata",
      bloqueia: "mata",
      ignora: "mata",
      inimigo: "mata",
    };

    const actionKey = actionAliases[cmd];
    if (actionKey) {
      if (!session || session.status !== "playing" || !round) {
        await replyText(`Nenhuma rodada ativa no momento. Use *${PREFIX}cbm abrir*!`);
        return;
      }

      if (cleanJid(sender.jid) !== round.decider.cleanId) {
        await replyText(
          `Calma aí, @${cleanJid(sender.jid)}! Agora é a vez de @${round.decider.cleanId} decidir.`,
          [sender.jid, round.decider.jid]
        );
        return;
      }

      if (round.pendingMarriage || round.pendingRevenge) {
        await replyText(
          `Aguarde a resposta de casamento (*${PREFIX}aceito*/*${PREFIX}recuso*) ou *${PREFIX}vingança* antes da próxima jogada!`
        );
        return;
      }

      const mentioned = getMentionedJid(webMessage);
      const target = resolveTarget(round, mentioned, args.join(" "));
      if (!target) {
        await replyText(
          `Escolha um dos alvos da rodada: @${round.targets[0].cleanId} ou @${round.targets[1].cleanId}.`,
          round.targets.map((t) => t.jid)
        );
        return;
      }

      clearTurnTimer(remoteJid);
      bindInactivityWatch(socket, remoteJid);
      const theme = getThemeForGroup(remoteJid);
      const { updates } = applyChoice(session, actionKey, target, true);
      const optKey =
        actionKey === "casa" ? "opt1" : actionKey === "beija" ? "opt2" : "opt3";

      const lines = [
        `✨ @${round.decider.cleanId} escolheu *${theme[optKey].emoji} ${theme[optKey].name}* em @${target.cleanId}!`,
        ...updates,
      ];

      const next = advanceTurnOrPrompt(
        session,
        lines,
        [round.decider.jid, target.jid],
        PREFIX,
        true
      );

      await replyText(next.text, next.mentions);
      if (next.startedNextRound) {
        armTimeout(socket, remoteJid, PREFIX);
      }
    }
  },
};
