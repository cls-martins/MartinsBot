/*
Menu de fotos, altere a lista aqui
*/

import pkg from "../package.json" with { type: "json" };
import { BOT_NAME } from "./config.js";
import { getPrefix } from "./utils/database.js";
import { readMore } from "./utils/index.js";

export function menuMessage(groupJid) {
  const date = new Date();

  const prefix = getPrefix(groupJid);

  return `╭═══─「 Menu de Fotos 」─══╮
┃${readMore()}
┠ Prefixo: ${prefix}
┠ Versão: ${pkg.version}
┃
┠ *!info* para ajuda em comandos
┃
┗═════─「⚜️」─══════


╭═─「 Criar Brats 」─═
┃
┠ ${prefix}brat
┠ ${prefix}brat-azul
┠ ${prefix}brat-rosa
┠ ${prefix}brat-branco
┠ ${prefix}brat-vermelho
┃
┗════─「⚜️」─════


╭══─「 Edição de Fotos 」─══
┃
┠ ${prefix}contraste
┠ ${prefix}espelhar
┠ ${prefix}colorido
┠ ${prefix}inverter
┠ ${prefix}gray
┠ ${prefix}pixel
┠ ${prefix}sepia
┠ ${prefix}girar
┠ ${prefix}blur
┃
┗════─「⚜️」─════`;
}
