/*
Esse arquivo contém a lógica do Jogo da Forca (Individual e Multiplayer) para grupos.
Possui 10 temas com 30 palavras cada (300 palavras no total), normalização de acentos,
boneco ASCII de 6 vidas, ranking salvo em disco (reset de 7 dias) e timeout de 5 min por inatividade.
*/

import fs from "node:fs";
import path from "node:path";
import { TEMP_DIR } from "../config.js";

const DATA_FILE = path.resolve(TEMP_DIR, "forca_state.json");
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000;
export const MAX_LIVES = 6;

export const FORCA_THEMES = [
  {
    id: 1,
    key: "animais",
    name: "Animais",
    words: [
      "CACHORRO", "GATO", "ELEFANTE", "GIRAFA", "TUBARAO",
      "PINGUIM", "CROCODILO", "BORBOLETA", "ORNITORRINCO", "CANGURU",
      "HIPOPOTAMO", "RINOCERONTE", "CAMALEAO", "FLAMINGO", "GOLFINHO",
      "MORCEGO", "ESQUILO", "TARTARUGA", "PAPAGAIO", "CORUJA",
      "PANTERA", "GUEPARDO", "TAMANDUA", "CAPIVARA", "JAGUATIRICA",
      "CARANGUEJO", "POLVO", "CAVALO", "AVESTRUZ", "GUAXINIM",
    ],
  },
  {
    id: 2,
    key: "paises",
    name: "Países",
    words: [
      "BRASIL", "ARGENTINA", "PORTUGAL", "ESPANHA", "ALEMANHA",
      "JAPAO", "CANADA", "AUSTRALIA", "EGITO", "MARROCOS",
      "ITALIA", "FRANCA", "INGLATERRA", "COLOMBIA", "MEXICO",
      "CHILE", "PERU", "URUGUAI", "PARAGUAI", "NORUEGA",
      "SUECIA", "FINLANDIA", "HOLANDA", "BELGICA", "SUICA",
      "TURQUIA", "TAILANDIA", "COREIA", "INDIA", "NIGERIA",
    ],
  },
  {
    id: 3,
    key: "frutas",
    name: "Frutas",
    words: [
      "ABACAXI", "MELANCIA", "MORANGO", "BANANA", "LARANJA",
      "MANGA", "UVA", "ABACATE", "ACEROLA", "GOIABA",
      "MARACUJA", "JABUTICABA", "PITAYA", "CARAMBOLA", "FRAMBOESA",
      "AMORA", "CEREJA", "PESSEGO", "AMEIXA", "KIWI",
      "COCO", "MAMAO", "MELAO", "TANGERINA", "LIMAO",
      "CAJU", "GRAVIOLA", "CUPUACU", "FIGO", "TAMARA",
    ],
  },
  {
    id: 4,
    key: "comidas",
    name: "Comidas e Bebidas",
    words: [
      "FEIJOADA", "LASANHA", "HAMBURGUER", "CHURRASCO", "STROGONOFF",
      "COXINHA", "PASTEL", "BRIGADEIRO", "PANQUECA", "MACARRONADA",
      "SUSHI", "TAPIOCA", "PAMONHA", "EMPADA", "ESFIHA",
      "PIZZA", "RISOTO", "OMELETE", "MOQUECA", "ACARAJE",
      "CUSCUZ", "FARINHA", "CHOCOLATE", "SORVETE", "PUDIM",
      "CAPPUCCINO", "REFRIGERANTE", "LIMONADA", "VITAMINA", "MILKSHAKE",
    ],
  },
  {
    id: 5,
    key: "profissoes",
    name: "Profissões",
    words: [
      "MEDICO", "ENGENHEIRO", "PROFESSOR", "ADVOGADO", "BOMBEIRO",
      "POLICIAL", "ASTRONAUTA", "ARQUITETO", "DENTISTA", "VETERINARIO",
      "PROGRAMADOR", "JORNALISTA", "FOTOGRAFO", "ELETRICISTA", "MECANICO",
      "CARPINTEIRO", "PEDREIRO", "COZINHEIRO", "PADEIRO", "GARCOM",
      "PILOTO", "MOTORISTA", "ENFERMEIRO", "PSICOLOGO", "FARMACEUTICO",
      "CONTADOR", "ECONOMISTA", "DESIGNER", "ATOR", "MUSICO",
    ],
  },
  {
    id: 6,
    key: "esportes",
    name: "Esportes",
    words: [
      "FUTEBOL", "BASQUETE", "VOLEI", "NATACAO", "ATLETISMO",
      "GINASTICA", "CICLISMO", "SKATE", "SURFE", "BOXE",
      "JUDO", "KARATE", "TAEKWONDO", "TENIS", "HANDEBOL",
      "BEISEBOL", "GOLFE", "ESGRIMA", "HIPISMO", "REMO",
      "CANOAGEM", "TRIATLO", "MARATONA", "HALTEROFILISMO", "BADMINTON",
      "RUGBY", "FUTSAL", "ARCHERY", "ESCALADA", "SNOWBOARD",
    ],
  },
  {
    id: 7,
    key: "objetos",
    name: "Objetos",
    words: [
      "COMPUTADOR", "GELADEIRA", "TELEVISAO", "MICROONDAS", "VENTILADOR",
      "CHAVEIRO", "TESOURA", "CADERNO", "MOCHILA", "GARRAFA",
      "TRAVESSEIRO", "COBERTOR", "ESPELHO", "RELOGIO", "OCULOS",
      "GUARDA-CHUVA", "LANTERNA", "MARTELO", "PARAFUSO", "ALICATE",
      "VASSOURA", "ASPIRADOR", "LIQUIDIFICADOR", "TORRADEIRA", "CAFETEIRA",
      "FONE", "TECLADO", "MONITOR", "IMPRESSORA", "CARREGADOR",
    ],
  },
  {
    id: 8,
    key: "tecnologia",
    name: "Tecnologia e Games",
    words: [
      "INTERNET", "ALGORITMO", "SERVIDOR", "PROCESSADOR", "MEMORIA",
      "APLICATIVO", "NAVEGADOR", "ROTEADOR", "BLUETOOTH", "SATELITE",
      "INTELIGENCIA", "ROBOTICA", "CRIPTOGRAFIA", "FIREWALL", "SOFTWARE",
      "HARDWARE", "SISTEMA", "BANCO", "TERMINAL", "COMPILADOR",
      "JOYSTICK", "CONSOLE", "AVATAR", "MULTIPLAYER", "CAMPANHA",
      "INVENTARIO", "CHEFÃO", "CHECKPOINT", "SPEEDRUN", "STREAMING",
    ],
  },
  {
    id: 9,
    key: "filmes",
    name: "Filmes, Séries e Animes",
    words: [
      "BATMAN", "VINGADORES", "HOMEM-ARANHA", "SUPERMAN", "INTERESTELAR",
      "INCEPTION", "TITANIC", "GLADIADOR", "MATRIX", "JURASSIC",
      "NARUTO", "DRAGONBALL", "ONEPIECE", "BLEACH", "POKEMON",
      "HELLSING", "MASHLE", "DEATHNOTE", "AKIRA", "EVANGELION",
      "STRANGER", "BREAKING", "ROUND6", "WITCHER", "MANDALORIAN",
      "SHERLOCK", "VIKINGS", "DARK", "LUCIFER", "SUPERNATURAL",
    ],
  },
  {
    id: 10,
    key: "natureza",
    name: "Natureza e Espaço",
    words: [
      "MONTANHA", "CACHOEIRA", "FLORESTA", "DESERTO", "VULCAO",
      "OCEANO", "ARCO-IRIS", "RELAMPAGO", "FURACAO", "TERREMOTO",
      "GELEIRA", "PANTANO", "SAVANA", "CAVERNA", "PENHASCO",
      "GALAXIA", "PLANETA", "ASTEROIDE", "COMETA", "NEBULOSA",
      "CONSTELACAO", "ECLIPSE", "GRAVIDADE", "UNIVERSO", "METEORO",
      "ORBITA", "TELESCOPIO", "ASTRONOMIA", "SUPERNOVA", "HORIZONTE",
    ],
  },
];

