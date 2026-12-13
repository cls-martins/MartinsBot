/*
Comando de IA local: conversa com o modelo rodando no Ollama do próprio PC.
Sem API paga e sem limite de token, quem processa é o notebook.
*/

import fs from "node:fs";
import path from "node:path";
import { COMMANDS_DIR, PREFIX } from "../../config.js";
import { WarningError } from "../../errors/index.js";

// Endereço do Ollama local e modelo usado
const OLLAMA_URL = "http://127.0.0.1:11434/api/chat";
const MODELO = "llama3.2:3b";

// Conhecimento do bot: lê os comandos que existem de verdade no repo
function conhecimentoDoBot(pergunta = "") {
  const comandos = [];
  const andar = (pasta) => {
    for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
      const caminho = path.join(pasta, item.name);
      if (item.isDirectory()) andar(caminho);
      else if (item.name.endsWith(".js")) {
        const texto = fs.readFileSync(caminho, "utf8");
        const nome = texto.match(/name:\s*["']([^"']+)["']/)?.[1];
        const descricao = texto.match(/description:\s*["'`]([^"'`]+)["'`]/)?.[1];
        if (nome) comandos.push({ nome, descricao: descricao || "" });
      }
    }
  };
  try { andar(COMMANDS_DIR); } catch {}
  const palavras = pergunta.toLowerCase().split(/\W+/).filter((p) => p.length > 3);
  const relevantes = comandos.filter((c) =>
    palavras.some((p) => c.nome.includes(p) || c.descricao.toLowerCase().includes(p))
  );
  const nomes = comandos.map((c) => PREFIX + c.nome).sort().join(", ");
  const detalhes = relevantes.slice(0, 15).map((c) => `${PREFIX}${c.nome} - ${c.descricao}`).join("\n");
  return nomes + (detalhes ? "\n\nDetalhes dos comandos relacionados:\n" + detalhes : "");
}

// Regras e conhecimento da IA no grupo
const regras = (pergunta) =>
  "Você é a IA do MartinsBot, um bot de WhatsApp que roda no PC do dono, Carlos Martins. " +
  "Responda em português, de forma direta e curta, ajudando a pessoa a usar o bot. " +
  "O prefixo dos comandos é " + PREFIX + " e o comando !info <comando> explica qualquer comando. " +
  "Se perguntarem como adicionar você ou o bot a um grupo, responda que é só enviar uma mensagem no PV do número do bot pedindo para adicionar, que o dono coloca no grupo. " +
  "Não forneça nada criminoso. " +
  "Se não souber, diga que não sabe. Nunca invente comando, limite ou função que não esteja na lista. O bot não tem limite de mensagens por dia. Se não estiver na lista, diga que não existe.\n\n" +
  "Comandos que existem no bot:\n" + conhecimentoDoBot(pergunta);

// Espera mínima entre usos da mesma pessoa, pra não travar o PC
const esperaPorPessoa = new Map();

export default {
  name: "ia",
  description: "Conversa com a IA local do bot, sem custo e sem limite de token",
  commands: ["ia", "qs", "gpt", "perguntar"],
  usage: `${PREFIX}ia <pergunta>`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendWaitReact, sendSuccessReact, fullArgs, userLid, webMessage }) => {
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
          options: { num_predict: 200, num_ctx: 8192 },
          messages: [
            { role: "system", content: regras(pergunta) },
            { role: "user", content: `Quem pergunta é ${webMessage?.pushName || "um membro"} (@${String(userLid).split("@")[0]}). Chame essa pessoa exatamente por esse nome, nunca invente outro nome. Pergunta: ${pergunta}` },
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

    await sendReply(resposta.slice(0, 3500), [userLid]);
    await sendSuccessReact();
  },
};
