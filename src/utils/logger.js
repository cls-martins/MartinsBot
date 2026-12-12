/**
 * Logs do powershell/termux
 *
 * Aqui estão funções para registrar mensagens de log com diferentes níveis de severidade, como informações, sucesso, erro e aviso. Além disso, há uma função para exibir um banner estilizado com a versão do bot.
 * Os logs são exibidos no console com cores diferentes para facilitar a identificação.
 * Cada função de log recebe uma mensagem como argumento e a exibe no console com o prefixo correspondente ao nível de severidade.
 * O bannerLog exibe um banner estilizado com a versão do bot, utilizando cores e caracteres especiais para criar um efeito visual.
 * A função installConsoleNoiseFilter é usada para filtrar mensagens de log desnecessárias do console, como avisos sobre sessões criptografadas antigas.
 *
 */
import pkg from "../../package.json" with { type: "json" };

let consoleNoiseFilterInstalled = false;

export function installConsoleNoiseFilter() {
  if (consoleNoiseFilterInstalled) {
    return;
  }

  const originalConsoleInfo = console.info.bind(console);

  console.info = (...args) => {
    if (args[0] === "Closing session:") {
      warningLog(
        "O WhatsApp fechou uma sessão criptografada antiga para renovar as chaves. Isso é um aviso normal da conexão e não indica erro no bot.",
      );
      return;
    }

    if (args[0] === "Removing old closed session:") {
      warningLog(
        "O WhatsApp removeu uma sessão criptografada antiga já fechada. Isso é limpeza normal do histórico de chaves e não indica erro no bot.",
      );
      return;
    }

    originalConsoleInfo(...args);
  };

  consoleNoiseFilterInstalled = true;
}

export function sayLog(message) {
  console.log("\x1b[36m[MARTINS BOT | FALOU]\x1b[0m", message);
}

export function inputLog(message) {
  console.log("\x1b[30m[MARTINS BOT | INPUT]\x1b[0m", message);
}

export function infoLog(message) {
  console.log("\x1b[34m[MARTINS BOT | INFORMAÇÃO]\x1b[0m", message);
}

export function successLog(message) {
  console.log("\x1b[32m[MARTINS BOT | SUCESSO]\x1b[0m", message);
}

export function errorLog(message) {
  console.log("\x1b[31m[MARTINS BOT | ERRO]\x1b[0m", message);
}

export function warningLog(message) {
  console.log("\x1b[33m[MARTINS BOT | CUIDADO]\x1b[0m", message);
}

export function bannerLog() {
  const red = "\x1b[31m";
  const reset = "\x1b[0m";

const px = (r, g, b) => `\x1b[48;2;${r};${g};${b}m \x1b[0m`;

const bg = px(14, 14, 18);
const borda = px(80, 22, 28);
const vTopo = px(255, 72, 72);
const vMeio = px(220, 32, 40);
const vBase = px(158, 18, 26);

// 6 linhas de altura x 47 colunas exatas (MARTINS + espaço + BOT)
const letras = [
  "M...M..AAA..RRRR..TTTTT.IIIII.N...N..SSSS...BBBB...OOO..TTTTT",
  "MM.MM.A...A.R...R...T.....I...NN..N.S.......B...B.O...O...T..",
  "M.M.M.AAAAA.RRRR....T.....I...N.N.N..SSS....BBBB..O...O...T..",
  "M...M.A...A.R..R....T.....I...N..NN.....S...B...B.O...O...T..",
  "M...M.A...A.R...R...T.....I...N...N.S...S...B...B.O...O...T..",
  "M...M.A...A.R...R...T...IIIII.N...N..SSSS...BBBB...OOO....T..",
];

const larguraInterna = letras[0].length + 2;
const linhaBorda = "  " + borda.repeat(larguraInterna + 2);
const linhaVazia = "  " + borda + bg.repeat(larguraInterna) + borda;

const corpo = letras.map((linha, idx) => {
  const cor = idx <= 1 ? vTopo : idx <= 3 ? vMeio : vBase;
  const pixels = [...linha].map((ch) => (ch === "." ? bg : cor)).join("");
  return "  " + borda + bg + pixels + bg + borda;
});

const banner = [linhaBorda, linhaVazia, ...corpo, linhaVazia, linhaBorda].join("\n");

console.log("\n" + banner + "\n");
console.log(`  ${red}🤖 Versão: ${reset}${pkg.version}\n`);
}

/**
 * Largura do terminal atual (80 quando não há TTY).
 */
export function getTerminalWidth() {
  return process.stdout.columns || 80;
}
