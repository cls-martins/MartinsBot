/*
Lista os comandos ocultos, que existem mas não aparecem em nenhum menu.
Apenas dono.
*/

import { PREFIX } from "../../config.js";

const OCULTOS = [
  ["add-auto-responder", "Adiciona um termo no auto-responder"],
  ["auto-responder", "Liga/desliga o auto-responder no grupo"],
  ["auto-sticker", "Liga/desliga a auto-figurinha no grupo"],
  ["block-cmd", "Bloqueia ou desbloqueia um comando no grupo"],
  ["cadastrar-gemidao", "Cadastra o áudio da figurinha respondida como gemidão"],
  ["delete-auto-responder", "Remove um termo do auto-responder pelo ID"],
  ["list-auto-responder", "Lista os termos do auto-responder"],
  ["meu-lid", "Retorna o LID da pessoa"],
];

export default {
  name: "rh-cmd",
  description: "Lista os comandos ocultos de todos os menus (apenas dono).",
  commands: ["rh-cmd", "rh-cmds"],
  usage: `${PREFIX}rh-cmd`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendSuccessReact }) => {
    const lista = OCULTOS.map(
      ([nome, descricao]) => `┠ ${PREFIX}${nome}\n┠ ${descricao}`,
    ).join("\n┃\n");

    await sendReply(
      `╭══─「 Comandos Ocultos 」─══\n┃\n${lista}\n┃\n┗════─「⚜️」─════`,
    );
    await sendSuccessReact();
  },
};
