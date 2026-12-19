/*
Menu de admin, altere a mensagem aqui.
*/

import pkg from "../package.json" with { type: "json" };
import { BOT_NAME } from "./config.js";
import { getPrefix } from "./utils/database.js";
import { readMore } from "./utils/index.js";

export function menuMessage(groupJid) {
  const date = new Date();
  const prefix = getPrefix(groupJid);

  return `╭═════─「 Admins 」─════╮
┃${readMore()}
┠ Prefixo: ${prefix}
┠ Versão: ${pkg.version}
┃
┠ *${prefix}info* para ajuda em comandos
┠ *${prefix}gerenciar* para painel interativo
┃
┗═════─「⚜️」─══════


╭══─「 Funções Rápidas 」─══
┃
┠ ${prefix}ban
┠ ${prefix}mudar-nome
┠ ${prefix}delete-msg
┠ ${prefix}marcar-todos
┠ ${prefix}link-grupo
┠ ${prefix}promover
┠ ${prefix}rebaixar
┠ ${prefix}abrir-grupo
┠ ${prefix}fechar-grupo
┠ ${prefix}only-admin (1/0)
┠ ${prefix}mudar-foto
┠ ${prefix}tema
┠ ${prefix}tema-fundo
┃
┗═════─「⚜️」─═════


╭══─「 Funções do Bot 」─══
┃
┠ ${prefix}gerenciar
┠ O comando abre o painel de administração
┠ do Bot com mais funções disponíveis.
┃
┠ ${prefix}mute
┠ ${prefix}desmutar
┠ ${prefix}warn
┠ ${prefix}unwarn
┠ ${prefix}revelar
┠ ${prefix}limpar-chat
┠ ${prefix}ajudantes
┠ ${prefix}blacklist
┠ ${prefix}imune
┠ ${prefix}block-sticker
┠ ${prefix}unblock-sticker
┃
┗═════─「⚜️」─═════`;
}
