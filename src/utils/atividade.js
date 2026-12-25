/*
Conta quantas mensagens cada membro manda em cada grupo,
pra mostrar quem é mais ativo. Guarda nome de perfil e número
quando o WhatsApp entrega, sem marcar ninguém.
*/

import fs from "node:fs";
import path from "node:path";
import { DATABASE_DIR } from "../config.js";

const FILE = path.join(DATABASE_DIR, "atividade.json");
let cache = null;
let timer = null;

function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    cache = {};
  }
  return cache;
}

function saveNow() {
  try {
    fs.mkdirSync(DATABASE_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(cache, null, 2));
  } catch {}
}

function saveSoon() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    saveNow();
  }, 5000);
}

const numero = (jid) =>
  String(jid || "").endsWith("@s.whatsapp.net")
    ? String(jid).replace(/[^0-9]/g, "")
    : null;

export function registrarAtividade(grupo, participante, participanteAlt, nome, idMensagem) {
  if (!grupo?.endsWith("@g.us") || !participante) return;
  const data = load();
  data[grupo] = data[grupo] || {};
  if (idMensagem) {
    data[grupo]._ids = data[grupo]._ids || [];
    if (data[grupo]._ids.includes(idMensagem)) return;
    data[grupo]._ids.push(idMensagem);
    if (data[grupo]._ids.length > 10000) {
      data[grupo]._ids = data[grupo]._ids.slice(-10000);
    }
  }
  const chave = String(participante).split(":")[0];
  const atual = data[grupo][chave] || { mensagens: 0 };
  atual.mensagens += 1;
  if (nome) atual.nome = nome;
  const tel = numero(participanteAlt) || numero(participante);
  if (tel) atual.numero = tel;
  data[grupo][chave] = atual;
  saveSoon();
}

export function registrarHistorico(mensagens) {
  const amostra = (mensagens || []).find((m) => m?.key?.remoteJid?.endsWith("@g.us"));
  if (amostra) {
    console.log(
      "[HISTORICO]",
      mensagens.length,
      "grupo:",
      amostra.key.remoteJid,
      "participante:",
      amostra.key.participant,
      "fromMe:",
      amostra.key.fromMe,
      "temMensagem:",
      Boolean(amostra.message),
    );
  }
  let contadas = 0;
  for (const msg of mensagens || []) {
    const grupo = msg?.key?.remoteJid;
    if (!grupo?.endsWith("@g.us") || msg?.key?.fromMe) {
      continue;
    }
    contadas += 1;
    registrarAtividade(
      grupo,
      msg.key.participant,
      msg.key.participantAlt,
      msg.pushName,
      msg.key.id,
    );
  }
  if (contadas) {
    console.log("[HISTORICO] contadas:", contadas);
    saveNow();
  }
}

export function resumoAtividade() {
  return Object.entries(load()).map(([grupo, membros]) => [
    grupo,
    Object.keys(membros).filter((k) => k !== "_ids").length,
  ]);
}

export function maisAtivos(grupo, limite = 10) {
  const data = load()[grupo] || {};
  return Object.entries(data)
    .filter(([jid]) => jid !== "_ids")
    .map(([jid, info]) => ({ jid, ...info }))
    .sort((a, b) => b.mensagens - a.mensagens)
    .slice(0, limite);
}
