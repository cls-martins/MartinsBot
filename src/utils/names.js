/*
Guarda o nome de perfil de quem fala nos grupos, pra telas como o
painel mostrarem nome em vez de lid.
*/

import fs from "node:fs";
import path from "node:path";
import { DATABASE_DIR } from "../config.js";

const FILE = path.join(DATABASE_DIR, "names.json");
let cache = null;

function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    cache = {};
  }
  return cache;
}

export function rememberName(jid, name) {
  if (!jid || !name) return;
  const data = load();
  const key = String(jid).split(":")[0];
  if (data[key] === name) return;
  data[key] = name;
  try {
    fs.mkdirSync(DATABASE_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
  } catch {}
}

export function knownName(jid) {
  if (!jid) return null;
  return load()[String(jid).split(":")[0]] || null;
}
