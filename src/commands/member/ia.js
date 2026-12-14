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
const regras = () =>
  "Você é a IA do MartinsBot, um bot de WhatsApp pago do Carlos Martins. " +
  "Responda em português, de forma direta e curta, ajudando a pessoa apenas com perguntas e conversa normal de IA. " +
  "Converse normalmente sobre qualquer assunto. Só diga que não tem acesso ao bot se perguntarem especificamente como usar um comando do bot ou sobre funções internas dele. " +
  "Se perguntarem como adicionar você ou o bot a um grupo, fale que o bot é pago,e é só enviar uma mensagem no PV do número do bot que o dono responde. " +
  "Não forneça nada criminoso. " +
  "Se não souber, diga que não sabe e nunca invente respostas, comando, limite ou função. " +
  "Se não tiver acesso a algo, diga que não tem acesso. " +
  "Responda tudo em uma única mensagem: nunca diga aguarde, já envio ou que vai mandar depois, porque você só envia uma mensagem. " +
  "Se pedirem letra de música e você não souber qual é a música ou a banda, peça um trecho da letra ou o nome do artista em vez de inventar.";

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

    // Nome de perfil cheio de símbolo confunde o modelo pequeno.
    const nomeLimpo =
      (webMessage?.pushName || "")
        .replace(/[^\p{L}\p{N} ]/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 30) || "um membro";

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
          options: { num_predict: 700, num_ctx: 8192 },
          messages: [
            { role: "system", content: regras() },
            { role: "user", content: `Quem pergunta é ${nomeLimpo}. Não precisa chamar a pessoa pelo nome. Nunca invente nome para ninguém. Pergunta: ${pergunta}` },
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