// Estado ativo por grupo:
// { groupJid, mode: "individual" | "multiplayer", owner: { jid, cleanId, name },
//   stage: "theme" | "playing", theme, secretWord, normalizedWord, guessedLetters: Set<string>, wrongLetters: string[], lives }
const activeGames = new Map();
const inactivityTimers = new Map();
const inactivityCallbacks = new Map();
let persisted = loadDiskState();

export function cleanJid(jid) {
  if (!jid) return "";
  return String(jid).split(":")[0].split("@")[0].trim();
}

function mentionTag(jid) {
  return `@${cleanJid(jid)}`;
}

export function normalizeText(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();
}

function loadDiskState() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
      return { groups: parsed.groups || {} };
    }
  } catch (err) {
    console.error("Erro ao carregar forca_state.json:", err);
  }
  return { groups: {} };
}

function saveDiskState() {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(persisted, null, 2), "utf8");
  } catch (err) {
    console.error("Erro ao salvar forca_state.json:", err);
  }
}

function getGroupRecord(groupJid) {
  if (!persisted.groups[groupJid]) {
    persisted.groups[groupJid] = {
      lastActivity: Date.now(),
      ranking: {},
    };
    saveDiskState();
  }

  const rec = persisted.groups[groupJid];
  const now = Date.now();

  if (rec.lastActivity && now - rec.lastActivity >= SEVEN_DAYS_MS) {
    rec.ranking = {};
    rec.lastActivity = now;
    saveDiskState();
  }

  return rec;
}

