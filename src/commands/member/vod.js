/*
Comando para jogar Verdade ou Desafio multiplayer (!vod) com sala de inscrição (apenas quem entrar participa),
sistema de Prendas/Castigos leves para quem não cumprir, ranking e encerramento automático após 5 min sem resposta.
- o comando !vod abrir abre a sala e permite que outros entrem com !vod entrar
- o comando !vod iniciar sorteia quem pergunta e quem responde, e inicia a rodada
- o jogador sorteado escolhe entre !verdade ou !desafio
- após cumprir, o jogador confirma com !cumpri ou, se não cumprir, marca com !arreguei e recebe uma prenda/castigo leve
- após pagar a prenda/castigo, o jogador confirma com !prenda
As partidas são encerradas automaticamente após 5 minutos sem resposta, ou podem ser encerradas manualmente com !vod encerrar.
*/

import { PREFIX } from "../../config.js";
import {
  chooseTruthOrDare,
  cleanJid,
  completeChallenge,
  confirmPenaltyPaid,
  cycleModeForGroup,
  endGame,
  failChallengeAndAssignPenalty,
  formatTurnPrompt,
  getRankingText,
  getSession,
  joinLobby,
  leaveLobby,
  MIN_PLAYERS,
  openLobby,
  resetInactivityTimer,
  startNextRound,
} from "../../services/vodGame.js";

const READ_MORE = "\u200B".repeat(4001);

const RULES_TEXT = (prefix) =>
  `🍾🔥 *VERDADE OU DESAFIO (MULTIPLAYER)*\n${READ_MORE}\n` +
  `Como jogar (mínimo ${MIN_PLAYERS} pessoas, só joga quem entrar):\n` +
  `• *${prefix}vod abrir* — abre a sala no grupo.\n` +
  `• *${prefix}vod entrar* — entra na partida.\n` +
  `• *${prefix}vod sair* — sai da roda.\n` +
  `• *${prefix}vod iniciar* — sorteia quem pergunta e quem responde.\n` +
  `• *${prefix}vod modo* — troca o estilo (Clássico / Zoeira / Livre).\n` +
  `• *${prefix}vod rank* — mostra o ranking de quem mais cumpriu e quem mais arregou.\n` +
  `• *${prefix}vod encerrar* — encerra a partida (também encerra sozinho após 5 min sem resposta).\n\n` +
  `Na hora da rodada:\n` +
  `• *${prefix}verdade* ou *${prefix}desafio* — escolhe o que vai encarar.\n` +
  `• *${prefix}cumpri* — confirma que cumpriu.\n` +
  `• *${prefix}arreguei* — se não cumprir, ganha uma *Prenda / Castigo leve* (imitação, voz engraçada, trocar foto de perfil por um tempo combinado, etc.)!\n` +
  `• *${prefix}prenda* — confirma que pagou o castigo e passa a vez.`;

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
      text: "⌛ *Partida de Verdade ou Desafio encerrada por 5 minutos de inatividade!*",
    });
  });
}

