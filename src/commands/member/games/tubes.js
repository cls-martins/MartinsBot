import { delay } from "baileys";
import { PREFIX } from "../../../config.js";

const SITE_URL = "https://games.devgui.dev/tubes";

export default {
  name: "tubes",
  description: "Abre o jogo Tubes na Web View do WhatsApp.",
  commands: ["tubes"],
  usage: `${PREFIX}tubes`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendButtons, sendReact, sendReply, fullArgs }) => {
    if (fullArgs?.trim() === "clique") {
      return await sendReply(
        "🧪 Esse botão é só enfeite. Clica no botão de baixo, *Jogar no WhatsApp*, pra abrir o jogo.",
      );
    }
    await sendReact("🎮");

    await delay(1000);

    await sendButtons({
      text: "🧪 *Tubes*\n\nOrganize as cores nos tubos! Toque em *Jogar no WhatsApp* para abrir o jogo.",
      footer: "MartinsBot • Games",
      interactiveButtons: [
        {
          name: "quick_reply",
          buttonParamsJson: {
            display_text: "🧪",
            id: `${PREFIX}tubes clique`,
          },
        },
        {
          name: "open_webview",
          buttonParamsJson: {
            title: "Jogar no WhatsApp",
            link: {
              url: SITE_URL,
              in_app_webview: true,
              full_screen: true,
            },
          },
        },
      ],
      viewOnce: true,
    });
  },
};
