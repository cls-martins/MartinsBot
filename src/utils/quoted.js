/*
Apaga a mensagem respondida, quando o comando foi usado marcando ela.
*/

export async function deleteQuotedMessage(socket, remoteJid, webMessage) {
  const contextInfo =
    webMessage?.message?.extendedTextMessage?.contextInfo;
  if (!contextInfo?.stanzaId || !contextInfo?.quotedMessage) return;
  await socket
    .sendMessage(remoteJid, {
      delete: {
        remoteJid,
        fromMe: false,
        id: contextInfo.stanzaId,
        participant: contextInfo.participant,
      },
    })
    .catch(() => {});
}
