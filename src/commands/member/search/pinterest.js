/*
Busca fotos no Pinterest e manda em carrossel.
O Pinterest bloqueia busca sem login, então a busca vai por
buscador de imagens filtrando só pin do Pinterest (pinimg), sem
precisar de conta nem cookie pra renovar.
*/

import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";

const HEADERS = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" };

async function buscarPinterest(termo) {
  // Sem login e sem cookie pra renovar: busca de imagens do Brave
  // filtrando só pin do Pinterest. Se falhar, cai pro DuckDuckGo.
  const viaBrave = await fetch(
    `https://search.brave.com/images?q=${encodeURIComponent(`site:pinterest.com ${termo}`)}`,
    { headers: HEADERS },
  )
    .then((r) => r.text())
    .then((html) =>
      [...html.matchAll(/https:\/\/i\.pinimg\.com\/[0-9a-z]+\/[a-f0-9/]+\.(?:jpg|png)/g)].map(
        (m) => m[0],
      ),
    )
    .catch(() => []);

  const urls = viaBrave.length ? viaBrave : await buscarDuckDuckGo(termo);

  return [...new Set(
    urls.map((url) =>
      url.replace(/\/(originals|474x|236x)\//, "/736x/").split("?")[0],
    ),
  )].slice(0, 30);
}

async function buscarDuckDuckGo(termo) {
  const query = `site:pinterest.com ${termo}`;
  const pagina = await fetch(
    `https://duckduckgo.com/?q=${encodeURIComponent(query)}&iax=images&ia=images`,
    { headers: HEADERS },
  ).then((r) => r.text());
  const vqd = pagina.match(/vqd=["']([^"']+)/)?.[1];
  if (!vqd) return [];

  const params = new URLSearchParams({
    l: "pt-br",
    o: "json",
    q: query,
    vqd,
    f: ",,,",
    p: "1",
  });
  const dados = await fetch(`https://duckduckgo.com/i.js?${params}`, {
    headers: { ...HEADERS, Referer: "https://duckduckgo.com/" },
  }).then((r) => r.json());

  return (dados.results || [])
    .map((r) => r.image)
    .filter((url) => url?.includes("i.pinimg.com"));
}

export default {
  name: "pinterest",
  description: "Busca fotos no Pinterest e manda em carrossel.",
  commands: ["pinterest", "pin"],
  usage: `${PREFIX}pinterest termo`,
  handle: async ({ fullArgs, socket, remoteJid, sendWaitReact, sendSuccessReact }) => {
    const termo = fullArgs?.trim();
    if (!termo) {
      throw new InvalidParameterError(
        `Escreva o que quer buscar. Exemplo: ${PREFIX}pinterest gato fofo`,
      );
    }

    await sendWaitReact();
    const fotos = await buscarPinterest(termo).catch(() => []);
    if (!fotos.length) {
      throw new WarningError(
        `Não achei foto no Pinterest pra "${termo}". Tenta outro termo.`,
      );
    }

    // Confere cada foto antes: uma com 403 derrubaria o carrossel inteiro.
    const validas = [];
    for (const url of fotos) {
      if (validas.length >= 10) break;
      const ok = await fetch(url, { headers: HEADERS })
        .then((r) => r.ok)
        .catch(() => false);
      if (ok) validas.push(url);
    }
    if (!validas.length) {
      throw new WarningError(
        `Não consegui baixar as fotos do Pinterest pra "${termo}". Tenta de novo.`,
      );
    }

    await socket.sendMessage(remoteJid, {
      text: `📌 Pinterest: ${termo}`,
      footer: "Deslize para ver as fotos →",
      cards: validas.map((url, i) => ({
        title: termo,
        image: { url },
        caption: `Foto ${i + 1} de ${validas.length}`,
      })),
      viewOnce: true,
    });
    await sendSuccessReact();
  },
};
