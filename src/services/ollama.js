/*
IA local sem aplicativo instalado: o motor fica numa pasta dentro do
próprio bot (ia-local/), baixado uma vez só, e roda escondido a partir
do PowerShell quando o bot liga. Nada é instalado no Windows, não tem
janela nem ícone na bandeja. Se já houver um Ollama respondendo no PC,
usa ele e não baixa nada.
*/

import { spawn, execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const OLLAMA_BASE = "http://127.0.0.1:11434";
const MODELO = "llama3.2:3b";
const PASTA_IA = path.resolve(process.cwd(), "ia-local");
const ZIP_URL =
  "https://github.com/ollama/ollama/releases/latest/download/ollama-windows-amd64.zip";

let processo = null;
let subindo = null;
let avisar = () => {};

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

function acharExe(pasta) {
  if (!fs.existsSync(pasta)) return null;
  for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
    const caminho = path.join(pasta, item.name);
    if (item.isDirectory()) {
      const achado = acharExe(caminho);
      if (achado) return achado;
    } else if (item.name.toLowerCase() === "ollama.exe") {
      return caminho;
    }
  }
  return null;
}

async function baixarMotorPortatil() {
  if (process.platform !== "win32") return null;

  fs.mkdirSync(PASTA_IA, { recursive: true });
  const zipPath = path.join(PASTA_IA, "ollama-portatil.zip");

  avisar(
    "Baixando o motor da IA pra dentro da pasta do bot (uma vez só, ~1,8 GB)...",
  );

  const retorno = await fetch(ZIP_URL);
  if (!retorno.ok || !retorno.body) return null;

  const total = Number(retorno.headers.get("content-length")) || 0;
  let baixado = 0;
  let ultimoAviso = 0;
  const arquivo = fs.createWriteStream(zipPath);

  for await (const pedaco of retorno.body) {
    arquivo.write(pedaco);
    baixado += pedaco.length;
    if (total) {
      const porcento = Math.floor((baixado / total) * 100);
      if (porcento >= ultimoAviso + 10) {
        ultimoAviso = porcento;
        avisar(`Motor da IA: ${porcento}% baixado...`);
      }
    }
  }
  await new Promise((resolve) => arquivo.end(resolve));

  avisar("Extraindo o motor da IA...");
  try {
    await execFileAsync(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        `Expand-Archive -LiteralPath '${zipPath}' -DestinationPath '${PASTA_IA}' -Force`,
      ],
      { windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
    );
  } catch (erro) {
    avisar(`Falha ao extrair o motor da IA: ${erro.message}`);
    return null;
  }
  fs.rmSync(zipPath, { force: true });

  return acharExe(PASTA_IA);
}

function candidatos() {
  const lista = [];
  const portatil = acharExe(PASTA_IA);
  if (portatil) lista.push(portatil);
  lista.push("ollama");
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
        env: comando.startsWith(PASTA_IA)
          ? {
              ...process.env,
              // Motor portátil: modelos ficam dentro da pasta do bot também.
              OLLAMA_MODELS: path.join(PASTA_IA, "models"),
            }
          : process.env,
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
      process.once("exit", () => {
        try {
          filho.kill();
        } catch {}
      });
      decidir(true);
    });
  });
}

async function garantirModelo() {
  try {
    const retorno = await fetch(`${OLLAMA_BASE}/api/tags`);
    const dados = await retorno.json();
    const tem = (dados.models || []).some((m) =>
      String(m.name || "").startsWith(MODELO),
    );
    if (tem) return true;

    avisar(`Baixando o modelo da IA (${MODELO}, uma vez só, ~2 GB)...`);
    const pull = await fetch(`${OLLAMA_BASE}/api/pull`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODELO, stream: true }),
    });
    if (!pull.ok || !pull.body) return false;

    let ultimoAviso = 0;
    let resto = "";
    for await (const pedaco of pull.body) {
      resto += Buffer.from(pedaco).toString("utf8");
      const linhas = resto.split("\n");
      resto = linhas.pop();
      for (const linha of linhas) {
        try {
          const evento = JSON.parse(linha);
          if (evento.total && evento.completed) {
            const porcento = Math.floor((evento.completed / evento.total) * 100);
            if (porcento >= ultimoAviso + 10) {
              ultimoAviso = porcento;
              avisar(`Modelo da IA: ${porcento}% baixado...`);
            }
          }
        } catch {}
      }
    }
    return true;
  } catch {
    return false;
  }
}

async function subir() {
  if (!(await ollamaResponde())) {
    let subiu = false;
    for (const comando of candidatos()) {
      if (!(await tentarSubir(comando))) continue;
      for (let tentativa = 0; tentativa < 40; tentativa++) {
        if (await ollamaResponde()) {
          subiu = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      if (subiu) break;
    }

    if (!subiu) {
      // Sem aplicativo instalado e sem motor na pasta: baixa o portátil.
      const portatil = await baixarMotorPortatil().catch((erro) => {
        avisar(`Falha ao baixar o motor da IA: ${erro.message}`);
        return null;
      });
      if (!portatil || !(await tentarSubir(portatil))) return false;
      for (let tentativa = 0; tentativa < 60; tentativa++) {
        if (await ollamaResponde()) break;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      if (!(await ollamaResponde())) return false;
    }
  }

  await garantirModelo();
  return true;
}

export async function ensureOllamaRunning(log) {
  if (typeof log === "function") avisar = log;
  if (!subindo) {
    subindo = subir()
      .catch(() => false)
      .finally(() => {
        subindo = null;
      });
  }
  return subindo;
}
