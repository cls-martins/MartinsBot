/**
 * Script de inicialização do bot.
 *
 * Sobe um socket da Baileys 7.2 e deixa a reconexão trivial com a própria
 * biblioteca. A sessão fica no SQLite do Node, em assets/auth/baileys/.
 *
 */
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  migrateAuthState,
  useMultiFileAuthState,
  useSqliteAuthState,
} from "baileys";
import boxen from "boxen";
import chalk from "chalk";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pino from "pino";
import { PREFIX, TEMP_DIR } from "./config.js";
import { load } from "./loader.js";
import { attachSendHelpers } from "./services/wa.js";
import { onlyNumbers, question } from "./utils/index.js";
import {
  bannerLog,
  errorLog,
  getTerminalWidth,
  successLog,
  warningLog,
} from "./utils/logger.js";
import { openNodeSqlite } from "./utils/nodeSqliteAuth.js";
import { installPresenceRefresh } from "./utils/presenceRefresh.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

const logger = pino(
  { timestamp: () => `,"time":"${new Date().toJSON()}"` },
  pino.destination(path.join(TEMP_DIR, "wa-logs.txt")),
);

logger.level = "error";

const FATAL_DISCONNECT_REASONS = new Set([
  DisconnectReason.loggedOut,
  DisconnectReason.forbidden,
  DisconnectReason.connectionReplaced,
  DisconnectReason.multideviceMismatch,
]);

function formatPairingCode(code) {
  if (!code) return code;

  return code?.match(/.{1,4}/g)?.join("-") || code;
}

function clearScreenWithBanner() {
  console.clear();
  bannerLog();
}

function pairingBoxWidth() {
  return Math.max(28, Math.min(getTerminalWidth() - 4, 64));
}

function disconnectStatusCode(error) {
  return error?.output?.statusCode ?? error?.data?.statusCode;
}

async function createAuthState() {
  const authFolder = path.resolve(__dirname, "..", "assets", "auth", "baileys");

  if (!fs.existsSync(authFolder)) {
    fs.mkdirSync(authFolder, { recursive: true });
  }

  const dbPath = path.join(authFolder, "state.sqlite");
  const auth = await useSqliteAuthState({
    dbPath,
    database: openNodeSqlite(dbPath),
  });

  const legacyCreds = path.join(authFolder, "creds.json");

  if (fs.existsSync(legacyCreds) && !auth.state.creds.registered) {
    const fileAuth = await useMultiFileAuthState(authFolder);
    await migrateAuthState({ from: fileAuth.state, to: auth.state });
    await auth.saveCreds();
    successLog("Sessão antiga em arquivos migrada para o SQLite.");
  }

  return auth;
}

async function askPhoneNumber() {
  clearScreenWithBanner();
  console.log(
    boxen(
      `${chalk.white.bold("Informe o número do bot")}\n${chalk.gray("(SP/RJ exigem 9º dígito)")}\n\n${chalk.gray("Exemplo:")} ${chalk.blue("+5511912345678")}\n${chalk.gray("Demais estados:")} ${chalk.blue("+554112345678")}`,
      {
        padding: 1,
        margin: { bottom: 1 },
        borderStyle: "round",
        borderColor: "blue",
        title: "📱 Pareamento",
        titleAlignment: "center",
        width: pairingBoxWidth(),
      },
    ),
  );

  const phoneNumber = await question(chalk.blue.bold("Número: "));

  if (!phoneNumber) {
    errorLog(
      'Número de telefone inválido! Tente novamente com o comando "npm start".',
    );
    process.exit(1);
  }

  return onlyNumbers(phoneNumber);
}

let reconnectAttempts = 0;

export async function connect(numeroPareamento = null) {
  const auth = await createAuthState();
  const { version } = await fetchLatestBaileysVersion();
  const registered = Boolean(auth.state.creds.registered);
  const phoneNumber = registered ? null : numeroPareamento || (await askPhoneNumber());

  const socket = attachSendHelpers(
    makeWASocket({
      auth: auth.state,
      version,
      // WhatsApp não entrega visualização única para aparelho Web, só para Android.
      // Mas o código de pareamento como Android leva bad-request: pareia como Web
      // e loga como Android a partir do próximo start.
      browser: registered ? Browsers.android("Chrome") : Browsers.macOS("Chrome"),
      logger,
      autoConnect: false,
      emitOwnEvents: false,
      markOnlineOnConnect: false,
      // Histórico ligado pra contagem do !ativos enxergar as
      // mensagens antigas dos grupos.
      syncFullHistory: true,
      shouldSyncHistoryMessage: () => true,
    }),
  );

  socket.ev.on("creds.update", auth.saveCreds);
  installPresenceRefresh(socket, logger);

  let pairingRequested = false;

  socket.ev.on("connection.update", async (update) => {
    if (update.qr && phoneNumber && !pairingRequested) {
      pairingRequested = true;

      try {
        const code = await socket.requestPairingCode(phoneNumber);

        console.log(
          boxen(
            `${chalk.gray("Digite este código em")}\n${chalk.white("WhatsApp → Aparelhos conectados → Conectar com número de telefone")}\n\n${chalk.yellow.bold(formatPairingCode(code))}`,
            {
              padding: 1,
              margin: { top: 1, bottom: 1 },
              borderStyle: "round",
              borderColor: "yellow",
              title: "🔑 Código de pareamento",
              titleAlignment: "center",
              textAlignment: "center",
              width: pairingBoxWidth(),
            },
          ),
        );
      } catch (error) {
        pairingRequested = false;
        errorLog(`Falha ao solicitar código de pareamento: ${error.message}`);
      }

      return;
    }

    if (update.connection === "open") {
      reconnectAttempts = 0;
      clearScreenWithBanner();
      successLog("✅ Bot iniciado com sucesso!");
      successLog("Fui conectado com sucesso!");
      successLog(
        `✅ Estou pronto para uso!
Verifique o prefixo, digitando a palavra "prefixo" no WhatsApp.
O prefixo padrão definido no config.js é ${PREFIX}`,
      );
      return;
    }

    if (update.connection !== "close") {
      return;
    }

    const statusCode = disconnectStatusCode(update.lastDisconnect?.error);

    if (FATAL_DISCONNECT_REASONS.has(statusCode)) {
      errorLog(
        `Desconexão fatal (${statusCode}). Não vou tentar reconectar automaticamente.`,
      );
      return;
    }

    // Queda comum (restartRequired, timeout, rede): reconecta sozinho.
    // Sem isso o processo fica vivo mas o bot morto até reiniciar na mão.
    reconnectAttempts += 1;
    const waitMs = Math.min(30000, 3000 * reconnectAttempts);
    warningLog(
      `Conexão caiu (${statusCode ?? "sem código"}). Reconectando em ${Math.round(waitMs / 1000)}s (tentativa ${reconnectAttempts})...`,
    );
    // Não chama socket.destroy(): a conexão já caiu e fechar de
    // novo lança "Socket destroyed" por dentro da Baileys.
    setTimeout(() => {
      connect(phoneNumber).catch((error) =>
        errorLog(`Falha ao reconectar: ${error.message}`),
      );
    }, waitMs);
  });

  load(socket);
  await socket.connect();

  return socket;
}
