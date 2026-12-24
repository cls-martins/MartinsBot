/**
 * Evento chamado quando uma mensagem
 * é recebida no grupo do WhatsApp.
 *
 * Entrada/saída de participantes NÃO passa mais por aqui:
 * o zapo emite isso como um evento "group" próprio, tratado
 * diretamente em loader.js.
 *
 */
import { BOT_LID, DEVELOPER_MODE, OWNER_LID } from "../config.js";
import { badMacHandler } from "../utils/badMacHandler.js";
import {
  checkIfMemberIsMuted,
  incrementMutedMessageCount,
  unmuteMember,
} from "../utils/database.js";
import { dynamicCommand } from "../utils/dynamicCommand.js";
import { getInteractiveResponseId, isAtLeastMinutesInPast } from "../utils/index.js";
import { loadCommonFunctions } from "../utils/loadCommonFunctions.js";
import { errorLog, infoLog } from "../utils/logger.js";
import { recordMessageEnvelope } from "../utils/messageEnvelopeRegistry.js";
import { hasPaymentMessage } from "../utils/paymentMessage.js";
import { handleAfkReferences } from "./afkHandler.js";
import { customMiddleware } from "./customMiddleware.js";
import { messageHandler } from "./messageHandler.js";
import { handleAntiPhotoSpam } from "../utils/antiPhotoSpam.js";
import { DESCONTO_INDICACAO, NUMERO_DONO, PLANOS } from "../planos.js";
import {
  pessoaTemDesconto,
  planosAtivos,
  resgatarCodigoPessoa,
  grupoDoCodigo,
} from "../utils/planos.js";

// Quem clicou em "tenho código" na lista e está devendo o código.
// Quem pediu renovação e está escolhendo o plano pelo número.
const escolhendoPlano = new Map();
const aguardandoCodigo = new Map();
// Enquetes de plano no PV: id -> dados, pra travar no primeiro voto.
const enquetesPlano = new Map();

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


