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
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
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
let ultimoErroMotor = "";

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

async function extrairMotor(zipPath) {
  avisar("Extraindo o motor da IA...");
  // O tar que já vem no Windows extrai zip grande bem mais rápido e
  // confiável que o Expand-Archive. Se ele falhar, tenta o PowerShell.
  try {
    await execFileAsync("tar", ["-xf", zipPath, "-C", PASTA_IA], {
      windowsHide: true,
      maxBuffer: 16 * 1024 * 1024,
    });
    return true;
  } catch (erroTar) {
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
      return true;
    } catch (erroPs) {
      const detalhe = String(erroPs.stderr || erroTar.stderr || erroPs.message)
        .trim()
        .slice(-500);
      avisar(`Falha ao extrair o motor da IA: ${detalhe}`);
      return false;
    }
  }
}

async function baixarMotorPortatil() {
  if (process.platform !== "win32") return null;

  fs.mkdirSync(PASTA_IA, { recursive: true });
  const zipPath = path.join(PASTA_IA, "ollama-portatil.zip");

  // Já extraído numa tentativa anterior: não baixa nada de novo.
  const jaExtraido = acharExe(PASTA_IA);
  if (jaExtraido) return jaExtraido;

  // Tamanho total do zip, pra saber se o que já tá na pasta serve.
  let total = 0;
  try {
    const cabeca = await fetch(ZIP_URL, { method: "HEAD" });
    total = Number(cabeca.headers.get("content-length")) || 0;
  } catch {}

  let jaBaixado = fs.existsSync(zipPath) ? fs.statSync(zipPath).size : 0;
  if (total && jaBaixado > total) jaBaixado = 0; // zip de outra versão/lixo

  if (!(total && jaBaixado === total)) {
    avisar(
      jaBaixado
        ? "Continuando o download do motor da IA de onde parou..."
        : "Baixando o motor da IA pra dentro da pasta do bot (uma vez só, ~1,8 GB)...",
    );

    const retorno = await fetch(
      ZIP_URL,
      jaBaixado ? { headers: { Range: `bytes=${jaBaixado}-` } } : undefined,
    );
    if (!retorno.ok || !retorno.body) return null;

    // 206 = servidor aceitou continuar; 200 = mandou do zero, recomeça o arquivo.
    const continuando = jaBaixado > 0 && retorno.status === 206;
    if (!total) {
      total =
        (Number(retorno.headers.get("content-length")) || 0) +
        (continuando ? jaBaixado : 0);
    }
    let baixado = continuando ? jaBaixado : 0;
    let ultimoAviso = total ? Math.floor((baixado / total) * 100) : 0;

    const contador = new Transform({
      transform(pedaco, _codificacao, seguir) {
        baixado += pedaco.length;
        if (total) {
          const porcento = Math.floor((baixado / total) * 100);
          if (porcento >= ultimoAviso + 10) {
            ultimoAviso = porcento;
            avisar(`Motor da IA: ${porcento}% baixado...`);
          }
        }
        seguir(null, pedaco);
      },
    });

    // pipeline respeita o ritmo do disco: sem isso o download inteiro
    // pode ficar acumulado na memória esperando gravar.
    await pipeline(
      Readable.fromWeb(retorno.body),
      contador,
      fs.createWriteStream(zipPath, { flags: continuando ? "a" : "w" }),
    );

    const tamanhoFinal = fs.statSync(zipPath).size;
    if (total && tamanhoFinal !== total) {
      avisar(
        "Download do motor da IA ficou incompleto. Na próxima vez que o bot ligar, ele continua de onde parou.",
      );
      return null;
    }
  } else {
    avisar("Motor da IA já baixado, só falta extrair.");
  }

  if (!(await extrairMotor(zipPath))) return null; // zip fica pra retentar sem baixar de novo

  const exe = acharExe(PASTA_IA);
  if (exe) fs.rmSync(zipPath, { force: true });
  return exe;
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
        stdio: ["ignore", "ignore", "pipe"],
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

    // Guarda o motivo se o motor fechar sozinho, pra mostrar no PowerShell
    // em vez de só dizer que a IA ficou indisponível.
    let erroTexto = "";
    filho.stderr?.on("data", (pedaco) => {
      erroTexto = (erroTexto + pedaco.toString()).slice(-500);
    });
    filho.on("exit", (codigo) => {
      if (codigo && erroTexto.trim()) ultimoErroMotor = erroTexto.trim();
      if (processo === filho) processo = null;
    });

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
      if (!(await ollamaResponde())) {
        if (ultimoErroMotor) {
          avisar(`Motor da IA fechou sozinho: ${ultimoErroMotor}`);
        }
        return false;
      }
    }
  }

  if (!(await garantirModelo())) {
    avisar(
      "Motor da IA subiu, mas o modelo não baixou. Confere a internet e usa o !ia de novo que ele tenta outra vez.",
    );
    return false;
  }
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
