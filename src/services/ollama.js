/*
Sobe o Ollama em segundo plano, sem precisar deixar o aplicativo aberto.
Quem processa a IA continua sendo o próprio PC, só que escondido:
o bot chama "ollama serve" sem janela quando liga e quando o !ia precisa.
*/

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OLLAMA_BASE = "http://127.0.0.1:11434";

let processo = null;
let subindo = null;

async function ollamaResponde() {
  try {
    const controle = new AbortController();
    const limite = setTimeout(() => controle.abort(), 1500);
    const retorno = await fetch(`${OLLAMA_BASE}/api/version`, {
      signal: controle.signal,
    });
    clearTimeout(limite);
    return retorno.ok;
  } catch {
    return false;
  }
}

function candidatos() {
  const lista = ["ollama"];
  if (process.platform === "win32") {
    if (process.env.LOCALAPPDATA) {
      lista.push(
        path.join(process.env.LOCALAPPDATA, "Programs", "Ollama", "ollama.exe"),
      );
    }
    if (process.env.ProgramFiles) {
      lista.push(path.join(process.env.ProgramFiles, "Ollama", "ollama.exe"));
    }
  }
  return lista.filter(
    (candidato) => candidato === "ollama" || fs.existsSync(candidato),
  );
}

function tentarSubir(comando) {
  return new Promise((resolve) => {
    let filho;
    try {
      filho = spawn(comando, ["serve"], {
        stdio: "ignore",
        windowsHide: true,
      });
    } catch {
      return resolve(false);
    }

    let decidiu = false;
    const decidir = (valor) => {
      if (decidiu) return;
      decidiu = true;
      resolve(valor);
    };

    filho.on("error", () => decidir(false));
    filho.on("spawn", () => {
      processo = filho;
      filho.unref();
      // Fecha junto com o bot, pra não ficar processo escondido pra sempre.
      process.once("exit", () => {
        try {
          filho.kill();
        } catch {}
      });
      decidir(true);
    });
  });
}

async function subir() {
  if (await ollamaResponde()) return true;

  for (const comando of candidatos()) {
    if (!(await tentarSubir(comando))) continue;

    // Espera o servidor responder, até uns 20 segundos.
    for (let tentativa = 0; tentativa < 40; tentativa++) {
      if (await ollamaResponde()) return true;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  return ollamaResponde();
}

export async function ensureOllamaRunning() {
  if (await ollamaResponde()) return true;
  if (!subindo) {
    subindo = subir().finally(() => {
      subindo = null;
    });
  }
  return subindo;
}
