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
  handle: async ({ sendButtons, sendReact }) => {
    await sendReact("🎮");

    await delay(1000);

    await sendButtons({
      text: "🧪 *Tubes*\n\nOrganize as cores nos tubos! Toque em *Jogar no WhatsApp* para abrir o jogo.",
      footer: "MartinsBot • Games",
      interactiveButtons: [
        {
          // open_webview abre dentro do WhatsApp; sozinho o WhatsApp
          // descarta a mensagem, por isso vai junto o quick_reply do tubo.
          name: "open_webview",
          buttonParamsJson: {
            title: "Jogar no WhatsApp",
            link: { in_app_webview: true, url: SITE_URL },
          },
        },
        {
          name: "quick_reply",
          buttonParamsJson: { display_text: "🧪", id: "tubes-tubo" },
        },
      ],
      viewOnce: true,
    });
  },
};
