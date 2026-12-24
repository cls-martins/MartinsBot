/*
Menu principal
*/

import pkg from "../package.json" with { type: "json" };
import { BOT_NAME } from "./config.js";
import { getPrefix } from "./utils/database.js";
import { readMore } from "./utils/index.js";

export function menuMessage(groupJid) {
  const date = new Date();

  const prefix = getPrefix(groupJid);

  return `╭─「 Me chamo ${BOT_NAME}! 」─╮
┃${readMore()}
┠ Prefixo: ${prefix}
┠ Versão: ${pkg.version}
┃
┠ *!info* para ajuda em comandos
┠ *!regras* para regras do grupo
┃
┗═════─「⚜️」─══════


╭══─「 Stickers 」─══
┃
┠ ${prefix}sticker
┠ ${prefix}sticker-audio
┠ ${prefix}rename
┠ ${prefix}toimg
┠ ${prefix}tomp3
┠ ${prefix}togif
┠ ${prefix}juntar
┃
┗═══─「⚜️」─═══


╭══─「 Menus 」─══
┃
┠ ${prefix}admins
┠ ${prefix}busca
┠ ${prefix}audios
┠ ${prefix}downloads
┠ ${prefix}brincadeiras
┠ ${prefix}fotos
┠ ${prefix}configurações
┠ ${prefix}ajuda
┃
┗═══─「⚜️」─═══


╭══─「 Principal 」─══
┃
┠ ${prefix}denunciar
┠ ${prefix}plano
┠ ${prefix}ativos
┠ Denúncias de membros diferentes
┠ banem o denunciado do grupo
┃
┠ ${prefix}frase
┠ ${prefix}conselho
┠ ${prefix}falar
┠ ${prefix}ia
┃
┗═══─「⚜️」─═══


╭══─「 Parcerias 」─══
┃
┠ ${prefix}newgen
┠ ${prefix}biocard
┠ ${prefix}cinema
┃
┗═══─「⚜️」─═══`;
}
