/**
- Evento chamado quando um usuário
- entra ou sai de um grupo de WhatsApp.
 *
 */
import { getExitMessage, getWelcomeMessage } from "../messages.js";
import {
  isActiveExitGroup,
  isActiveGroup,
  isActiveWelcomeGroup,
} from "../utils/database.js";
import { extractUserLid, onlyNumbers } from "../utils/index.js";
import { errorLog } from "../utils/logger.js";
import { isBlacklisted } from "../utils/blacklist.js";

export async function onGroupParticipantsUpdate({
  data,
  remoteJid,
  socket,
  action,
}) {
  try {
    if (!remoteJid.endsWith("@g.us")) return;
    if (!isActiveGroup(remoteJid)) return;

    const userLid = extractUserLid(data);

    if (action === "add" && isBlacklisted(remoteJid, userLid)) {
      await socket
        .groupParticipantsUpdate(remoteJid, [userLid], "remove")
        .catch(() => {});
      return;
    }

    let message;
    if (isActiveWelcomeGroup(remoteJid) && action === "add") {
      message = await getWelcomeMessage(socket, userLid, remoteJid);
    } else if (isActiveExitGroup(remoteJid) && action === "remove") {
      message = await getExitMessage(socket, userLid, remoteJid);
    } else return;

    const { image, caption } = message;
    const mentions = caption.includes("@member") ? [userLid] : [];
    const text = caption.replaceAll("@member", `@${onlyNumbers(userLid)}`);
    if (image) await socket.sendMessage(remoteJid, { image, caption: text, mentions });
    else await socket.sendMessage(remoteJid, { text, mentions });
  } catch (error) {
    errorLog(`Erro em onGroupParticipantsUpdate: ${error.message}`);
    errorLog(JSON.stringify(error, null, 2));
  }
}
