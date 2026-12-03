/**
- Utilize este arquivo para definir as mensagens de boas-vindas e despedidas do grupo.
- As mensagens podem conter a menção ao membro que entrou ou saiu do grupo.
- Você pode personalizar as mensagens conforme necessário.
 *
- Para colocar a menção ao membro, use "@member" na mensagem.
 *
 */
import path from "path";
import fs from "fs";
import { getGroupCaption } from "./utils/groupMessages.js";

const DEFAULT_USER_IMAGE = path.resolve("assets", "images", "default-user.png");

export async function getProfilePicture(socket, jid) {
  try {
    if (jid) {
      const cleanJid = jid.includes(":")
        ? `${jid.split(":")[0]}@${jid.split("@")[1]}`
        : jid;
      const profilePicUrl = await socket.profilePictureUrl(cleanJid, "image");
      if (profilePicUrl) return { url: profilePicUrl };
    }
  } catch (error) {
    // Usuário sem foto ou foto privada; segue para a imagem padrão
  }
  if (fs.existsSync(DEFAULT_USER_IMAGE)) return fs.readFileSync(DEFAULT_USER_IMAGE);
  return null;
}

export async function getWelcomeMessage(socket, memberJid, groupJid) {
  const image = await getProfilePicture(socket, memberJid);
  const caption = getGroupCaption(groupJid, "welcome");
  return { image, caption };
}

export async function getExitMessage(socket, memberJid, groupJid) {
  const image = await getProfilePicture(socket, memberJid);
  const caption = getGroupCaption(groupJid, "exit");
  return { image, caption };
}

// Mantidos por compatibilidade
export const welcomeMessage =
  "Seja bem vindo ao nosso grupo, @member! Acesse os comandos do bot em\n\n`!menu`";
export const exitMessage =
  "Poxa, @member saiu do grupo... Sentiremos sua falta!";

export function clearChat() {
  return `🗑️${"\n".repeat(1891)}🗑️`;
}
