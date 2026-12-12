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
          // cta_url sozinho envia; open_webview sozinho o WhatsApp
          // descarta (só enviava junto com o botão quick_reply do tubo).
          name: "cta_url",
          buttonParamsJson: {
            display_text: "Jogar no WhatsApp",
            url: SITE_URL,
            merchant_url: SITE_URL,
          },
        },
      ],
      viewOnce: true,
    });
  },
};
