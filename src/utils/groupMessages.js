/*
Aqui é o arquivo que contém a lógica para gerenciar o painel administrativo do bot.
Ele permite que administradores de grupos configurem mensagens de boas-vindas, mensagens de saída, sistemas anti-spam, membros mutados e advertências.
Em resumo, este arquivo é responsável por fornecer uma interface para os administradores do grupo gerenciarem as configurações do bot de forma fácil e intuitiva.
Ele utiliza funções auxiliares para ler e escrever dados em arquivos JSON, verificar permissões de administradores, e enviar mensagens interativas para o grupo.
*/

import fs from 'node:fs';
import path from 'node:path';
import { DATABASE_DIR } from '../config.js';

const file = path.join(DATABASE_DIR, 'group-messages.json');
export const DEFAULT_MESSAGES = {
  welcome: 'Seja bem vindo ao nosso grupo, @member! Acesse os comandos do bot em\n\n`!menu`',
  exit: 'Poxa, @member saiu do grupo... Sentiremos sua falta!',
};
function read() {
  if (!fs.existsSync(file)) return {};
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!data || Array.isArray(data) || typeof data !== 'object') throw new Error('group-messages.json inválido.');
  return data;
}
export function getGroupCaption(group, kind) {
  return read()[group]?.[kind]?.caption ?? DEFAULT_MESSAGES[kind];
}
export function setGroupCaption(group, kind, caption) {
  if (!group.endsWith('@g.us') || !Object.hasOwn(DEFAULT_MESSAGES, kind)) throw new Error('Configuração inválida.');
  const data = read();
  data[group] ??= {};
  if (caption === null) delete data[group][kind];
  else data[group][kind] = { caption };
  fs.mkdirSync(DATABASE_DIR, { recursive: true });
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(temp, file);
}
