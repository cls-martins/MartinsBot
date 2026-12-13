/*
Menu de brincadeiras aqui. Altere a lista aqui
*/

import pkg from "../package.json" with { type: "json" };
import { BOT_NAME } from "./config.js";
import { getPrefix } from "./utils/database.js";
import { readMore } from "./utils/index.js";

export function menuMessage(groupJid) {
  const date = new Date();

  const prefix = getPrefix(groupJid);

  return `╭─═─「 Menu de Brincadeiras 」─═╮
┃${readMore()}
┠ Prefixo: ${prefix}
┠ Versão: ${pkg.version}
┃
┠ *!info* para ajuda em comandos
┃
┗═════─「⚜️」─══════


╭══─「 Brincadeiras 」─══
┃
┠ ${prefix}perfil
┠ ${prefix}ship
┠ ${prefix}casar
┠ ${prefix}casais
┠ ${prefix}não-casar
┠ ${prefix}divorciar
┠ ${prefix}trisal
┠ ${prefix}fofoca
┠ ${prefix}ranking
┠ ${prefix}fakechat
┠ ${prefix}forca
┃
┗═══─「⚜️」─═══


╭══─「 Jogos 」─══
┃
┠ ${prefix}dado
┠ ${prefix}ppt
┠ ${prefix}cbm
┠ ${prefix}buckshot
┠ ${prefix}tubes
┠ ${prefix}vod
┃
┗═══─「⚜️」─═══


╭══─「 Interações 」─══
┃
┠ ${prefix}beijar
┠ ${prefix}abraçar
┠ ${prefix}jantar
┠ ${prefix}lutar
┠ ${prefix}matar
┠ ${prefix}socar
┠ ${prefix}chutar
┠ ${prefix}morder
┠ ${prefix}carinho
┠ ${prefix}ignorar
┠ ${prefix}flor
┠ ${prefix}tapa
┃
┗═══─「⚜️」─═══`;
}
