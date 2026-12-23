/*
Menu de dono, altere a lista aqui
*/

import pkg from "../package.json" with { type: "json" };
import { getPrefix } from "./utils/database.js";
import { readMore } from "./utils/index.js";

export function menuMessage(groupJid) {
  const prefix = getPrefix(groupJid);

  return `╭═══─「 Menu de Dono 」─══╮
┃${readMore()}
┠ Prefixo: ${prefix}
┠ Versão: ${pkg.version}
┃
┠ *!info* para ajuda em comandos
┃
┗═════─「⚜️」─══════


╭══─「 Dono 」─══
┃
┠ ${prefix}rh-cmd
┠ ${prefix}get-group-id
┠ ${prefix}off
┠ ${prefix}on
┠ ${prefix}set-menu-gif
┠ ${prefix}set-menu-image
┠ ${prefix}set-prefix
┠ ${prefix}update
┠ ${prefix}planos
┠ ${prefix}adc
┃
┗════─「⚜️」─════`;
}
