/*
Lista negra por grupo: quem está nela é removido ao entrar e não
consegue voltar enquanto estiver na lista.
*/

import fs from "node:fs";
import path from "node:path";
import { DATABASE_DIR } from "../config.js";

const FILE = path.join(DATABASE_DIR, "blacklist.json");

function load() {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return {};
  }
}

function save(data) {
  fs.mkdirSync(DATABASE_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
}

const key = (jid) => String(jid || "").split(":")[0];

export function getBlacklist(groupJid) {
  return load()[groupJid] || [];
}

export function isBlacklisted(groupJid, jid) {
  const numero = key(jid).replace(/[^0-9]/g, "");
  return getBlacklist(groupJid).some(
    (item) => item.replace(/[^0-9]/g, "") === numero,
  );
}

export function addBlacklist(groupJid, jid) {
  const data = load();
  data[groupJid] = data[groupJid] || [];
  if (!isBlacklisted(groupJid, jid)) data[groupJid].push(key(jid));
  save(data);
}

export function removeBlacklist(groupJid, jid) {
  const data = load();
  const numero = key(jid).replace(/[^0-9]/g, "");
  data[groupJid] = (data[groupJid] || []).filter(
    (item) => item.replace(/[^0-9]/g, "") !== numero,
  );
  save(data);
}