function recordWin(groupJid, player) {
  const rec = getGroupRecord(groupJid);
  const id = cleanJid(player.jid);
  if (!rec.ranking[id]) {
    rec.ranking[id] = {
      jid: player.jid,
      name: player.name || id,
      wins: 0,
    };
  }
  if (player.name && !/^\d+$/.test(player.name)) {
    rec.ranking[id].name = player.name;
  }
  rec.ranking[id].jid = player.jid;
  rec.ranking[id].wins = (rec.ranking[id].wins || 0) + 1;
  rec.lastActivity = Date.now();
  saveDiskState();
}

export function getRankingText(groupJid, prefix) {
  const rec = getGroupRecord(groupJid);
  const entries = Object.values(rec.ranking || {});

  if (!entries.length) {
    return {
      text:
        `🏆 *RANKING DA FORCA*\n\n` +
        `Ninguém acertou nenhuma palavra ainda nesse grupo (ou o placar zerou após 7 dias sem jogo).\n` +
        `Comece com *${prefix}forca individual* ou *${prefix}forca multiplayer*!`,
      mentions: [],
    };
  }

  const sorted = [...entries].sort((a, b) => (b.wins || 0) - (a.wins || 0));
  const top = sorted.slice(0, 10);

  const lines = top.map((p, i) => {
    const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`;
    const label = p.jid ? `@${cleanJid(p.jid)}` : `*${p.name}*`;
    return `${medal} ${label} — 🎯 ${p.wins} palavra(s) acertada(s)`;
  });

  const daysLeft = Math.max(
    0,
    Math.ceil(
      (SEVEN_DAYS_MS - (Date.now() - (rec.lastActivity || Date.now()))) /
        (24 * 60 * 60 * 1000)
    )
  );

  return {
    text:
      `🏆 *RANKING DA FORCA DO GRUPO*\n\n` +
      `${lines.join("\n")}\n\n` +
      `⏳ _Reseta em até ${daysLeft} dia(s) sem ninguém jogar._`,
    mentions: top.map((p) => p.jid).filter(Boolean),
  };
}

export function getActiveForca(groupJid) {
  return activeGames.get(groupJid) || null;
}

export function clearInactivityTimer(groupJid) {
  const timer = inactivityTimers.get(groupJid);
  if (timer) {
    clearTimeout(timer);
    inactivityTimers.delete(groupJid);
  }
}

export function resetInactivityTimer(groupJid, onExpire = null) {
  if (onExpire) {
    inactivityCallbacks.set(groupJid, onExpire);
  }
  const cb = inactivityCallbacks.get(groupJid);
  if (!cb || !activeGames.has(groupJid)) return;

  clearInactivityTimer(groupJid);
  const timer = setTimeout(async () => {
    inactivityTimers.delete(groupJid);
    if (!activeGames.has(groupJid)) return;
    endForca(groupJid);
    try {
      await cb();
    } catch (err) {
      console.error("Erro no timeout de inatividade da Forca:", err);
    }
  }, INACTIVITY_TIMEOUT_MS);

  inactivityTimers.set(groupJid, timer);
}

export function endForca(groupJid) {
  clearInactivityTimer(groupJid);
  inactivityCallbacks.delete(groupJid);
  activeGames.delete(groupJid);
}

function renderGallows(lives) {
  const mistakes = MAX_LIVES - lives;
  const head = mistakes >= 1 ? "😵" : " ";
  const body = mistakes >= 2 ? "|" : " ";
  const leftArm = mistakes >= 3 ? "/" : " ";
  const rightArm = mistakes >= 4 ? "\\" : " ";
  const leftLeg = mistakes >= 5 ? "/" : " ";
  const rightLeg = mistakes >= 6 ? "\\" : " ";

  return (
    "```\n" +
    "  +---+\n" +
    "  |   |\n" +
    `  |   ${head}\n` +
    `  |  ${leftArm}${body}${rightArm}\n` +
    `  |  ${leftLeg} ${rightLeg}\n` +
    "  |\n" +
    "=========\n" +
    "```"
  );
}

function renderMaskedWord(game) {
  const chars = [...game.secretWord];
  const normChars = [...game.normalizedWord];

  return chars
    .map((ch, idx) => {
      const norm = normChars[idx];
      if (norm === "-" || norm === " ") return norm;
      if (game.guessedLetters.has(norm)) return ch;
      return "_";
    })
    .join(" ");
}

function isWordSolved(game) {
  for (const norm of game.normalizedWord) {
    if (norm === "-" || norm === " ") continue;
    if (!game.guessedLetters.has(norm)) return false;
  }
  return true;
}

export function formatThemeMenu(game, prefix) {
  const list = FORCA_THEMES.map((t) => `*${t.id}.* ${t.name}`).join("\n");
  const modeLabel =
    game.mode === "individual"
      ? `👤 *INDIVIDUAL* (apenas ${mentionTag(game.owner.jid)} joga)`
      : `👥 *MULTIPLAYER* (todo o grupo pode participar!)`;

  return {
    text:
      `🪢 *JOGO DA FORCA — ESCOLHA O TEMA*\n` +
      `Modo: ${modeLabel}\n\n` +
      `${list}\n\n` +
      `👉 Escolha enviando *${prefix}forca tema <número ou nome>*\n` +
      `_(Ex: *${prefix}forca tema 1* ou *${prefix}forca 1*)_`,
    mentions: [game.owner.jid],
  };
}

export function findTheme(query) {
  const clean = normalizeText(query);
  if (!clean) return null;

  const num = Number(clean);
  if (Number.isInteger(num) && num >= 1 && num <= FORCA_THEMES.length) {
    return FORCA_THEMES[num - 1];
  }

  return (
    FORCA_THEMES.find(
      (t) =>
        normalizeText(t.key) === clean ||
        normalizeText(t.name).includes(clean) ||
        clean.includes(normalizeText(t.key))
    ) || null
  );
}

export function createForcaSession(groupJid, mode, owner, prefix, preselectedThemeQuery = "") {
  const game = {
    groupJid,
    mode, // "individual" | "multiplayer"
    owner: {
      jid: owner.jid,
      cleanId: cleanJid(owner.jid),
      name: owner.name || cleanJid(owner.jid),
    },
    stage: "theme",
    theme: null,
    secretWord: "",
    normalizedWord: "",
    guessedLetters: new Set(),
    wrongLetters: [],
    lives: MAX_LIVES,
  };

  activeGames.set(groupJid, game);
  resetInactivityTimer(groupJid);

  if (preselectedThemeQuery) {
    const theme = findTheme(preselectedThemeQuery);
    if (theme) {
      return selectThemeForSession(groupJid, theme, prefix);
    }
  }

  return formatThemeMenu(game, prefix);
}

export function selectThemeForSession(groupJid, theme, prefix) {
  const game = activeGames.get(groupJid);
  if (!game) {
    throw new Error(`Nenhuma partida ativa! Comece com *${prefix}forca individual* ou *${prefix}forca multiplayer*.`);
  }

  const secretWord = theme.words[Math.floor(Math.random() * theme.words.length)];
  game.theme = theme;
  game.secretWord = secretWord;
  game.normalizedWord = normalizeText(secretWord);
  game.guessedLetters = new Set();
  game.wrongLetters = [];
  game.lives = MAX_LIVES;
  game.stage = "playing";

  resetInactivityTimer(groupJid);
  return formatBoardMessage(game, prefix, `🎯 Tema escolhido: *${theme.name}*! Boa sorte!`);
}

export function formatBoardMessage(game, prefix, banner = "") {
  const hearts = "❤️".repeat(game.lives) + "🖤".repeat(Math.max(0, MAX_LIVES - game.lives));
  const masked = renderMaskedWord(game);
  const wrongStr = game.wrongLetters.length ? game.wrongLetters.join(", ") : "nenhuma";
  const modeInfo =
    game.mode === "individual"
      ? `👤 Individual (${mentionTag(game.owner.jid)})`
      : `👥 Multiplayer (grupo todo)`;

  const topLine = banner ? `${banner}\n\n` : "";

  return {
    text:
      `${topLine}🪢 *JOGO DA FORCA* — ${modeInfo}\n` +
      `📚 *Tema:* ${game.theme.name} (${game.secretWord.replace(/[-\s]/g, "").length} letras)\n` +
      `${renderGallows(game.lives)}\n` +
      `🔤 *Palavra:*  \`${masked}\`\n\n` +
      `💖 *Vidas:* ${hearts} (${game.lives}/${MAX_LIVES})\n` +
      `❌ *Letras erradas:* ${wrongStr}\n\n` +
      `👉 Chute uma letra com *${prefix}forca a* ou arrisque a palavra com *${prefix}forca <palavra>*`,
    mentions: game.mode === "individual" ? [game.owner.jid] : [],
  };
}

export function processGuess(groupJid, actor, rawInput, prefix) {
  const game = activeGames.get(groupJid);
  if (!game || game.stage !== "playing") {
    return {
      ok: false,
      text: `Nenhuma forca em andamento! Use *${prefix}forca individual* ou *${prefix}forca multiplayer*.`,
      mentions: [],
    };
  }

  const actorClean = cleanJid(actor.jid);
  if (game.mode === "individual" && actorClean !== game.owner.cleanId) {
    return {
      ok: false,
      text: `Essa partida é *individual* de ${mentionTag(game.owner.jid)}! Se quiser jogar junto, abra uma com *${prefix}forca multiplayer*.`,
      mentions: [game.owner.jid],
    };
  }

  const guess = normalizeText(rawInput).replace(/[^A-Z0-9-]/g, "");
  if (!guess) {
    return {
      ok: false,
      text: `Digite uma letra ou palavra válida! Ex: *${prefix}forca a*`,
      mentions: [],
    };
  }

  resetInactivityTimer(groupJid);

  // Chute de letra única
  if (guess.length === 1) {
    if (game.guessedLetters.has(guess) || game.wrongLetters.includes(guess)) {
      return {
        ok: false,
        text: `⚠️ A letra *${guess}* já foi tentada! Escolha outra.`,
        mentions: [],
      };
    }

    if (game.normalizedWord.includes(guess)) {
      game.guessedLetters.add(guess);

      if (isWordSolved(game)) {
        const revealed = game.secretWord;
        recordWin(groupJid, actor);
        endForca(groupJid);
        return {
          ok: true,
          ended: true,
          text:
            `🎉 *PARABÉNS, ${mentionTag(actor.jid)}! VOCÊ ACERTOU A PALAVRA!*\n\n` +
            `✅ *Palavra:* *${revealed}* (Tema: ${game.theme.name})\n` +
            `💖 *Vidas restantes:* ${game.lives}/${MAX_LIVES}\n\n` +
            `Quer jogar de novo? Use *${prefix}forca individual* ou *${prefix}forca multiplayer*!`,
          mentions: [actor.jid],
        };
      }

      const board = formatBoardMessage(
        game,
        prefix,
        `✅ ${mentionTag(actor.jid)} acertou a letra *${guess}*!`
      );
      return {
        ok: true,
        ended: false,
        text: board.text,
        mentions: Array.from(new Set([actor.jid, ...board.mentions])),
      };
    }

    // Errou a letra
    game.wrongLetters.push(guess);
    game.lives = Math.max(0, game.lives - 1);

    if (game.lives <= 0) {
      const revealed = game.secretWord;
      endForca(groupJid);
      return {
        ok: true,
        ended: true,
        text:
          `💀 *ENFORCADO! FIM DE JOGO!*\n` +
          `${renderGallows(0)}\n` +
          `${mentionTag(actor.jid)} errou a letra *${guess}* e zerou as vidas!\n` +
          `🔎 *A palavra era:* *${revealed}* (Tema: ${game.theme.name})\n\n` +
          `Tente novamente com *${prefix}forca individual* ou *${prefix}forca multiplayer*!`,
        mentions: [actor.jid],
      };
    }

    const board = formatBoardMessage(
      game,
      prefix,
      `❌ ${mentionTag(actor.jid)} errou a letra *${guess}*! (-1 vida)`
    );
    return {
      ok: true,
      ended: false,
      text: board.text,
      mentions: Array.from(new Set([actor.jid, ...board.mentions])),
    };
  }

  // Chute da palavra inteira
  if (guess === game.normalizedWord) {
    const revealed = game.secretWord;
    recordWin(groupJid, actor);
    endForca(groupJid);
    return {
      ok: true,
      ended: true,
      text:
        `🔥 *ACERTOU EM CHEIO, ${mentionTag(actor.jid)}!*\n\n` +
        `✅ *Palavra:* *${revealed}* (Tema: ${game.theme.name})\n` +
        `💖 *Vidas restantes:* ${game.lives}/${MAX_LIVES}\n\n` +
        `Quer outra rodada? Use *${prefix}forca individual* ou *${prefix}forca multiplayer*!`,
      mentions: [actor.jid],
    };
  }

  // Errou a palavra inteira
  game.lives = Math.max(0, game.lives - 1);
  if (game.lives <= 0) {
    const revealed = game.secretWord;
    endForca(groupJid);
    return {
      ok: true,
      ended: true,
      text:
        `💀 *ENFORCADO! FIM DE JOGO!*\n` +
        `${renderGallows(0)}\n` +
        `${mentionTag(actor.jid)} arriscou *${guess}*, errou e zerou as vidas!\n` +
        `🔎 *A palavra era:* *${revealed}* (Tema: ${game.theme.name})\n\n` +
        `Tente novamente com *${prefix}forca individual* ou *${prefix}forca multiplayer*!`,
      mentions: [actor.jid],
    };
  }

  const board = formatBoardMessage(
    game,
    prefix,
    `❌ ${mentionTag(actor.jid)} arriscou a palavra *${guess}* e errou! (-1 vida)`
  );
  return {
    ok: true,
    ended: false,
    text: board.text,
    mentions: Array.from(new Set([actor.jid, ...board.mentions])),
  };
}
