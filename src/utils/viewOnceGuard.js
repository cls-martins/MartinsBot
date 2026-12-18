/*
Proteção da visualização única nos comandos de figurinha: só quem
enviou a foto/vídeo de visualização única pode transformar ela em
figurinha. Outra pessoa respondendo a visu dos outros é recusada.
*/

import { getViewOnceMessageKey, unwrapMessageContent } from "./viewOnceCache.js";

const numero = (jid) => String(jid || "").replace(/[^0-9]/g, "");

/**
 * Se a mensagem respondida é visualização única, devolve quem enviou.
 * Se não é, devolve null.
 */
export function donoDaVisuRespondida(webMessage) {
  const conteudo = unwrapMessageContent(webMessage?.message).message;
  const contextInfo = conteudo?.extendedTextMessage?.contextInfo;
  if (!contextInfo?.stanzaId || !contextInfo?.quotedMessage) return null;

  const citada = unwrapMessageContent(contextInfo.quotedMessage);
  const midia =
    citada.message?.imageMessage ||
    citada.message?.videoMessage ||
    citada.message?.audioMessage;

  const chaveCache = ["imageMessage", "videoMessage", "audioMessage"]
    .map((type) =>
      getViewOnceMessageKey({
        chatJid: webMessage?.key?.remoteJid,
        id: contextInfo.stanzaId,
        type,
      }),
    )
    .find(Boolean);

  const ehVisu = citada.viewOnce || midia?.viewOnce || Boolean(chaveCache);
  if (!ehVisu) return null;

  return contextInfo.participant || chaveCache?.participant || "";
}

/** True quando pode usar: não é visu, ou quem chamou é quem enviou. */
export function podeUsarVisu(webMessage, userLid) {
  const dono = donoDaVisuRespondida(webMessage);
  if (dono === null) return true;
  if (!dono) return false;
  const quemChamou =
    userLid || webMessage?.key?.participant || webMessage?.key?.remoteJid;
  return numero(dono) === numero(quemChamou);
}
