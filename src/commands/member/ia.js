/*
Comando de IA local: conversa com o modelo rodando no Ollama do próprio PC.
Sem API paga e sem limite de token, quem processa é o notebook.
*/

import { PREFIX } from "../../config.js";
import { WarningError } from "../../errors/index.js";

// Endereço do Ollama local e modelo usado
const OLLAMA_URL = "http://127.0.0.1:11434/api/chat";
const MODELO = "llama3.2:3b";

// Regras da IA no grupo
const REGRAS =
  "Você é a IA do MartinsBot, num grupo de WhatsApp. " +
  "Responda em português, de forma direta e curta. " +
  "Não ajude com golpe, crime, invasão ou conteúdo sexual. " +
  "Se não souber, diga que não sabe.";

// Espera mínima entre usos da mesma pessoa, pra não travar o PC
const esperaPorPessoa = new Map();

export default {
  name: "ia",
  description: "Conversa com a IA local do bot, sem custo e sem limite de token",
  commands: ["ia", "gpt", "perguntar"],
  usage: `${PREFIX}ia <pergunta>`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendWaitReact, sendSuccessReact, fullArgs, userLid }) => {
    const pergunta = fullArgs?.trim();

    if (!pergunta) {
      throw new WarningError(
        `Escreve a pergunta na frente do comando.\n\nExemplo: ${PREFIX}ia qual a capital do Japão?`
      );
    }

    const agora = Date.now();
    if (agora - (esperaPorPessoa.get(userLid) || 0) < 10000) {
      throw new WarningError("Espera uns segundos antes de perguntar de novo.");
    }
    esperaPorPessoa.set(userLid, agora);

    await sendWaitReact();

    let resposta;
    try {
      const controle = new AbortController();
      const limite = setTimeout(() => controle.abort(), 300000);

      const retorno = await fetch(OLLAMA_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controle.signal,
        body: JSON.stringify({
          model: MODELO,
          stream: false,
          keep_alive: "30m",
          options: { num_predict: 200 },
          messages: [
            { role: "system", content: REGRAS },
            { role: "user", content: pergunta },
          ],
        }),
      });

      clearTimeout(limite);

      if (!retorno.ok) {
        throw new Error(`Ollama respondeu ${retorno.status}`);
      }

      const dados = await retorno.json();
      resposta = dados?.message?.content?.trim();
    } catch {
      throw new WarningError(
        "A IA local não respondeu. Confere se o Ollama tá aberto no PC do bot."
      );
    }

    if (!resposta) {
      throw new WarningError("A IA não conseguiu responder essa. Tenta de novo.");
    }

    await sendReply(resposta.slice(0, 3500));
    await sendSuccessReact();
  },
};
