/*
Aqui é o arquivo que contém a lógica para gerenciar o painel administrativo do bot.
Ele permite que administradores de grupos configurem mensagens de boas-vindas, mensagens de saída, sistemas anti-spam, membros mutados e advertências.

Em resumo, este arquivo é responsável por fornecer uma interface para os administradores do grupo gerenciarem as configurações do bot de forma fácil e intuitiva.
Ele utiliza funções auxiliares para ler e escrever dados em arquivos JSON, verificar permissões de administradores, e enviar mensagens interativas para o grupo.
*/

import fs from 'node:fs';
import path from 'node:path';
import { ASSETS_DIR, DATABASE_DIR } from '../config.js';
import { DangerError, InvalidParameterError } from '../errors/index.js';
import { isAdmin } from '../middlewares/index.js';
import * as db from '../utils/database.js';
import { getAllWarns, getWarnLimit, removeLastWarn } from '../utils/warnSystem.js';
import { getAntiPhotoConfig, setAntiPhotoConfig } from '../utils/antiPhotoSpam.js';
import { getGroupCaption, setGroupCaption } from '../utils/groupMessages.js';

const restrictions = [
  ['link', 'Links', null],
  ['audio', 'Áudios', 'anti-audio'],
  ['image', 'Imagens', 'anti-image'],
  ['video', 'Vídeos', 'anti-video'],
  ['sticker', 'Figurinhas', 'anti-sticker'],
  ['document', 'Documentos', 'anti-document'],
  ['event', 'Eventos', 'anti-event'],
  ['product', 'Produtos', 'anti-product'],
  ['call', 'Ligações', 'anti-call'],
  ['payment', 'Pagamentos', 'anti-payment'],
  ['status', 'Status de grupo', 'anti-status-grupo'],
  ['lottie', 'Lottie stickers', 'anti-lottieSticker'],
  ['photo', 'Spam de foto', null],
];
const banner = path.join(ASSETS_DIR, 'images', 'takeshi-bot.png');
const size = 7;
const status = value => value ? 'ATIVADO' : 'DESATIVADO';
const tag = jid => '@' + jid.split('@')[0].split(':')[0];
const validJid = jid => typeof jid === 'string' && /^\d+(?::\d+)?@(lid|s\.whatsapp\.net)$/.test(jid);
function readGroup(file, group) {
  const p = path.join(DATABASE_DIR, file);
  if (!fs.existsSync(p)) return {};
  return JSON.parse(fs.readFileSync(p, 'utf8'))?.[group] ?? {};
}
function muted(group) {
  const data = readGroup('muted.json', group);
  return (Array.isArray(data) ? data.map(jid => [jid, null]) : Object.entries(data))
    .filter(([jid]) => validJid(jid));
}
function warned(group) {
  return Object.entries(readGroup('warns.json', group).warns || {})
    .filter(([jid, records]) => validJid(jid) && Array.isArray(records))
    .map(([jid, records]) => [jid, records.filter(w => w.valid).length])
    .filter(([, count]) => count > 0).sort((a,b) => b[1] - a[1]);
}
function antiState(group, [id,,key]) {
  if (id === 'link') return db.isActiveAntiLinkGroup(group);
  if (id === 'photo') return getAntiPhotoConfig(group).enabled;
  return db.isActiveGroupRestriction(group, key);
}
function setAnti(group, [id,,key], enabled) {
  if (id === 'link') return enabled ? db.activateAntiLinkGroup(group) : db.deactivateAntiLinkGroup(group);
  if (id === 'photo') return setAntiPhotoConfig(group, enabled ? {enabled:true, autoBan:true} : {enabled:false});
  db.updateIsActiveGroupRestriction(group, key, enabled);
}
function messageState(group, kind) {
  return kind === 'welcome' ? db.isActiveWelcomeGroup(group) : db.isActiveExitGroup(group);
}
function setMessage(group, kind, enabled) {
  if (kind === 'welcome') return enabled ? db.activateWelcomeGroup(group) : db.deactivateWelcomeGroup(group);
  return enabled ? db.activateExitGroup(group) : db.deactivateExitGroup(group);
}
function option(title, route, description = '') { return { title, route, description }; }
function paginate(items, page, route) {
  const max = Math.max(0, Math.ceil(items.length / size) - 1);
  const current = Math.max(0, Math.min(max, Number.isSafeInteger(page) ? page : 0));
  const rows = items.slice(current * size, (current + 1) * size);
  if (current > 0) rows.push(option('Página anterior', `${route} ${current - 1}`));
  if (current < max) rows.push(option('Próxima página', `${route} ${current + 1}`));
  rows.push(option('Voltar ao painel', 'inicio'));
  return { rows, current, max };
}
export async function handleAdminPanel(ctx) {
  const { socket, remoteJid: group, userLid, fullArgs = '', sendReply } = ctx;
  if (!group?.endsWith('@g.us')) throw new DangerError('Use este comando em um grupo.');
  // Não confia no botão nem na permissão de ajudante do dispatcher.
  if (!userLid || !await isAdmin({ remoteJid: group, userLid, socket })) throw new DangerError('Somente administradores podem usar este painel.');
  const prefix = db.getPrefix(group);
  const raw = fullArgs.trim();
  const plain = /^texto(?:\s|$)/i.test(raw);
  const input = plain ? raw.replace(/^texto(?:\s+|$)/i, '') : raw;
  const [action, target, value] = (input || 'inicio').split(/\s+/);
  const cmd = route => `${prefix}gerenciar${plain ? ' texto' : ''} ${route}`;
  const home = option('Voltar ao painel', 'inicio');
  async function screen(title, body, rows, withBanner = false, mentions = []) {
    const fallback = `*${title}*\n\n${body}\n\n` + rows.map(r => `• ${r.title}: ${cmd(r.route)}`).join('\n');
    if (plain || !rows.length) return sendReply(fallback, mentions);
    const payload = {
      text: `*${title}*\n\n${body}\n\nSe os botões não aparecerem: ${prefix}gerenciar texto`,
      footer: 'MartinsBot | Administração',
      mentions,
      viewOnce: true,
    };
    if (rows.length <= 3) {
      payload.interactiveButtons = rows.map(r => ({name:'quick_reply', buttonParamsJson:JSON.stringify({display_text:r.title,id:cmd(r.route)})}));
    } else {
      payload.interactiveButtons = [{name:'single_select',buttonParamsJson:JSON.stringify({title:'Selecionar opção',sections:[{title:'Opções',rows:rows.map(r=>({title:r.title,description:r.description,id:cmd(r.route)}))}]})}];
    }
    if (withBanner && fs.existsSync(banner)) {
      payload.image = fs.readFileSync(banner);
      payload.caption = payload.text;
      delete payload.text;
    }
    try { await socket.sendMessage(group, payload); }
    catch (e) { console.warn('[PAINEL] Envio interativo:', e.message); return sendReply(fallback, mentions); }
  }
  if (action === 'inicio') {
    return screen('GERENCIAMENTO DO GRUPO', `Boas-vindas: ${status(messageState(group,'welcome'))}\nSaída: ${status(messageState(group,'exit'))}\nProteções: ${restrictions.filter(r=>antiState(group,r)).length}/${restrictions.length}\nMutados: ${muted(group).length}\nAdvertidos: ${warned(group).length}`, [option('Boas-vindas','welcome'),option('Mensagens de saída','exit'),option('Sistemas anti','anti 0'),option('Membros mutados','mutados 0'),option('Advertências','warns 0')], true);
  }
  if (action === 'welcome' || action === 'exit') {
    const kind = action;
    const enabled = messageState(group,kind);
    return screen(kind === 'welcome' ? 'BOAS-VINDAS' : 'MENSAGENS DE SAÍDA', `Estado: ${status(enabled)}\n\nMensagem atual:\n${getGroupCaption(group,kind)}\n\nUse @member para mencionar o membro.`, [option(enabled?'Desativar':'Ativar',`mensagem ${kind} ${enabled?0:1}`),option('Editar texto',`editar ${kind}`),option('Visualizar',`previa ${kind}`),option('Restaurar padrão',`restaurar ${kind}`),home]);
  }
  if (['mensagem','editar','salvar','previa','restaurar','resetar'].includes(action)) {
    if (!['welcome','exit'].includes(target)) throw new InvalidParameterError('Tipo de mensagem inválido.');
    if (action === 'mensagem') {
      if (!['0','1'].includes(value)) throw new InvalidParameterError('Estado inválido.');
      setMessage(group,target,value==='1');
      return screen('CONFIGURAÇÃO ATUALIZADA', status(messageState(group,target)), [option('Voltar',target),home]);
    }
    if (action === 'editar') return sendReply(`Digite:\n${cmd(`salvar ${target}`)} Seu novo texto aqui\n\nUse @member para mencionar o membro.`);
    if (action === 'salvar') {
      const caption = input.replace(/^salvar\s+\S+\s*/, '').trim();
      if (!caption || caption.length > 900) throw new InvalidParameterError('Informe uma mensagem de 1 a 900 caracteres.');
      setGroupCaption(group,target,caption);
      return screen('MENSAGEM SALVA',caption,[option('Voltar',target),home]);
    }
    if (action === 'previa') {
      const {getWelcomeMessage,getExitMessage} = await import('../messages.js');
      const {image,caption} = await (target==='welcome'?getWelcomeMessage:getExitMessage)(socket,userLid,group);
      const text = caption.replaceAll('@member',tag(userLid));
      await socket.sendMessage(group, image ? {image,caption:text,mentions:[userLid]} : {text,mentions:[userLid]});
      return screen('PRÉVIA', 'Esta foi uma simulação com seu perfil.', [option('Voltar',target),home]);
    }
    if (action === 'restaurar') return screen('RESTAURAR MENSAGEM','Confirma a restauração do texto padrão?', [option('Confirmar',`resetar ${target}`),option('Cancelar',target)]);
    setGroupCaption(group,target,null);
    return screen('MENSAGEM RESTAURADA',getGroupCaption(group,target),[option('Voltar',target),home]);
  }
  if (action === 'anti') {
    const p = paginate(restrictions.map(r=>option(`${antiState(group,r)?'ON':'OFF'} | ${r[1]}`,`protecao ${r[0]}`,antiState(group,r)?'Ativado':'Desativado')),Number(target||0),'anti');
    return screen('SISTEMAS ANTI',`Página ${p.current+1}/${p.max+1}. Escolha a proteção.`,p.rows);
  }
  if (action === 'protecao' || action === 'anti-set') {
    const r = restrictions.find(item=>item[0]===target);
    if (!r) throw new InvalidParameterError('Proteção desconhecida.');
    if (action === 'protecao') {
      const enabled = antiState(group,r);
      return screen(r[1],`Estado: ${status(enabled)}. Alterar esta proteção pode causar exclusão de mensagens ou remoção de membros, conforme as regras atuais.`,[option(enabled?'Desativar agora':'Ativar agora',`anti-set ${target} ${enabled?0:1}`),option('Voltar','anti 0')]);
    }
    if (!['0','1'].includes(value)) throw new InvalidParameterError('Estado inválido.');
    setAnti(group,r,value==='1');
    return screen('PROTEÇÃO ATUALIZADA',`${r[1]}: ${status(antiState(group,r))}`,[option('Voltar','anti 0'),home]);
  }
  if (action === 'mutados' || action === 'warns') {
    const isMute = action === 'mutados';
    const records = isMute ? muted(group) : warned(group);
    const p = paginate(records.map(([jid,count])=>option(`${tag(jid)} | ${count===null?'?':count}${isMute?'/8':`/${getWarnLimit(group)}`}`,`${isMute?'mute-info':'warn-info'} ${jid}`,isMute?'Mensagens apagadas':'Advertências válidas')),Number(target||0),action);
    return screen(isMute?'MEMBROS MUTADOS':'ADVERTÊNCIAS',`Total: ${records.length}\nPágina ${p.current+1}/${p.max+1}\n${isMute?'Para mutar, use o comando mute existente.':'Para advertir, use o comando warn existente.'}`,p.rows);
  }
  if (['mute-info','mute-remover','warn-info','warn-remover'].includes(action)) {
    if (!validJid(target)) throw new InvalidParameterError('Identificador inválido.');
    const isMute = action.startsWith('mute');
    const list = isMute?'mutados 0':'warns 0';
    const record = (isMute?muted(group):warned(group)).find(([jid])=>jid===target);
    if (!record) return screen('REGISTRO NÃO ENCONTRADO','O registro já foi removido ou não existe neste grupo.',[option('Voltar',list),home]);
    if (action.endsWith('remover')) {
      if (isMute) db.unmuteMember(group,target);
      else {
        const last = getAllWarns(group,target).filter(w=>w.valid).at(-1);
        if (!last || value !== `${record[1]}-${last.timestamp}`) return screen('LISTA ALTERADA','Abra os detalhes novamente antes de revogar outra advertência.',[option('Voltar',list),home]);
        removeLastWarn(group,target);
      }
      return screen('REGISTRO ATUALIZADO',isMute?'Silenciamento removido.':'Última advertência válida revogada.',[option('Voltar',list),home]);
    }
    const body = isMute ? `${tag(target)}\nMensagens apagadas: ${record[1]??'Não registrado'}/8` : `${tag(target)}\nTotal: ${record[1]}/${getWarnLimit(group)}\n\n` + getAllWarns(group,target).filter(w=>w.valid).slice(-10).map(w=>`• ${String(w.reason).slice(0,120)} — ${new Date(w.timestamp).toLocaleDateString('pt-BR')}`).join('\n');
    return screen(isMute?'DETALHES DO MUTE':'DETALHES DAS ADVERTÊNCIAS',body,[option(isMute?'Desmutar':'Revogar última',isMute ? `mute-remover ${target}` : `warn-remover ${target} ${record[1]}-${getAllWarns(group,target).filter(w=>w.valid).at(-1)?.timestamp}`),option('Voltar',list),home],false,[target]);
  }
  throw new InvalidParameterError(`Opção desconhecida. Use ${prefix}gerenciar.`);
}
