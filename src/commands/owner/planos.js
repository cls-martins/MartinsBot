/*
Dono: liga/desliga o sistema de planos e lista os grupos
com o tempo de cada um. !planos on | off | lista
*/

import { PREFIX } from "../../config.js";
import {
  formatarData,
  listarGruposPlano,
  planosAtivos,
  setPlanosAtivos,
} from "../../utils/planos.js";

export default {
  name: "planos",
  description: "Liga/desliga o sistema de planos e lista os grupos.",
  commands: ["planos", "sistema-planos"],
  usage: `${PREFIX}planos on | off | lista`,
  handle: async ({ args, sendReply, sendSuccessReply }) => {
    const opcao = args[0]?.toLowerCase();

    if (opcao === "on" || opcao === "off") {
      setPlanosAtivos(opcao === "on");
      return await sendSuccessReply(
        opcao === "on"
          ? "✅ Sistema de planos ativado."
          : "⏸️ Sistema de planos desativado. Nenhum grupo será avisado nem o bot sairá por tempo.",
      );
    }

    const grupos = listarGruposPlano();
    if (!grupos.length) {
      return await sendReply("Nenhum grupo registrado ainda.");
    }
    const linhas = grupos
      .map(
        (g, i) =>
          `┠ ${i + 1}. ${g.nome} — ${g.vitalicio ? "vitalício" : `até ${formatarData(g.expiraEm)}`}${g.desconto ? " 🎁" : ""}`,
      )
      .join("\n");
    return await sendReply(
      `╭══─「 Grupos e planos 」─══\n┃\n┠ Sistema: ${planosAtivos() ? "ativado" : "desativado"}\n┃\n${linhas}\n┃\n┠ Pra dar tempo a um grupo, use ${PREFIX}adc dentro dele.\n┗════─「⚜️」─════`,
    );
  },
};
