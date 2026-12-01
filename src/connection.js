/**
 * Inicialização e conexão do ShanksBot.
 */

import makeWASocket, {
  DisconnectReason,
  fetchLatestWaWebVersion,
  isJidBroadcast,
  isJidNewsletter,
  isJidStatusBroadcast,
  useMultiFileAuthState,
} from "baileys";

import NodeCache from "node-cache";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pino from "pino";

import { PREFIX, TEMP_DIR } from "./config.js";
import { load } from "./loader.js";
import { badMacHandler } from "./utils/badMacHandler.js";
import { onlyNumbers, question } from "./utils/index.js";

import {
  bannerLog,
  errorLog,
  infoLog,
  successLog,
  warningLog,
} from "./utils/logger.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

const logger = pino(
  {
    timestamp: () => `,"time":"${new Date().toJSON()}"`,
  },
  pino.destination(path.join(TEMP_DIR, "wa-logs.txt")),
);

logger.level = "error";

const msgRetryCounterCache = new NodeCache();

let isReconnecting = false;
let isRequestingPairingCode = false;

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

function formatPairingCode(code) {
  if (!code) return code;

  return code.match(/.{1,4}/g)?.join("-") || code;
}

function clearScreenWithBanner() {
  console.clear();
  bannerLog();
}

function printDisconnectDetails(error) {
  console.log("\n========== DETALHES DA DESCONEXÃO ==========");

  console.log("Erro:", error?.message || "Não informado");

  console.log(
    "Status:",
    error?.output?.statusCode || "Não informado",
  );

  console.log(
    "Dados:",
    error?.output?.payload || "Não informado",
  );

  console.log(
    "Stack:",
    error?.stack || "Não disponível",
  );

  console.log("============================================\n");
}

