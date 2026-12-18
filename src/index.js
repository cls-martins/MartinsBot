/*
Aqui no index.js é onde o bot é iniciado, e onde os eventos são tratados.
O arquivo index.js é o ponto de entrada do bot, onde a conexão com o WhatsApp é estabelecida e os eventos são tratados.
Ele também é responsável por carregar os comandos e as configurações do bot, além de lidar com erros não capturados e promessas rejeitadas não tratadas.
-- O arquivo index.js é o ponto de entrada do bot, onde a conexão com o WhatsApp é estabelecida e os eventos são tratados.
-- Ele também é responsável por carregar os comandos e as configurações do bot, além de lidar com erros não capturados e promessas rejeitadas não tratadas.
*/

import { connect } from "./connection.js";
import { ensureOllamaRunning } from "./services/ollama.js";
import { badMacHandler } from "./utils/badMacHandler.js";
import {
  bannerLog,
  errorLog,
  infoLog,
  installConsoleNoiseFilter,
  warningLog,
} from "./utils/logger.js";

installConsoleNoiseFilter();

process.on("uncaughtException", (error) => {
  if (badMacHandler.handleError(error, "uncaughtException")) {
    return;
  }

  errorLog(`Erro crítico não capturado: ${error.message}`);
  errorLog(error.stack);

  if (
    !error.message.includes("ENOTFOUND") &&
    !error.message.includes("timeout")
  ) {
    process.exit(1);
  }
});

process.on("unhandledRejection", (reason) => {
  if (badMacHandler.handleError(reason, "unhandledRejection")) {
    return;
  }

  errorLog(`Promessa rejeitada não tratada:`, reason);
});

async function startBot() {
  try {
    process.setMaxListeners(1500);

    bannerLog();
    infoLog("Iniciando meus componentes internos...");

    const stats = badMacHandler.getStats();
    if (stats.errorCount > 0) {
      warningLog(
        `BadMacHandler stats: ${stats.errorCount}/${stats.maxRetries} erros`,
      );
    }

    // IA local em segundo plano, sem precisar do aplicativo do Ollama aberto.
    ensureOllamaRunning(infoLog).then((ok) => {
      if (ok) infoLog("IA local pronta (Ollama em segundo plano).");
      else warningLog("IA local indisponível: não consegui baixar/subir o motor da IA.");
    });

    await connect();

    setInterval(() => {
      const currentStats = badMacHandler.getStats();
      if (currentStats.errorCount > 0) {
        warningLog(
          `BadMacHandler stats: ${currentStats.errorCount}/${currentStats.maxRetries} erros`,
        );
      }
    }, 300_000);
  } catch (error) {
    if (badMacHandler.handleError(error, "bot-startup")) {
      warningLog("Erro Bad MAC durante inicialização, tentando novamente...");

      setTimeout(() => {
        startBot();
      }, 5000);
      return;
    }

    errorLog(`Erro ao iniciar o bot: ${error.message}`);
    errorLog(error.stack);
    process.exit(1);
  }
}

startBot();
