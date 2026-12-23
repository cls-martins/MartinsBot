/*
Dono: liga/desliga o sistema de planos e lista os grupos
com o tempo de cada um. !planos on | off | lista
*/

import { PREFIX } from "../../config.js";
import {
  formatarData,
  listarTodosGrupos,
  planosAtivos,
  setPlanosAtivos,
} from "../../utils/planos.js";

export default {
  name: "planos",
  description: "Liga/desliga o sistema de planos e lista os grupos.",
  commands: ["planos", "sistema-planos"],
  usage: `${PREFIX}planos on | off | lista`,
  handle: async ({ fullArgs, socket, sendReply, sendSuccessReply }) => {
    const args = (fullArgs || "").trim().split(/\s+/).filter(Boolean);
    const opcao = args[0]?.toLowerCase();

    if (opcao === "on" || opcao === "off") {
      setPlanosAtivos(opcao === "on");
      return await sendSuccessReply(
        opcao === "on"
          ? "✅ Sistema de planos ativado."
          : "⏸️ Sistema de planos desativado. Nenhum grupo será avisado nem o bot sairá por tempo.",
      );
    }

    const grupos = await listarTodosGrupos(socket);
    if (!grupos.length) {
      return await sendReply("O bot não está em nenhum grupo.");
    }
    const linhas = grupos
      .map((g, i) => {
        const tempo = !g.registro
          ? "sem registro"
          : g.registro.vitalicio
            ? "vitalício"
            : `até ${formatarData(g.registro.expiraEm)}`;
        return `┠ ${i + 1}. ${g.nome} — ${tempo}${g.registro?.desconto ? " 🎁" : ""}`;
      })
      .join("\n");
    return await sendReply(
      `╭══─「 Grupos e planos 」─══\n┃\n┠ Sistema: ${planosAtivos() ? "ativado" : "desativado"}\n┃\n${linhas}\n┃\n┠ Pra dar tempo: ${PREFIX}adc 2 3 = 2 meses pro grupo 3 da lista.\n┠ ${PREFIX}adc v 3 = vitalício pro grupo 3.\n┠ ${PREFIX}planos on liga o sistema pago, ${PREFIX}planos off desliga.\n┗════─「⚜️」─════`,
    );
  },
};
