/*
Dono: adiciona tempo de plano ao grupo atual.
!adc 2 (2 meses), !adc 5, !adc v (vitalício).
Qualquer número vale como meses.
*/

import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import {
  adicionarTempo,
  formatarData,
  listarTodosGrupos,
} from "../../utils/planos.js";

export default {
  name: "adc",
  description: "Adiciona tempo de plano ao grupo.",
  commands: ["adc", "adicionar-tempo"],
  usage: `${PREFIX}adc 2 | 5 | v`,
  handle: async ({ fullArgs, remoteJid, socket, sendSuccessReply }) => {
    const args = (fullArgs || "").trim().split(/\s+/).filter(Boolean);
    const valor = args[0]?.toLowerCase();
    const meses =
      valor === "v" || valor === "vitalicio" ? null : Number.parseInt(valor, 10);
    if (meses !== null && (!Number.isFinite(meses) || meses <= 0)) {
      throw new InvalidParameterError(
        `Use ${PREFIX}adc 2, ${PREFIX}adc 5 ou ${PREFIX}adc v (vitalício). Fora do grupo, acrescente o número da lista: ${PREFIX}adc 2 3.`,
      );
    }

    // Dentro do grupo vale pro grupo atual. Fora dele, o segundo
    // número é a posição do grupo na lista do !planos lista.
    let alvoJid = remoteJid;
    let alvoNome = null;
    if (!remoteJid.endsWith("@g.us") || args[1]) {
      const posicao = Number.parseInt(args[1], 10);
      const grupos = await listarTodosGrupos(socket);
      const escolhido = grupos[posicao - 1];
      if (!escolhido) {
        throw new InvalidParameterError(
          `Grupo ${args[1] || "?"} não está na lista. Veja com ${PREFIX}planos lista.`,
        );
      }
      alvoJid = escolhido.jid;
      alvoNome = escolhido.nome;
    }

    const nome =
      alvoNome ||
      (await socket
        .groupMetadata(alvoJid)
        .then((m) => m.subject)
        .catch(() => null));
    const grupo = adicionarTempo(alvoJid, meses, nome);
    return await sendSuccessReply(
      grupo.vitalicio
        ? `♾️ Plano vitalício ativado para "${grupo.nome}".`
        : `✅ Tempo adicionado! "${grupo.nome}" fica com o bot até ${formatarData(grupo.expiraEm)}.`,
    );
  },
};
