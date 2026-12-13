import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import {
  CHAT_THEMES,
  resolveChatTheme,
  setGroupChatTheme,
} from "../../services/chat-theme.js";
import { downloadAIImageData } from "../../utils/aiImage.js";

const THEME_LIST = CHAT_THEMES.map((theme) => `┠ ${theme}`).join("\n");

export default {
  name: "tema",
  description:
    "Muda o tema do chat do grupo, com imagem de fundo opcional.",
  commands: ["tema", "temachat", "chattheme", "tema-fundo", "temafundo"],
  usage: `${PREFIX}tema Royal-Blue, ou ${PREFIX}tema-fundo / ${PREFIX}tema fundo respondendo uma foto ou na legenda dela

Temas: ${CHAT_THEMES.join(", ")}.
Quase todos também têm a versão @Tonal (ex.: Pink@Tonal).`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    fullArgs,
    isGroup,
    isImage,
    webMessage,
    socket,
    remoteJid,
    downloadImage,
    sendWaitReact,
    sendSuccessReply,
    sendReply,
    fullMessage,
  }) => {
    if (!isGroup) {
      throw new WarningError("Esse comando só pode ser usado em grupos.");
    }

    // !tema fundo / !tema-fundo respondendo ou na legenda da foto:
    // só a imagem de fundo, sem trocar o tema.
    const input = fullArgs.trim().replace(/^fundo\b/i, "").trim();

    if (!input && !isImage) {
      const invoked = (fullMessage || "").trim().toLowerCase();
      if (/tema-?fundo/.test(invoked)) {
        return await sendReply(
          `Responda uma foto com ${PREFIX}tema-fundo ou envie a foto com a legenda ${PREFIX}tema-fundo para aplicar como fundo do grupo.`,
        );
      }
      return await sendReply(
        `╭══─「 Temas 」─══\n┃\n${THEME_LIST}\n┃\n┠ ${PREFIX}tema <nome> para aplicar\n┠ Quase todos também têm a versão @Tonal (ex.: Pink@Tonal)\n┃\n┠ ${PREFIX}tema-fundo respondendo uma foto\n┠ aplica a foto como fundo do grupo\n┃\n┗═════─「⚜️」─═════`,
      );
    }

    const theme = input ? resolveChatTheme(input) : null;

    if (input && !theme) {
      throw new InvalidParameterError(
        `Tema "${input}" não encontrado.\n\n*Temas*\n${THEME_LIST}\n\nQuase todos também têm a versão @Tonal (ex.: Pink@Tonal).`,
      );
    }

    await sendWaitReact();

    const image = isImage
      ? await downloadAIImageData({ downloadImage, webMessage })
      : null;

    await setGroupChatTheme({
      socket,
      groupJid: remoteJid,
      theme,
      imageBuffer: image?.buffer ?? null,
    });

    await sendSuccessReply(
      image
        ? theme
          ? `Tema ${theme} com imagem de fundo aplicado.`
          : "Imagem de fundo aplicada."
        : `Tema ${theme} aplicado.`,
    );
  },
};