export default {
  name: "vod",
  description:"Jogo multiplayer Verdade ou Desafio com sala de inscrição, prendas/castigos leves e ranking.",
  commands: ["vod", "verdade", "desafio", "cumpri", "arreguei", "nao", "não", "prenda", "castigo"],
  usage: `${PREFIX}vod abrir`,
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

    if (cmd === "vod") {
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
          await replyText("Não tem nenhuma partida de Verdade ou Desafio rolando agora.");
          return;
        }
        endGame(remoteJid);
        await replyText("🛑 *Partida de Verdade ou Desafio encerrada!*");
        return;
      }

      if (sub === "modo" || sub === "tema") {
        const modeName = args.slice(1).join(" ");
        const nextMode = cycleModeForGroup(remoteJid, modeName);
        await replyText(`🎲 *MODO ALTERADO!*\nAgora estamos jogando: *${nextMode.label}*`);
        return;
      }

      if (sub === "rank" || sub === "ranking") {
        const rank = getRankingText(remoteJid, PREFIX);
        await replyText(rank.text, rank.mentions);
        return;
      }

      if (sub === "iniciar" || sub === "start" || sub === "comecar" || sub === "começar") {
        const session = getSession(remoteJid);
        if (!session) {
          const res = openLobby(remoteJid, sender, PREFIX);
          bindInactivityWatch(socket, remoteJid);
          await replyText(
            `Nenhuma sala estava aberta, então abri uma agora! Chame mais gente com *${PREFIX}vod entrar* e depois mande *${PREFIX}vod iniciar*.\n\n` +
              res.text,
            res.mentions
          );
          return;
        }

        try {
          const round = startNextRound(remoteJid, PREFIX);
          bindInactivityWatch(socket, remoteJid);
          const prompt = formatTurnPrompt(round, PREFIX);
          await replyText(prompt.text, prompt.mentions);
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

    if (cmd === "verdade" || cmd === "desafio") {
      if (!session || session.status !== "playing" || !round) {
        await replyText(`Nenhuma rodada ativa no momento. Use *${PREFIX}vod abrir*!`);
        return;
      }

      if (cleanJid(sender.jid) !== round.target.cleanId) {
        await replyText(
          `Calma aí, @${cleanJid(sender.jid)}! Agora é a vez de @${round.target.cleanId} escolher entre *${PREFIX}verdade* ou *${PREFIX}desafio*.`,
          [sender.jid, round.target.jid]
        );
        return;
      }

      if (round.stage !== "choose") {
        await replyText(
          round.stage === "penalty"
            ? `Você já arregou e está devendo uma prenda! Mande *${PREFIX}prenda* quando pagar.`
            : `Você já escolheu *${round.choice}*! Use *${PREFIX}cumpri* ou *${PREFIX}arreguei*.`
        );
        return;
      }

      bindInactivityWatch(socket, remoteJid);
      const out = chooseTruthOrDare(session, cmd, PREFIX);
      await replyText(out.text, out.mentions);
      return;
    }

    if (cmd === "cumpri") {
      if (!session || session.status !== "playing" || !round) {
        await replyText(`Nenhuma rodada ativa no momento. Use *${PREFIX}vod abrir*!`);
        return;
      }

      if (round.stage !== "execute") {
        await replyText(
          round.stage === "choose"
            ? `Primeiro @${round.target.cleanId} precisa escolher *${PREFIX}verdade* ou *${PREFIX}desafio*!`
            : `Agora tem uma prenda pendente! Use *${PREFIX}prenda* quando cumprir o castigo.`,
          [round.target.jid]
        );
        return;
      }

      const actorClean = cleanJid(sender.jid);
      if (actorClean !== round.target.cleanId && actorClean !== round.asker.cleanId) {
        await replyText(
          `Apenas @${round.target.cleanId} (ou @${round.asker.cleanId} confirmando) pode marcar como cumprido!`,
          [round.target.jid, round.asker.jid]
        );
        return;
      }

      bindInactivityWatch(socket, remoteJid);
      const out = completeChallenge(session, PREFIX);
      await replyText(out.text, out.mentions);
      return;
    }

    if (cmd === "arreguei" || cmd === "nao" || cmd === "não") {
      if (!session || session.status !== "playing" || !round) {
        await replyText(`Nenhuma rodada ativa no momento. Use *${PREFIX}vod abrir*!`);
        return;
      }

      if (round.stage !== "execute") {
        await replyText(
          round.stage === "choose"
            ? `Primeiro @${round.target.cleanId} precisa escolher *${PREFIX}verdade* ou *${PREFIX}desafio*!`
            : `Você já está com uma prenda ativa! Cumpra e mande *${PREFIX}prenda*.`,
          [round.target.jid]
        );
        return;
      }

      const actorClean = cleanJid(sender.jid);
      if (actorClean !== round.target.cleanId && actorClean !== round.asker.cleanId) {
        await replyText(
          `Apenas @${round.target.cleanId} (ou @${round.asker.cleanId}) pode marcar que arregou!`,
          [round.target.jid, round.asker.jid]
        );
        return;
      }

      bindInactivityWatch(socket, remoteJid);
      const out = failChallengeAndAssignPenalty(session, PREFIX);
      await replyText(out.text, out.mentions);
      return;
    }

    if (cmd === "prenda" || cmd === "castigo") {
      if (!session || session.status !== "playing" || !round || round.stage !== "penalty") {
        await replyText("Não tem nenhuma prenda pendente para confirmar agora.");
        return;
      }

      const actorClean = cleanJid(sender.jid);
      if (actorClean !== round.target.cleanId && actorClean !== round.asker.cleanId) {
        await replyText(
          `Apenas @${round.target.cleanId} ou @${round.asker.cleanId} pode confirmar que a prenda foi paga!`,
          [round.target.jid, round.asker.jid]
        );
        return;
      }

      bindInactivityWatch(socket, remoteJid);
      const out = confirmPenaltyPaid(session, PREFIX);
      await replyText(out.text, out.mentions);
    }
  },
};