async function enviarBotoesPlanos(socket, remoteJid, grupo, cabecalho) {
  await socket.sendMessage(remoteJid, {
    replyButtons: {
      header: { title: "Planos do MartinsBot" },
      body: cabecalho,
      footer: "MartinsBot • Planos",
      buttons: [
        ...PLANOS.map((plano) => ({
          id: `!plano escolher ${plano.meses || "v"}|${grupo}`,
          text: plano.meses
            ? `${plano.meses} meses — R$ ${plano.preco},00`
            : `${plano.nome} — R$ ${plano.preco},00`,
        })),
        { id: `!plano tenho-codigo|${grupo}`, text: "🎁 Tenho código" },
      ],
    },
  });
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
    // PV do bot: só a recepção do plano. Quem chega com a mensagem
    // pronta do botão ou resgatando código é atendido; o resto
    // (prefixo, "bot", comandos) continua ignorado, sem bagunça.
    // Exceção: o dono, com !planos e !adc.
    if (!webMessage?.key?.remoteJid?.endsWith("@g.us")) {
      const remoteJid = webMessage?.key?.remoteJid || "";
      if (
        webMessage?.key?.fromMe ||
        !(remoteJid.endsWith("@s.whatsapp.net") || remoteJid.endsWith("@lid"))
      ) {
        return;
      }
      const msg = unwrapMessage(webMessage.message);
      if (msg?.pollUpdateMessage) {
        const chave = msg.pollUpdateMessage.pollCreationMessageKey;
        const enquete = chave?.id && enquetesPlano.get(chave.id);
        if (enquete) {
          try {
            const { decryptPollVote } = await import("baileys");
            let voto;
            for (const pollCreatorJid of [socket.user?.lid, socket.user?.id].filter(Boolean)) {
              for (const voterJid of [remoteJid, webMessage?.key?.remoteJidAlt].filter(Boolean)) {
                try {
                  voto = decryptPollVote(msg.pollUpdateMessage.vote, {
                    pollCreatorJid,
                    pollMsgId: chave.id,
                    pollEncKey: enquete.messageSecret,
                    voterJid,
                  });
                  break;
                } catch {}
              }
              if (voto) break;
            }
            const hash = voto?.selectedOptions?.[0];
            const indice = enquete.hashes.findIndex((h) =>
              Buffer.from(h).equals(Buffer.from(hash || [])),
            );
            if (indice >= 0) {
              enquetesPlano.delete(chave.id);
              // Trava a escolha: apaga a enquete da conversa.
              await socket
                .sendMessage(remoteJid, {
                  delete: { remoteJid, fromMe: true, id: chave.id },
                })
                .catch(() => {});
              const plano = PLANOS[indice];
              const rotulo = plano.meses ? `${plano.meses} meses` : plano.nome;
              const comDesconto = pessoaTemDesconto(remoteJid) && plano.meses !== 2;
              const preco = comDesconto
                ? plano.meses
                  ? DESCONTO_INDICACAO.preco
                  : DESCONTO_INDICACAO.vitalicio
                : plano.preco;
              await socket.sendMessage(remoteJid, {
                text: `✅ Plano de ${rotulo} escolhido pro grupo "${enquete.grupo}", por R$ ${preco},00${comDesconto ? " com desconto de indicação" : ""}.\n\n⏳ Aguarda um momento: a chave Pix será enviada em breve por aqui pra finalizar o pagamento.`,
              });
              await socket
                .sendMessage(`${NUMERO_DONO}@s.whatsapp.net`, {
                  text: `💳 Pedido de plano: ${rotulo} pro grupo "${enquete.grupo}". A pessoa está no PV do bot esperando a chave Pix.`,
                })
                .catch(() => {});
            }
          } catch (error) {
            errorLog(`Voto da enquete de plano falhou: ${error.message}`);
          }
        }
        return;
      }
      const texto = (
        getInteractiveResponseId(webMessage.message) ||
        msg?.conversation ||
        msg?.extendedTextMessage?.text ||
        ""
      ).trim();
      const remetente = remoteJid;

      if (
        remetente === OWNER_LID &&
        /^!(planos|adc)\b/i.test(texto)
      ) {
        const commonFunctions = loadCommonFunctions({ socket, webMessage });
        if (commonFunctions) {
          await dynamicCommand(commonFunctions, startProcess);
        }
        return;
      }

      if (!planosAtivos()) return;

      // A pessoa clicou em "tenho código": agora ela manda só o
      // código. O bot reconhece pelo formato (6 letras/números) e
      // confere se o código existe; texto qualquer não é código.
      if (/^!plano tenho-codigo\|/.test(texto)) {
        aguardandoCodigo.set(remetente, Date.now());
        await socket.sendMessage(remoteJid, {
          text: "🎁 Manda o código de indicação do grupo aqui, só o código, que eu confiro na hora.",
        });
        return;
      }
      const codigoSolto = texto.match(/^[A-Za-z0-9]{6}$/);
      if (codigoSolto) {
        const indicou = resgatarCodigoPessoa(remetente, texto);
        if (indicou) {
          aguardandoCodigo.delete(remetente);
          await socket.sendMessage(remoteJid, {
            text: `🎉 Código resgatado! Você ganhou desconto no MartinsBot: plano de ${DESCONTO_INDICACAO.meses} meses por R$ ${DESCONTO_INDICACAO.preco},00 ou vitalício por R$ ${DESCONTO_INDICACAO.vitalicio},00. O grupo "${indicou.nome}", que te indicou, ganhou o mesmo desconto.\n\nAgora escolhe o plano na lista acima pra finalizar.`,
          });
          return;
        }
        if (aguardandoCodigo.has(remetente)) {
          await socket.sendMessage(remoteJid, {
            text: "❌ Esse código não existe. Confere as letras e manda de novo, só o código.",
          });
          return;
        }
        return;
      }

      // Mensagem encaminhada: "codigo: XXXXXX". O bot separa o
      // código do resto, ativa o desconto e continua a venda.
      const codigoEncaminhado = texto.match(/^codigo:\s*([A-Za-z0-9]{6})$/i);
      if (codigoEncaminhado) {
        const indicou = resgatarCodigoPessoa(remetente, codigoEncaminhado[1]);
        if (!indicou) {
          await socket.sendMessage(remoteJid, {
            text: "❌ Esse código não existe. Confere as letras e manda de novo no formato:\n`codigo: XXXXXX`",
          });
          return;
        }
        const commonFunctions = loadCommonFunctions({ socket, webMessage });
        await commonFunctions.sendList({
          text: `🎉 Código ativado! Você ganhou desconto no MartinsBot, e o grupo "${indicou.nome}", que te indicou, ganhou o mesmo desconto.\n\nEscolhe o plano na lista abaixo pra finalizar:\n\n🎁 Com teu desconto: ${DESCONTO_INDICACAO.meses} meses por R$ ${DESCONTO_INDICACAO.preco},00 ou vitalício por R$ ${DESCONTO_INDICACAO.vitalicio},00.`,
          title: "Planos do MartinsBot",
          footer: "MartinsBot • Planos",
          buttonText: "Escolher plano",
          sections: [
            {
              title: "Planos",
              rows: PLANOS.map((plano) => ({
                title: plano.meses
                  ? `${plano.meses} meses — R$ ${plano.preco},00`
                  : `${plano.nome} — R$ ${plano.preco},00`,
                description: plano.meses
                  ? `O bot fica ${plano.meses} meses no grupo`
                  : "O bot fica pra sempre no grupo",
                rowId: `!plano escolher ${plano.meses || "v"}|novo grupo`,
              })),
            },
          ],
          viewOnce: true,
        });
        return;
      }

      const resgate = texto.match(/^!plano\s+codigo\s+(\S+)$/i);
      if (resgate) {
        const indicou = resgatarCodigoPessoa(remetente, resgate[1]);
        await socket.sendMessage(remoteJid, {
          text: indicou
            ? `🎉 Código resgatado! Você ganhou desconto no MartinsBot: plano de ${DESCONTO_INDICACAO.meses} meses por R$ ${DESCONTO_INDICACAO.preco},00 ou vitalício por R$ ${DESCONTO_INDICACAO.vitalicio},00, no grupo que você adicionar o bot. O grupo "${indicou.nome}", que te indicou, ganhou o mesmo desconto.`
            : "❌ Código inválido. Confira e tente de novo.",
        });
        return;
      }

      if (/^!plano$/i.test(texto)) {
        await socket.sendMessage(remoteJid, {
          text: "Pra resgatar um código de indicação, mande aqui no PV:\n`!plano codigo XXXXXX`\n\nPra ver o plano de um grupo, use !plano dentro dele.",
        });
        return;
      }

      const tenhoCodigo = texto.match(/^!plano tenho-codigo\|(.+)$/i);
      if (tenhoCodigo) {
        aguardandoCodigo.set(remetente, tenhoCodigo[1]);
        await socket.sendMessage(remoteJid, {
          text: "🎁 Manda teu código de indicação aqui, só o código mesmo, que eu ativo o desconto e te mostro os planos de novo.",
        });
        return;
      }

      if (aguardandoCodigo.has(remetente)) {
        const codigoSolto = texto.trim().replace(/^codigo:\s*/i, "");
        if (/^[A-Za-z0-9]{6}$/.test(codigoSolto)) {
          const grupoCodigo = aguardandoCodigo.get(remetente);
          aguardandoCodigo.delete(remetente);
          const donoCodigo = grupoDoCodigo(codigoSolto);
          if (
            donoCodigo &&
            donoCodigo.nome.trim().toLowerCase() ===
              grupoCodigo.trim().toLowerCase()
          ) {
            await socket.sendMessage(remoteJid, {
              text: "🚫 Esse é o código do próprio grupo. Ele serve pra indicar outro grupo, não pra renovar o mesmo com desconto.",
            });
            return;
          }
          const indicou = resgatarCodigoPessoa(remetente, codigoSolto);
          if (!indicou) {
            await socket.sendMessage(remoteJid, {
              text: "❌ Esse código não existe. Confere as letras e manda de novo, ou toca em \"Tenho código\" pra tentar outra vez.",
            });
            return;
          }
          await enviarBotoesPlanos(
            socket,
            remoteJid,
            grupoCodigo,
            `🎉 Código ativado! O desconto vale só pros planos de R$ 10,00 e R$ 20,00: ${DESCONTO_INDICACAO.meses} meses sai por R$ ${DESCONTO_INDICACAO.preco},00 e o vitalício por R$ ${DESCONTO_INDICACAO.vitalicio},00. No plano de 2 meses não tem desconto. O grupo "${indicou.nome}", que te indicou, ganhou o mesmo desconto.\n\nAgora escolhe o plano:`,
          );
          return;
        }
      }

      let escolha = texto.match(/^!plano escolher (2|5|v)\|(.+)$/i);
      if (!escolha && /^[123]$/.test(texto) && escolhendoPlano.has(remetente)) {
        const grupoEscolha = escolhendoPlano.get(remetente);
        escolhendoPlano.delete(remetente);
        escolha = [texto, ["2", "5", "v"][Number(texto) - 1], grupoEscolha];
      }
      if (escolha) {
        const rotulo =
          escolha[1].toLowerCase() === "v"
            ? "vitalício"
            : `${escolha[1]} meses`;
        const comDesconto =
          pessoaTemDesconto(remetente) && escolha[1] !== "2";
        const preco = comDesconto
          ? escolha[1].toLowerCase() === "v"
            ? DESCONTO_INDICACAO.vitalicio
            : DESCONTO_INDICACAO.preco
          : PLANOS.find(
              (p) => String(p.meses || "v") === escolha[1].toLowerCase(),
            )?.preco;
        await socket.sendMessage(remoteJid, {
          text: `✅ Plano de ${rotulo} escolhido pro grupo "${escolha[2]}"${preco ? `, por R$ ${preco},00${comDesconto ? " com desconto de indicação" : ""}` : ""}.\n\n⏳ Aguarda um momento: a chave Pix será enviada em breve por aqui pra finalizar o pagamento.`,
        });
        await socket
          .sendMessage(`${NUMERO_DONO}@s.whatsapp.net`, {
            text: `💳 Pedido de plano: ${rotulo} pro grupo "${escolha[2]}". A pessoa está no PV do bot esperando a chave Pix.`,
          })
          .catch(() => {});
        return;
      }

      const pedido = texto.match(
        /^Quero renovar o plano do MartinsBot do grupo "(.+)"\.?$/i,
      );
      if (pedido) {
        escolhendoPlano.set(remetente, pedido[1]);
        try {
          await enviarBotoesPlanos(
            socket,
            remoteJid,
            pedido[1],
            `⚜️ Olá! Recebi teu pedido de renovação do grupo "${pedido[1]}".\n\nEscolhe o plano nos botões abaixo. Tem código de indicação? Toca em "Tenho código" antes de escolher.`,
          );
        } catch (error) {
          errorLog(`Botões no PV falharam: ${error.message}`);
        }
        return;
      }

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
