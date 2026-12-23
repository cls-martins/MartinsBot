/*
Dono: adiciona tempo de plano ao grupo atual.
!adc 2 (2 meses), !adc 5, !adc v (vitalício).
Qualquer número vale como meses.
*/

import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { adicionarTempo, formatarData } from "../../utils/planos.js";

export default {
  name: "adc",
  description: "Adiciona tempo de plano ao grupo.",
  commands: ["adc", "adicionar-tempo"],
  usage: `${PREFIX}adc 2 | 5 | v`,
  handle: async ({ args, remoteJid, socket, sendSuccessReply }) => {
    if (!remoteJid.endsWith("@g.us")) {
      throw new InvalidParameterError("Use esse comando dentro do grupo.");
    }
    const valor = args[0]?.toLowerCase();
    const meses =
      valor === "v" || valor === "vitalicio" ? null : Number.parseInt(valor, 10);
    if (meses !== null && (!Number.isFinite(meses) || meses <= 0)) {
      throw new InvalidParameterError(
        `Use ${PREFIX}adc 2, ${PREFIX}adc 5 ou ${PREFIX}adc v (vitalício).`,
      );
    }
    const nome = await socket
      .groupMetadata(remoteJid)
      .then((m) => m.subject)
      .catch(() => null);
    const grupo = adicionarTempo(remoteJid, meses, nome);
    return await sendSuccessReply(
      grupo.vitalicio
        ? `♾️ Plano vitalício ativado para "${grupo.nome}".`
        : `✅ Tempo adicionado! "${grupo.nome}" fica com o bot até ${formatarData(grupo.expiraEm)}.`,
    );
  },
};
