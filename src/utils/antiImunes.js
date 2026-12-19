/*
Membros imunes aos anti-* do grupo: quem está aqui pode divulgar
link, catálogo, pagamento etc. sem ser apagado nem banido pelos
anti-link, anti-catálogo e demais restrições automáticas.
*/

import fs from "node:fs";
import path from "node:path";

const ARQUIVO = path.resolve(process.cwd(), "database", "anti-imunes.json");

function ler() {
  try {
    return JSON.parse(fs.readFileSync(ARQUIVO, "utf8"));
  } catch {
    return {};
  }
}

function salvar(dados) {
  fs.mkdirSync(path.dirname(ARQUIVO), { recursive: true });
  fs.writeFileSync(ARQUIVO, JSON.stringify(dados, null, 2));
}

const numero = (jid) => String(jid || "").replace(/[^0-9]/g, "");

export function getAntiImunes(remoteJid) {
  return ler()[remoteJid] || [];
}

export function isAntiImune(remoteJid, userLid) {
  if (!remoteJid || !userLid) return false;
  return getAntiImunes(remoteJid).some(
    (jid) => numero(jid) === numero(userLid),
  );
}

export function addAntiImune(remoteJid, userLid) {
  const dados = ler();
  dados[remoteJid] = dados[remoteJid] || [];
  if (!dados[remoteJid].some((jid) => numero(jid) === numero(userLid))) {
    dados[remoteJid].push(userLid);
    salvar(dados);
  }
}

export function removeAntiImune(remoteJid, userLid) {
  const dados = ler();
  dados[remoteJid] = (dados[remoteJid] || []).filter(
    (jid) => numero(jid) !== numero(userLid),
  );
  salvar(dados);
}