export async function connect() {
  const baileysFolder = path.resolve(
    __dirname,
    "..",
    "assets",
    "auth",
    "baileys",
  );

  const { state, saveCreds } =
    await useMultiFileAuthState(baileysFolder);

  // Consulta a versão atual do WhatsApp Web.
  const {
    version,
    isLatest,
    error: versionError,
  } = await fetchLatestWaWebVersion();

  if (isLatest) {
    successLog(
      `Versão do WhatsApp Web: ${version.join(".")}`,
    );
  } else {
    warningLog(
      `Não foi possível consultar a versão atual: ${
        versionError?.message || "erro desconhecido"
      }`,
    );

    warningLog(
      `Utilizando versão disponível: ${version.join(".")}`,
    );
  }

  // Criação do socket.
  const socket = makeWASocket({
    version,
    logger,
    auth: state,

    defaultQueryTimeoutMs: undefined,
    retryRequestDelayMs: 5000,

    shouldIgnoreJid: (jid) =>
      isJidBroadcast(jid) ||
      isJidStatusBroadcast(jid) ||
      isJidNewsletter(jid),

    connectTimeoutMs: 20_000,
    keepAliveIntervalMs: 30_000,
    maxMsgRetryCount: 5,

    // Mantém a configuração original do Shanks.
    markOnlineOnConnect: false,

    syncFullHistory: false,
    emitOwnEvents: false,
    msgRetryCounterCache,
    shouldSyncHistoryMessage: () => false,
  });

  // Diagnóstico do WebSocket.
  socket.ws.on("open", () => {
    console.log(
      "\n[WEBSOCKET OPEN] Conexão WebSocket aberta.",
    );
  });

  socket.ws.on("error", (error) => {
    console.log("\n[WEBSOCKET ERROR]");
    console.log("Mensagem:", error?.message);
    console.log("Código:", error?.code);
    console.log("Stack:", error?.stack);
  });

  socket.ws.on("close", (code, reason) => {
    console.log("\n[WEBSOCKET CLOSE]");
    console.log("Código:", code);
    console.log(
      "Motivo:",
      reason?.toString() || "Não informado",
    );
  });

  // Salva as credenciais.
  socket.ev.on("creds.update", saveCreds);

  /*
   * SOLICITAÇÃO DO NÚMERO E CÓDIGO
   */

  if (!state.creds.registered) {
    clearScreenWithBanner();

    console.log(
      'Informe o número do bot (SP/RJ exigem 9º dígito).\n' +
      'Exemplo: "+5511912345678", demais estados: "+554112345678":',
    );

    const input = await question("Número: ");
    const phoneNumber = onlyNumbers(input);

    if (!phoneNumber || phoneNumber.length < 10) {
      errorLog("Número de telefone inválido!");
      process.exit(1);
    }

    try {
      isRequestingPairingCode = true;

      infoLog("Solicitando código de pareamento...");

      /*
       * IMPORTANTE:
       *
       * Não usar waitForSocketOpen() aqui.
       * O Takeshi main chama requestPairingCode()
       * diretamente após receber o número.
       */

      const code = await socket.requestPairingCode(phoneNumber);

      console.log(
        `\nCódigo de pareamento: ${formatPairingCode(code)}\n`,
      );

      successLog(
        "Código recebido do Baileys. Insira-o em Dispositivos conectados no WhatsApp.",
      );
    } catch (error) {
      errorLog(
        `Falha ao solicitar código: ${
          error?.message || error
        }`,
      );

      printDisconnectDetails(error);

      warningLog(
        "Não foi possível solicitar o código de pareamento.",
      );
    } finally {
      isRequestingPairingCode = false;
    }
  }

  /*
   * EVENTOS DE CONEXÃO
   */

  socket.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect } = update;

    if (connection === "close") {
      const error = lastDisconnect?.error;
      const statusCode = error?.output?.statusCode;

      errorLog("Conexão encerrada!");

      printDisconnectDetails(error);

      // Tratamento de Bad MAC.
      if (
        error?.message?.includes("Bad MAC") ||
        error?.toString()?.includes("Bad MAC")
      ) {
        errorLog("Bad MAC detectado.");

        if (
          badMacHandler.handleError(
            error,
            "connection.update",
          )
        ) {
          if (badMacHandler.hasReachedLimit()) {
            warningLog(
              "Limite de erros Bad MAC atingido. Limpando arquivos problemáticos...",
            );

            badMacHandler.clearProblematicSessionFiles();
            badMacHandler.resetErrorCount();
          }
        }
      }

      // Não reconectar automaticamente após logout.
      if (statusCode === DisconnectReason.loggedOut) {
        errorLog(
          "WhatsApp desconectado permanentemente. Verifique a sessão.",
        );
        return;
      }

      switch (statusCode) {
        case DisconnectReason.badSession:
          warningLog("Sessão inválida!");
          break;

        case DisconnectReason.connectionClosed:
          warningLog("Conexão fechada!");
          break;

        case DisconnectReason.connectionLost:
          warningLog("Conexão perdida!");
          break;

        case DisconnectReason.connectionReplaced:
          warningLog("Conexão substituída!");
          break;

        case DisconnectReason.multideviceMismatch:
          warningLog("Dispositivo incompatível!");
          break;

        case DisconnectReason.forbidden:
          warningLog("Conexão proibida!");
          break;

        case DisconnectReason.restartRequired:
          infoLog("WhatsApp solicitou reinicialização.");
          break;

        case DisconnectReason.unavailableService:
          warningLog("Serviço indisponível!");
          break;
      }

      /*
       * Se a conexão cair durante o primeiro pareamento,
       * não inicia outra solicitação de número em paralelo.
       */
      if (isRequestingPairingCode) {
        warningLog(
          "Conexão encerrada durante a solicitação do código. Reinicie o bot após verificar o erro.",
        );
        return;
      }

      // Evita reconexões simultâneas.
      if (!isReconnecting) {
        isReconnecting = true;

        try {
          await sleep(3000);

          infoLog("Tentando reconectar...");

          const newSocket = await connect();

          load(newSocket);
        } catch (reconnectError) {
          errorLog(
            `Erro durante a reconexão: ${
              reconnectError?.message || reconnectError
            }`,
          );
        } finally {
          isReconnecting = false;
        }
      }

      return;
    }

    // Conexão estabelecida.
    if (connection === "open") {
      isReconnecting = false;

      clearScreenWithBanner();

      successLog("Bot iniciado com sucesso!");
      successLog("Conectado ao WhatsApp!");

      infoLog(
        "Versão do WhatsApp Web: " + version.join("."),
      );

      successLog(
        `Estou pronto para uso!\n` +
        `Verifique o prefixo digitando "prefixo" no WhatsApp.\n` +
        `Prefixo atual: ${PREFIX}`,
      );

      badMacHandler.resetErrorCount();

      return;
    }

    if (connection === "connecting") {
      infoLog("Conectando ao WhatsApp...");
    }
  });

  return socket;
}
