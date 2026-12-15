/*
Figurinhas bloqueadas por grupo, identificadas pelo hash do arquivo.
Quem enviar uma figurinha bloqueada tem ela apagada na hora.
*/

import fs from "node:fs";
import path from "node:path";
import { DATABASE_DIR } from "../config.js";

const FILE = path.join(DATABASE_DIR, "blocked-stickers.json");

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

export function stickerHash(sticker) {
  const raw = sticker?.fileSha256;
  if (!raw) return null;
  return Buffer.from(raw).toString("hex");
}

export function isStickerBlocked(groupJid, hash) {
  if (!hash) return false;
  return (load()[groupJid] || []).includes(hash);
}

export function blockSticker(groupJid, hash) {
  const data = load();
  data[groupJid] = data[groupJid] || [];
  if (!data[groupJid].includes(hash)) data[groupJid].push(hash);
  save(data);
}

export function unblockSticker(groupJid, hash) {
  const data = load();
  data[groupJid] = (data[groupJid] || []).filter((item) => item !== hash);
  save(data);
}
