/*
Arquivo que contém a lógica para gerenciar o painel administrativo do bot.
Ele permite que administradores de grupos configurem mensagens de boas-vindas,
mensagens de saída, sistemas anti-spam, membros mutados e advertências.


- Diferencia dono do bot, dono do grupo, admin do grupo e membro comum.
- O painel é exibido no grupo com menção a todos os admins e ao dono do bot.
  Sem avisos no privado e sem viewOnce.
- Nenhuma tela diz que foi feito sem a ação ter sido verificada: cada
  ação só mostra confirmação depois de ler o estado de novo e ver que
  mudou de verdade.
- Toda ação agora devolve uma confirmação com o estado antes e depois,
  ou uma mensagem de erro clara quando não foi aplicada.
- Ações sensíveis (desmutar e revogar advertência) só podem ser feitas
  pelo dono do bot ou pelo dono do grupo. Admin do grupo pode ver e
  pode ativar, desativar e editar, mas não pode remover punição.
*/

import fs from 'node:fs';
import path from 'node:path';
import { ASSETS_DIR, BOT_LID, DATABASE_DIR, OWNER_LID } from '../config.js';
import { DangerError, InvalidParameterError } from '../errors/index.js';
import { isAdmin } from '../middlewares/index.js';
import * as db from '../utils/database.js';
import { getAllWarns, getWarnLimit, removeLastWarn } from '../utils/warnSystem.js';
import { knownName } from '../utils/names.js';
import { getAntiPhotoConfig, setAntiPhotoConfig } from '../utils/antiPhotoSpam.js';
import { DEFAULT_MESSAGES, getGroupCaption, setGroupCaption } from '../utils/groupMessages.js';

// Aviso de punição de cada proteção, conforme o que o código faz de
// verdade (verificado em messageHandler.js, onCall.js,
// antiPaymentAction.js, quotedLinkAction.js e antiPhotoSpam.js):
// - ban na hora: link, ligação, pagamento, status de grupo, spam de foto.
// - só apaga a mensagem, sem banir: áudio, imagem, vídeo, figurinha,
//   documento, evento, produto.
// - lottie: nenhum lugar do código lê essa proteção para apagar ou
//   banir, ela só liga/desliga o estado. O aviso diz isso.
const restrictions = [
  ['link', 'Links', null, '⚠️ Quem enviar link é banido do grupo na hora e a mensagem é apagada.'],
  ['audio', 'Áudios', 'anti-audio', '⚠️ A mensagem de áudio é apagada na hora, mas o membro não é banido.'],
  ['image', 'Imagens', 'anti-image', '⚠️ A mensagem de imagem é apagada na hora, mas o membro não é banido.'],
  ['video', 'Vídeos', 'anti-video', '⚠️ A mensagem de vídeo é apagada na hora, mas o membro não é banido.'],
  ['sticker', 'Figurinhas', 'anti-sticker', '⚠️ A figurinha é apagada na hora, mas o membro não é banido.'],
  ['document', 'Documentos', 'anti-document', '⚠️ O documento é apagado na hora, mas o membro não é banido.'],
  ['event', 'Eventos', 'anti-event', '⚠️ A mensagem de evento é apagada na hora, mas o membro não é banido.'],
  ['product', 'Produtos', 'anti-product', '⚠️ A mensagem de produto é apagada na hora, mas o membro não é banido.'],
  ['call', 'Ligações', 'anti-call', '⚠️ Quem ligar no grupo é banido do grupo na hora.'],
  ['payment', 'Pagamentos', 'anti-payment', '⚠️ Quem enviar mensagem de pagamento é banido do grupo na hora e a mensagem é apagada.'],
  ['status', 'Status de grupo', 'anti-status-grupo', '⚠️ Quem marcar status no grupo é banido do grupo na hora e a mensagem é apagada.'],
  ['lottie', 'Lottie stickers', 'anti-lottieSticker', '⚠️ Atenção: não encontrei no código a ação dessa proteção, ela só liga/desliga o estado e não apaga nem bane sozinha.'],
  ['photo', 'Spam de foto', null, '⚠️ Quem repetir a mesma foto várias vezes em sequência é banido do grupo na hora e as mensagens são apagadas.'],
  ['stickeraudio', 'Figurinha com áudio', 'anti-sticker-audio', '⚠️ A figurinha com áudio é apagada na hora, mas o membro não é banido.'],
  ['gemidao', 'Gemidão', 'anti-gemidao', '⚠️ A figurinha com áudio de gemidão cadastrado é apagada na hora, mas o membro não é banido. Precisa do sonik/fpcalc instalados no PC do bot.'],
  ['stealth', 'Mensagem invisível', 'anti-stealth', '⚠️ Atenção: a defesa está pronta, mas a Baileys não avisa o bot quando chega mensagem invisível, então por enquanto ela só liga/desliga o estado.'],
];
const banner = path.join(ASSETS_DIR, 'images', 'takeshi-bot.png');
const size = 7;
const status = value => value ? 'ATIVADO' : 'DESATIVADO';
const tag = jid => '@' + String(jid).split('@')[0].split(':')[0];
const validJid = jid => typeof jid === 'string' && /^\d+(?::\d+)?@(lid|s\.whatsapp\.net)$/.test(jid);

