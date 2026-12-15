/*
Denúncia de membro: qualquer pessoa pode denunciar outra marcando a
mensagem dela ou com @. Com 4 denúncias de pessoas diferentes, o
denunciado é banido do grupo. A mesma pessoa não denuncia duas vezes.
*/

import fs from "node:fs";
import path from "node:path";
import { BOT_LID, DATABASE_DIR, OWNER_LID, PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";

const FILE = path.join(DATABASE_DIR, "denuncias.json");
const LIMITE = 4;

function load() {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return {};
  }
}

function save(data) {
  fs.mkdirSync(DATABASE_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
}

const numero = (jid) => String(jid || "").replace(/[^0-9]/g, "");

export default {
  name: "denunciar",
  description: "Denuncia um membro; com 4 denúncias ele é banido.",
  commands: ["denunciar", "denuncia"],
  usage: `${PREFIX}denunciar @usuario ou responda a mensagem dele`,
  handle: async ({
    args,
    isReply,
    replyLid,
    remoteJid,
    userLid,
    socket,
    sendReply,
    sendSuccessReply,
  }) => {
    const mencao = args.find((a) => a.includes("@"));
    const alvo = isReply
      ? replyLid
      : mencao
        ? `${numero(mencao)}@lid`
        : null;

    if (!alvo) {
      throw new InvalidParameterError(
        "Marque a mensagem da pessoa ou mencione ela com @ para denunciar.",
      );
    }

    if (numero(alvo) === numero(userLid)) {
      throw new WarningError("Você não pode denunciar você mesmo.");
    }

    if (
      numero(alvo) === numero(OWNER_LID) ||
      numero(alvo) === numero(BOT_LID)
    ) {
      throw new WarningError("Essa pessoa não pode ser denunciada.");
    }

    const metadata = await socket.groupMetadata(remoteJid).catch(() => null);
    const participante = (metadata?.participants || []).find(
      (p) => numero(p.id) === numero(alvo) || numero(p.lid) === numero(alvo),
    );
    if (
      participante?.admin ||
      numero(metadata?.owner) === numero(alvo)
    ) {
      throw new WarningError(
        "Admin, dono do grupo e dono do bot não podem ser denunciados.",
      );
    }

    const data = load();
    data[remoteJid] = data[remoteJid] || {};
    const chave = numero(alvo);
    const denunciantes = data[remoteJid][chave] || [];

    if (denunciantes.some((d) => numero(d) === numero(userLid))) {
      throw new WarningError(
        `Você já denunciou essa pessoa. Denúncias até agora: ${denunciantes.length}/${LIMITE}.`,
      );
    }

    denunciantes.push(userLid);
    data[remoteJid][chave] = denunciantes;
    save(data);

    if (denunciantes.length >= LIMITE) {
      delete data[remoteJid][chave];
      save(data);
      await socket
        .groupParticipantsUpdate(remoteJid, [alvo], "remove")
        .catch(() => {});
      return await sendSuccessReply(
        `🚫 @${chave} juntou ${LIMITE} denúncias de membros diferentes e foi banido do grupo.`,
        [alvo],
      );
    }

    await sendReply(
      `Denúncia registrada contra @${chave}. Denúncias: ${denunciantes.length}/${LIMITE}. Com ${LIMITE} de pessoas diferentes, ele é banido.`,
      [alvo],
    );
  },
};