// Normaliza só para comparar: tira o sufixo de aparelho e fica com o número.
const normalizeJid = jid => String(jid || '').split(':')[0].split('@')[0].trim();
const sameJid = (a, b) => !!a && !!b && normalizeJid(a) === normalizeJid(b);

// O config vem com um valor de exemplo. Se ainda for o exemplo, o dono
// do bot não está configurado e não deve ser tratado como dono de verdade.
const isConfiguredLid = jid => validJid(jid) && !String(jid).startsWith('1234567890');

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

const lastPanelScreen = new Map();

const ROLE_LABEL = {
  'dono-bot': 'Dono do bot',
  'dono-grupo': 'Dono do grupo',
  admin: 'Admin do grupo',
  membro: 'Membro comum',
};

export async function handleAdminPanel(ctx) {
  const {
    socket,
    remoteJid: group,
    userLid,
    fullArgs = '',
    sendReply,
    sendErrorReply,
    sendSuccessReply,
    sendWarningReply,
    webMessage,
  } = ctx;

  const replyError = async (text, mentions) => {
    if (typeof sendErrorReply === 'function') {
      try { return await sendErrorReply(text, mentions); } catch {}
    }
    return sendReply(text, mentions);
  };
  const replyOk = async (text, mentions) => {
    if (typeof sendSuccessReply === 'function') {
      try { return await sendSuccessReply(text, mentions); } catch {}
    }
    return sendReply(text, mentions);
  };

  if (!group?.endsWith('@g.us')) throw new DangerError('Use este comando em um grupo.');

  // Clique num botão do painel: apaga a tela antiga pra não poluir o
  // grupo, fica só a tela nova que vai ser enviada.
  if (fullArgs.trim()) {
    const ctxInfo =
      webMessage?.message?.interactiveResponseMessage?.contextInfo ||
      webMessage?.message?.buttonsResponseMessage?.contextInfo ||
      webMessage?.message?.extendedTextMessage?.contextInfo;
    if (ctxInfo?.stanzaId) {
      try {
        await socket.sendMessage(group, {
          delete: {
            remoteJid: group,
            fromMe: true,
            id: ctxInfo.stanzaId,
            participant: ctxInfo.participant,
          },
        });
      } catch {}
    }
  }

  // Resolve o papel de quem chamou. Não usa só a checagem genérica de
  // admin: o dono do bot pode estar no grupo como membro comum e mesmo
  // assim tem acesso total, e o dono do grupo não é igual a um admin.
  let metadata = null;
  let participant = null;
  let groupOwnerJid = null;
  try {
    metadata = await socket.groupMetadata(group);
    groupOwnerJid = metadata?.owner || null;
    participant = (metadata?.participants || []).find(p => sameJid(p.id, userLid)) || null;
  } catch (e) {
    console.warn('[PAINEL] Não consegui ler os dados do grupo:', e.message);
  }

  const isBotOwner = isConfiguredLid(OWNER_LID) && sameJid(userLid, OWNER_LID);
  const isGroupOwner = (groupOwnerJid && sameJid(userLid, groupOwnerJid)) || participant?.admin === 'superadmin';
  const isGroupAdmin = participant?.admin === 'admin';

  // Se não consegui ler os dados do grupo, cai para a checagem antiga
  // só para não travar o painel por um erro de leitura.
  let role = 'membro';
  if (isBotOwner) role = 'dono-bot';
  else if (isGroupOwner) role = 'dono-grupo';
  else if (isGroupAdmin) role = 'admin';
  else if (!metadata) {
    try {
      const fallbackAdmin = await isAdmin({ remoteJid: group, userLid, socket });
      if (fallbackAdmin) role = 'admin';
    } catch {}
  }

  // Membro comum não abre o painel. Devolve feedback em vez de só
  // lançar um erro que pode não aparecer para quem clicou.
  if (role === 'membro') {
    await replyError('Somente o dono do bot, o dono do grupo e os admins podem usar este painel. Você é membro comum.', [userLid]);
    return;
  }

  // Só dono do bot e dono do grupo podem desfazer punição.
  const canManageSensitive = role === 'dono-bot' || role === 'dono-grupo';
  const roleLabel = ROLE_LABEL[role];

  // Quem deve receber o painel: todos os admins do grupo, o dono do
  // grupo e o dono do bot. Sem duplicar e sem incluir o próprio bot.
  const adminJids = [];
  const addJid = jid => {
    if (!validJid(jid)) return;
    if (sameJid(jid, BOT_LID)) return;
    if (!adminJids.some(existing => sameJid(existing, jid))) adminJids.push(jid);
  };
  for (const p of metadata?.participants || []) {
    if (p.admin === 'admin' || p.admin === 'superadmin') addJid(p.id);
  }
  if (groupOwnerJid) addJid(groupOwnerJid);
  if (isConfiguredLid(OWNER_LID)) addJid(OWNER_LID);

  const nameOf = jid => {
    const person = (metadata?.participants || []).find(p => sameJid(p.id, jid) || sameJid(p.lid, jid) || sameJid(p.phoneNumber, jid));
    return knownName(jid) || knownName(person?.lid) || knownName(person?.id) || person?.notify || person?.name || person?.verifiedName || tag(jid);
  };
  const prefix = db.getPrefix(group);
  const raw = fullArgs.trim();
  // Modo texto removido: se alguém digitar "!gerenciar texto", o
  // "texto" é só ignorado e abre o painel normal, com botões. O
  // comando continua funcionando, não é desativado.
  const input = raw.replace(/^texto(?:\s+|$)/i, '').trim();
  const [action, target, value] = (input || 'inicio').split(/\s+/);
  const cmd = route => `${prefix}gerenciar ${route}`;
  const home = option('Voltar ao painel', 'inicio');

  // Toda tela devolve confirmação de como foi enviada. Se os botões
  // falharem, manda em texto e avisa que foi em texto, em vez de ficar
  // em silêncio.
  async function screen(title, body, rows, withBanner = false, mentions = []) {
    const allMentions = [...new Set([...(mentions || []), ...adminJids])];
    const fallback = `*${title}*\n\n${body}\n\n` + rows.map(r => `• ${r.title}: ${cmd(r.route)}`).join('\n');
    if (!rows.length) {
      await sendReply(fallback, allMentions);
      return { ok: true, via: 'texto' };
    }
    const payload = {
      text: `*${title}*\n\n${body}\n\nFuncionalidades de adm`,
      footer: 'MartinsBot | Administração',
      mentions: allMentions,
      // Com viewOnce, igual ao tubes antigo: sem ele a mensagem de
      // botões fica incompatível para os outros membros do grupo.
      viewOnce: true,
    };
    // Sempre quick_reply: a lista single_select fica incompatível para
    // os outros membros no grupo; botão quick_reply (igual tubes) não.
    payload.interactiveButtons = rows.map(r => ({name:'quick_reply', buttonParamsJson:JSON.stringify({display_text:r.title,id:cmd(r.route)})}));
    if (withBanner && fs.existsSync(banner)) {
      payload.image = fs.readFileSync(banner);
      payload.caption = payload.text;
      delete payload.text;
    }
    try {
      const sent = await socket.sendMessage(group, payload);
      const previous = lastPanelScreen.get(group);
      if (previous?.id && previous.id !== sent?.key?.id) {
        try { await socket.sendMessage(group, { delete: previous }); } catch {}
      }
      if (sent?.key?.id) lastPanelScreen.set(group, sent.key);
      return { ok: true, via: 'botoes' };
    } catch (e) {
      console.warn('[PAINEL] Envio interativo:', e.message);
      try {
        await sendReply(`${fallback}\n\n(Aviso: os botões não apareceram, por isso enviei em texto.)`, allMentions);
        return { ok: true, via: 'texto', error: e.message };
      } catch (e2) {
        console.warn('[PAINEL] Envio de texto também falhou:', e2.message);
        return { ok: false, via: 'falhou', error: e2.message };
      }
    }
  }

  const roleLine = `Seu nível: ${roleLabel}${role === 'admin' ? ' (pode ativar, desativar e editar, mas só o dono pode desmutar e revogar advertência)' : ''}${!isConfiguredLid(OWNER_LID) ? '\nAviso: o dono do bot ainda não está configurado no config do bot.' : ''}`;

  if (action === 'inicio') {
    const result = await screen('GERENCIAMENTO DO GRUPO', `${roleLine}\n\nBoas-vindas: ${status(messageState(group,'welcome'))}\nSaída: ${status(messageState(group,'exit'))}\nProteções: ${restrictions.filter(r=>antiState(group,r)).length}/${restrictions.length}\nMutados: ${muted(group).length}\nAdvertidos: ${warned(group).length}`, [option('Boas-vindas','welcome'),option('Mensagens de saída','exit'),option('Sistemas anti','anti 0'),option('Membros mutados','mutados 0'),option('Advertências','warns 0')], true);
    return result;
  }

  if (action === 'welcome' || action === 'exit') {
    const kind = action;
    const enabled = messageState(group,kind);
    return screen(kind === 'welcome' ? 'BOAS-VINDAS' : 'MENSAGENS DE SAÍDA', `${roleLine}\n\nEstado: ${status(enabled)}\n\nMensagem atual:\n${getGroupCaption(group,kind)}\n\nUse @member para mencionar o membro.`, [option(enabled?'Desativar':'Ativar',`mensagem ${kind} ${enabled?0:1}`),option('Editar texto',`editar ${kind}`),option('Visualizar',`previa ${kind}`),option('Restaurar padrão',`restaurar ${kind}`),home]);
  }

  if (['mensagem','editar','salvar','previa','restaurar','resetar'].includes(action)) {
    if (!['welcome','exit'].includes(target)) {
      await replyError('Tipo de mensagem inválido. Escolha boas-vindas ou saída.');
      return screen('ERRO', 'Tipo de mensagem inválido. Volte ao painel e tente de novo.', [home]);
    }
    if (action === 'mensagem') {
      if (!['0','1'].includes(value)) {
        await replyError('Estado inválido. Use ativar ou desativar pelo painel.');
        return screen('ERRO', 'Estado inválido. Volte e use o botão de ativar ou desativar.', [option('Voltar',target),home]);
      }
      const before = messageState(group,target);
      const wanted = value === '1';
      try { setMessage(group,target,wanted); } catch (e) {
        await replyError(`Não consegui mudar essa mensagem: ${e.message}`);
        return screen('ERRO AO SALVAR', `Não consegui mudar ${target === 'welcome' ? 'boas-vindas' : 'saída'}: ${e.message}`, [option('Voltar',target),home]);
      }
      const after = messageState(group,target);
      if (after !== wanted) {
        await replyError('A mudança não foi confirmada. Tente de novo.');
        return screen('NÃO CONFIRMADO', `Pedi para ${wanted ? 'ativar' : 'desativar'}, mas o estado continua ${status(after)}. Tente de novo.`, [option('Voltar',target),home]);
      }
      await replyOk(`${target === 'welcome' ? 'Boas-vindas' : 'Saída'} ${wanted ? 'ativada' : 'desativada'} com sucesso.`);
      return screen('CONFIGURAÇÃO ATUALIZADA', `Antes: ${status(before)}\nDepois: ${status(after)}\n\nConfirmado.`, [option('Voltar',target),home]);
    }
    if (action === 'editar') return sendReply(`Digite:\n${cmd(`salvar ${target}`)} Seu novo texto aqui\n\nUse @member para mencionar o membro.`);
    if (action === 'salvar') {
      const caption = input.replace(/^salvar\s+\S+\s*/, '').trim();
      if (!caption || caption.length > 900) {
        await replyError('Informe uma mensagem de 1 a 900 caracteres.');
        return screen('ERRO AO SALVAR', 'Informe uma mensagem de 1 a 900 caracteres.', [option('Voltar',target),home]);
      }
      try { setGroupCaption(group,target,caption); } catch (e) {
        await replyError(`Não consegui salvar: ${e.message}`);
        return screen('ERRO AO SALVAR', `Não consegui salvar: ${e.message}`, [option('Voltar',target),home]);
      }
      const saved = getGroupCaption(group,target);
      if (saved !== caption) {
        await replyError('A mensagem não foi confirmada após salvar. Tente de novo.');
        return screen('NÃO CONFIRMADO', 'Salvei, mas a leitura voltou diferente. Tente de novo.', [option('Voltar',target),home]);
      }
      await replyOk('Mensagem salva com sucesso.');
      return screen('MENSAGEM SALVA', `${caption}\n\nConfirmado.`, [option('Voltar',target),home]);
    }
    if (action === 'previa') {
      try {
        const {getWelcomeMessage,getExitMessage} = await import('../messages.js');
        const {image,caption} = await (target==='welcome'?getWelcomeMessage:getExitMessage)(socket,userLid,group);
        const text = caption.replaceAll('@member',tag(userLid));
        await socket.sendMessage(group, image ? {image,caption:text,mentions:[userLid]} : {text,mentions:[userLid]});
      } catch (e) {
        console.warn('[PAINEL] Prévia falhou:', e.message);
        await replyError(`Não consegui enviar a prévia: ${e.message}`);
        return screen('PRÉVIA NÃO ENVIADA', `Não consegui enviar a prévia: ${e.message}`, [option('Voltar',target),home]);
      }
      return screen('PRÉVIA', 'Prévia enviada acima. Esta foi uma simulação com seu perfil.', [option('Voltar',target),home]);
    }
    if (action === 'restaurar') return screen('RESTAURAR MENSAGEM','Confirma a restauração do texto padrão?', [option('Confirmar',`resetar ${target}`),option('Cancelar',target)]);
    if (action === 'resetar') {
      const before = getGroupCaption(group,target);
      try { setGroupCaption(group,target,null); } catch (e) {
        await replyError(`Não consegui restaurar: ${e.message}`);
        return screen('ERRO AO RESTAURAR', `Não consegui restaurar: ${e.message}`, [option('Voltar',target),home]);
      }
      const after = getGroupCaption(group,target);
      // Só diz que restaurou se a leitura voltar igual ao padrão.
      // Se continuar igual ao texto antigo, não é feito.
      if (after !== DEFAULT_MESSAGES[target]) {
        await replyError('A restauração não foi confirmada. O texto continua o antigo. Tente de novo.');
        return screen('NÃO CONFIRMADO', `Antes: ${before}\nDepois: ${after}\n\nO texto não voltou ao padrão. Tente de novo.`, [option('Voltar',target),home]);
      }
      await replyOk('Mensagem restaurada para o texto padrão.');
      return screen('MENSAGEM RESTAURADA', `${after}\n\nConfirmado.`, [option('Voltar',target),home]);
    }
    await replyError('Opção desconhecida. Volte ao painel e tente de novo.');
    return screen('OPÇÃO DESCONHECIDA', 'Opção desconhecida. Use o painel para escolher de novo.', [home]);
  }

  if (action === 'anti') {
    const p = paginate(restrictions.map(r=>option(`${antiState(group,r)?'ON':'OFF'} | ${r[1]}`,`protecao ${r[0]}`,antiState(group,r)?'Ativado':'Desativado')),Number(target||0),'anti');
    return screen('SISTEMAS ANTI',`${roleLine}\n\nPágina ${p.current+1}/${p.max+1}. Escolha a proteção.\n\n⚠️ Ban na hora: Links, Ligações, Pagamentos, Status de grupo e Spam de foto.\n⚠️ Só apaga a mensagem, sem banir: Áudios, Imagens, Vídeos, Figurinhas, Documentos, Eventos e Produtos.`,p.rows);
  }

  if (action === 'protecao' || action === 'anti-set') {
    const r = restrictions.find(item=>item[0]===target);
    if (!r) {
      await replyError('Proteção desconhecida.');
      return screen('ERRO', 'Proteção desconhecida. Volte e escolha de novo.', [option('Voltar','anti 0'),home]);
    }
    if (action === 'protecao') {
      const enabled = antiState(group,r);
      return screen(r[1],`${roleLine}\n\nEstado: ${status(enabled)}.\n\n${r[3] || ''}`,[option(enabled?'Desativar agora':'Ativar agora',`anti-set ${target} ${enabled?0:1}`),option('Voltar','anti 0')]);
    }
    if (!['0','1'].includes(value)) {
      await replyError('Estado inválido. Use ativar ou desativar pelo painel.');
      return screen('ERRO', 'Estado inválido. Volte e use o botão de ativar ou desativar.', [option('Voltar','anti 0'),home]);
    }
    const before = antiState(group,r);
    const wanted = value === '1';
    try { setAnti(group,r,wanted); } catch (e) {
      await replyError(`Não consegui mudar ${r[1]}: ${e.message}`);
      return screen('ERRO AO SALVAR', `Não consegui mudar ${r[1]}: ${e.message}`, [option('Voltar','anti 0'),home]);
    }
    const after = antiState(group,r);
    if (after !== wanted) {
      await replyError(`${r[1]} não mudou. Tente de novo.`);
      return screen('NÃO CONFIRMADO', `${r[1]}: pedi ${status(wanted)}, mas continua ${status(after)}. Tente de novo.`, [option('Voltar','anti 0'),home]);
    }
    await replyOk(`${r[1]} ${wanted ? 'ativada' : 'desativada'} com sucesso.`);
    return screen('PROTEÇÃO ATUALIZADA',`${r[1]}: ${status(before)} -> ${status(after)}\n\nConfirmado.`,[option('Voltar','anti 0'),home]);
  }

  if (action === 'mutados' || action === 'warns') {
    const isMute = action === 'mutados';
    const records = isMute ? muted(group) : warned(group);
    if (!records.length) {
      return screen(isMute?'MEMBROS MUTADOS':'ADVERTÊNCIAS',`${roleLine}\n\nTotal: 0\n\nNenhum registro neste grupo.`,[home]);
    }
    const p = paginate(records.map(([jid,count])=>option(`${nameOf(jid)} | ${count===null?'mutado':count}${isMute?'/8':`/${getWarnLimit(group)}`}`,`${isMute?'mute-info':'warn-info'} ${jid}`,isMute?'Mensagens apagadas':'Advertências válidas')),Number(target||0),action);
    const lista = p.rows.filter(r=>r.route.startsWith(isMute?'mute-info':'warn-info')).map(r=>{ const jid=r.route.split(' ')[1]; return `┠ ${tag(jid)}`; }).join('\n');
    return screen(isMute?'MEMBROS MUTADOS':'ADVERTÊNCIAS',`${roleLine}\n\nTotal: ${records.length}\nPágina ${p.current+1}/${p.max+1}\n${lista}\n\n${isMute?'Para mutar, use o comando mute existente.':'Para advertir, use o comando warn existente.'}`,p.rows,false,records.map(([jid])=>jid));
  }

  if (['mute-info','mute-remover','warn-info','warn-remover'].includes(action)) {
    if (!validJid(target)) {
      await replyError('Identificador inválido.');
      return screen('ERRO', 'Identificador inválido.', [home]);
    }
    const isMute = action.startsWith('mute');
    const list = isMute?'mutados 0':'warns 0';
    const record = (isMute?muted(group):warned(group)).find(([jid])=>jid===target);
    if (!record) return screen('REGISTRO NÃO ENCONTRADO','O registro já foi removido ou não existe neste grupo.',[option('Voltar',list),home]);
    if (action.endsWith('remover')) {
      if (!canManageSensitive) {
        await replyError('Só o dono do bot ou o dono do grupo pode remover isso. Você é admin, pode ver, mas não pode remover.');
        return screen('SEM PERMISSÃO', 'Só o dono do bot ou o dono do grupo pode desmutar ou revogar advertência.', [option('Voltar',list),home]);
      }
      if (isMute) {
        try { db.unmuteMember(group,target); } catch (e) {
          await replyError(`Não consegui desmutar: ${e.message}`);
          return screen('ERRO AO REMOVER', `Não consegui desmutar: ${e.message}`, [option('Voltar',list),home]);
        }
      } else {
        const last = getAllWarns(group,target).filter(w=>w.valid).at(-1);
        if (!last || value !== `${record[1]}-${last.timestamp}`) return screen('LISTA ALTERADA','Abra os detalhes novamente antes de revogar outra advertência.',[option('Voltar',list),home]);
        removeLastWarn(group,target);
      }
      const stillThere = (isMute?muted(group):warned(group)).some(([jid])=>jid===target);
      if (stillThere) {
        await replyError('A remoção não foi confirmada. Tente de novo.');
        return screen('NÃO CONFIRMADO', 'Tentei remover, mas o registro continua lá. Tente de novo.', [option('Voltar',list),home]);
      }
      await replyOk(isMute?'Silenciamento removido com sucesso.':'Última advertência válida revogada com sucesso.');
      return screen('REGISTRO ATUALIZADO',isMute?'Silenciamento removido.':'Última advertência válida revogada.',[option('Voltar',list),home]);
    }
    const body = isMute ? `${nameOf(target)} (${tag(target)})\nMensagens apagadas: ${record[1] ?? 'Não registrado'}/8` : `${nameOf(target)} (${tag(target)})\nTotal: ${record[1]}/${getWarnLimit(group)}\n\n` + getAllWarns(group,target).filter(w=>w.valid).slice(-10).map(w=>`• ${String(w.reason).slice(0,120)} — ${new Date(w.timestamp).toLocaleDateString('pt-BR')}`).join('\n');
    // O botão de remover sempre chama a remoção de verdade. Quem não
    // for dono é bloqueado dentro do handler, com erro claro, em vez
    // de um botão que só volta ao painel sem fazer nada.
    const removeOption = option(isMute?'Desmutar':'Revogar última',isMute ? `mute-remover ${target}` : `warn-remover ${target} ${record[1]}-${getAllWarns(group,target).filter(w=>w.valid).at(-1)?.timestamp}`);
    return screen(isMute?'DETALHES DO MUTE':'DETALHES DAS ADVERTÊNCIAS',`${roleLine}\n\n${body}`,[removeOption,option('Voltar',list),home],false,[target]);
  }

  await replyError('Opção desconhecida. Volte ao painel e tente de novo.');
  return screen('OPÇÃO DESCONHECIDA', 'Opção desconhecida. Use o painel para escolher de novo.', [home]);
}
