/*
Esse arquivo contém a lógica do jogo multiplayer "Verdade ou Desafio" (VOD) para grupos.
Gerencia sala de inscrição (apenas quem entrar participa), turnos contínuos, banco de verdades/desafios,
sistema de Prendas/Castigos leves para quem não cumprir, ranking com reset de 7 dias e encerramento após 5 min sem resposta.
*/

import fs from "node:fs";
import path from "node:path";
import { TEMP_DIR } from "../config.js";

const DATA_FILE = path.resolve(TEMP_DIR, "vod_state.json");
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000;
export const MIN_PLAYERS = 2;

export const VOD_MODES = {
  classico: {
    key: "classico",
    label: "Clássico (Bot manda a pergunta/desafio)",
  },
  zoeira: {
    key: "zoeira",
    label: "Zoeira / Caos no Grupo",
  },
  livre: {
    key: "livre",
    label: "Livre (Quem pergunta inventa na hora)",
  },
};

const MODE_LIST = Object.values(VOD_MODES);

const TRUTHS = {
  classico: [
    "Qual foi a maior vergonha que você já passou na frente de todo mundo?",
    "Quem desse grupo você chamaria primeiro se estivesse numa enrascada?",
    "Qual foi a mentira mais boba que você já contou e colou?",
    "Qual é a coisa mais estranha que você faz quando ninguém está olhando?",
    "De 0 a 10, quanto você se arrepende da sua última mensagem enviada antes de entrar aqui?",
    "Qual apelido de infância você morre de vergonha se descobrirem?",
    "Se pudesse apagar um dia da sua memória, qual seria o motivo?",
    "Qual foi a maior gafe que você já cometeu no WhatsApp (ex: mandar msg no grupo errado)?",
  ],
  zoeira: [
    "Quem desse grupo tem mais cara de que seria preso por uma besteira?",
    "Se você tivesse que trocar de vida com alguém daqui por 1 semana, quem seria e por quê?",
    "Qual membro desse grupo sobreviveria menos tempo num apocalipse zumbi?",
    "Qual foi o pior conselho que você já deu pra um amigo?",
    "Se o seu histórico de pesquisa vazasse aqui agora, qual seria sua desculpa?",
    "Quem aqui você acha que tem o pior gosto musical?",
    "Qual foi a coisa mais infantil que você fez essa semana?",
  ],
};

const DARES = {
  classico: [
    "Mande um áudio de 5 segundos cantando o refrão da primeira música que vier na cabeça.",
    "Mande a última foto ou print que está na sua galeria (sem escolher!).",
    "Escreva uma frase elogiando exageradamente quem te desafiou.",
    "Mande um áudio falando em câmera lenta como se estivesse travando.",
    "Fique 3 rodadas respondendo tudo apenas com emojis ou figurinhas.",
    "Mande um áudio narrando o que está fazendo agora como se fosse narrador de futebol.",
    "Envie a 5ª figurinha da sua aba de recentes sem explicar nada.",
  ],
  zoeira: [
    "Mande um áudio imitando um locutor de rádio anunciando a chegada do desafiante no grupo.",
    "Mande uma mensagem no grupo dizendo 'Gente, preciso confessar uma coisa...' e espere 30 segundos antes de dizer 'é mentira, era desafio'.",
    "Mande um áudio tentando imitar o som de algum animal escolhido por quem te desafiou.",
    "Escreva um poema de 4 linhas rimando sobre o grupo.",
    "Mande um print da tela inicial do seu celular agora.",
    "Mande um áudio rindo igual vilão de desenho animado por 4 segundos.",
  ],
};

const PENALTIES = [
  "🎭 *Imitação:* Mande um áudio imitando um personagem famoso ou alguém do grupo por 5 segundos.",
  "🗣️ *Voz Engraçada:* Na próxima rodada inteira, você só pode responder usando áudio com voz engraçada/fina ou grossa.",
  "🖼️ *Foto de Perfil:* Troque sua foto de perfil por uma imagem escolhida pelo desafiante por 15 minutos (tempo combinado).",
  "📣 *Propaganda:* Mande um áudio fazendo propaganda de um produto inútil como se fosse vendedor de feira.",
  "🤖 *Modo Robô:* Escreva todas as suas mensagens nas próximas 2 rodadas como se fosse um robô sem emoção.",
  "👑 *Vossa Majestade:* Chame quem te desafiou de 'Meu Mestre / Minha Mestra' até o fim da partida.",
  "🎤 *Rap Improvisado:* Mande um áudio rimando duas frases sobre ter arregado no desafio.",
];

const sessions = new Map();
const inactivityTimers = new Map();
const inactivityCallbacks = new Map();
let persisted = loadDiskState();

export function cleanJid(jid) {
  if (!jid) return "";
  return String(jid).split(":")[0].split("@")[0].trim();
}

function mentionTag(player) {
  return `@${cleanJid(player.jid)}`;
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function loadDiskState() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
      return { groups: parsed.groups || {} };
    }
  } catch (err) {
    console.error("Erro ao carregar vod_state.json:", err);
  }
  return { groups: {} };
}

function saveDiskState() {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(persisted, null, 2), "utf8");
  } catch (err) {
    console.error("Erro ao salvar vod_state.json:", err);
  }
}

function getGroupRecord(groupJid) {
  if (!persisted.groups[groupJid]) {
    persisted.groups[groupJid] = {
      modeKey: "classico",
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

function touchGroupActivity(groupJid) {
  const rec = getGroupRecord(groupJid);
  rec.lastActivity = Date.now();
  saveDiskState();
  resetInactivityTimer(groupJid);
}

function incrementStat(groupJid, player, field) {
  const rec = getGroupRecord(groupJid);
  const id = cleanJid(player.jid);
  if (!rec.ranking[id]) {
    rec.ranking[id] = {
      jid: player.jid,
      name: player.name || id,
      done: 0,
      chickened: 0,
      penalties: 0,
    };
  }
  if (player.name && !/^\d+$/.test(player.name)) {
    rec.ranking[id].name = player.name;
  }
  rec.ranking[id].jid = player.jid;
  rec.ranking[id][field] = (rec.ranking[id][field] || 0) + 1;
  rec.lastActivity = Date.now();
  saveDiskState();
}

export function getModeForGroup(groupJid) {
  const rec = getGroupRecord(groupJid);
  return VOD_MODES[rec.modeKey] || VOD_MODES.classico;
}

export function cycleModeForGroup(groupJid, requested = "") {
  const rec = getGroupRecord(groupJid);
  const query = requested.toLowerCase().trim();

  if (query) {
    const matched = MODE_LIST.find(
      (m) => m.key === query || m.label.toLowerCase().includes(query)
    );
    if (matched) {
      rec.modeKey = matched.key;
      rec.lastActivity = Date.now();
      saveDiskState();
      return matched;
    }
  }

  const idx = MODE_LIST.findIndex((m) => m.key === rec.modeKey);
  const next = MODE_LIST[(idx + 1) % MODE_LIST.length];
  rec.modeKey = next.key;
  rec.lastActivity = Date.now();
  saveDiskState();
  return next;
}

export function getRankingText(groupJid, prefix) {
  const rec = getGroupRecord(groupJid);
  const entries = Object.values(rec.ranking || {});

  if (!entries.length) {
    return {
      text:
        `🏆 *RANKING VERDADE OU DESAFIO*\n\n` +
        `Ninguém jogou ainda nesse grupo (ou o placar zerou após 7 dias sem jogo).\n` +
        `Use *${prefix}vod abrir* pra montar uma sala!`,
      mentions: [],
    };
  }

  const sorted = [...entries].sort((a, b) => {
    if ((b.done || 0) !== (a.done || 0)) return (b.done || 0) - (a.done || 0);
    return (a.chickened || 0) - (b.chickened || 0);
  });

  const top = sorted.slice(0, 10);
  const lines = top.map((p, i) => {
    const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`;
    const label = p.jid ? `@${cleanJid(p.jid)}` : `*${p.name}*`;
    return `${medal} ${label} — ✅ ${p.done || 0} | 🐔 ${p.chickened || 0} | 🎭 ${p.penalties || 0}`;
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
      `🏆 *RANKING VERDADE OU DESAFIO*\n` +
      `_(✅ Cumpridos | 🐔 Arregadas | 🎭 Prendas pagas)_\n\n` +
      `${lines.join("\n")}\n\n` +
      `⏳ _Reseta em até ${daysLeft} dia(s) sem ninguém jogar._`,
    mentions: top.map((p) => p.jid).filter(Boolean),
  };
}

export function getSession(groupJid) {
  return sessions.get(groupJid) || null;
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
  if (!cb || !sessions.has(groupJid)) return;

  clearInactivityTimer(groupJid);
  const timer = setTimeout(async () => {
    inactivityTimers.delete(groupJid);
    if (!sessions.has(groupJid)) return;
    endGame(groupJid);
    try {
      await cb();
    } catch (err) {
      console.error("Erro no timeout de inatividade do VOD:", err);
    }
  }, INACTIVITY_TIMEOUT_MS);

  inactivityTimers.set(groupJid, timer);
}

export function openLobby(groupJid, creator, prefix) {
  const players = new Map();
  const id = cleanJid(creator.jid);
  players.set(id, {
    jid: creator.jid,
    cleanId: id,
    name: creator.name || id,
  });

  const session = {
    groupJid,
    status: "lobby",
    players,
    round: null,
    lastTargetId: null,
  };

  sessions.set(groupJid, session);
  touchGroupActivity(groupJid);
  return formatLobbyText(session, prefix);
}

export function joinLobby(groupJid, player, prefix) {
  let session = sessions.get(groupJid);

  if (!session) {
    return openLobby(groupJid, player, prefix);
  }

  touchGroupActivity(groupJid);

  const id = cleanJid(player.jid);
  if (session.players.has(id)) {
    return {
      text: `${mentionTag(player)}, você já está na lista de jogadores! (${session.players.size}/${MIN_PLAYERS} mínimos)`,
      mentions: [player.jid],
    };
  }

  session.players.set(id, {
    jid: player.jid,
    cleanId: id,
    name: player.name || id,
  });

  if (session.status === "playing") {
    return {
      text: `✅ ${mentionTag(player)} entrou na partida em andamento! (${session.players.size} jogadores na roda)`,
      mentions: [player.jid],
    };
  }

  return formatLobbyText(session, prefix);
}

export function leaveLobby(groupJid, player, prefix) {
  const session = sessions.get(groupJid);
  if (!session) {
    return { text: "Não há nenhuma sala ou partida ativa no momento.", mentions: [] };
  }

  const id = cleanJid(player.jid);
  if (!session.players.has(id)) {
    return {
      text: `${mentionTag(player)}, você nem estava inscrito na partida.`,
      mentions: [player.jid],
    };
  }

  session.players.delete(id);

  if (session.players.size === 0) {
    endGame(groupJid);
    return { text: "Todos saíram. A sala de Verdade ou Desafio foi encerrada.", mentions: [] };
  }

  if (session.status === "playing" && session.players.size < MIN_PLAYERS) {
    endGame(groupJid);
    return {
      text: `🚪 ${mentionTag(player)} saiu e ficaram menos de ${MIN_PLAYERS} jogadores. Partida encerrada!`,
      mentions: [player.jid],
    };
  }

  touchGroupActivity(groupJid);

  if (session.status === "lobby") {
    return formatLobbyText(session, prefix);
  }

  return {
    text: `🚪 ${mentionTag(player)} saiu da roda! (${session.players.size} jogadores restantes)`,
    mentions: [player.jid],
  };
}

export function formatLobbyText(session, prefix) {
  const list = Array.from(session.players.values());
  const missing = Math.max(0, MIN_PLAYERS - list.length);
  const roster = list.map((p, i) => `${i + 1}. ${mentionTag(p)}`).join("\n");

  const statusLine =
    missing > 0
      ? `⏳ Faltam *${missing}* jogador(es) para liberar o início (mínimo ${MIN_PLAYERS}).`
      : `✅ Já temos *${list.length}* jogadores! Mande *${prefix}vod iniciar* para começar!`;

  return {
    text:
      `🍾🔥 *SALA DE VERDADE OU DESAFIO*\n` +
      `_Apenas quem entrar participa dos sorteios!_\n\n` +
      `👥 *Jogadores inscritos (${list.length}):*\n${roster}\n\n` +
      `• Entre com *${prefix}vod entrar*\n` +
      `• Saia com *${prefix}vod sair*\n\n` +
      `${statusLine}\n` +
      `⏱️ _A sala fecha automaticamente após 5 min sem resposta._`,
    mentions: list.map((p) => p.jid),
  };
}

export function startNextRound(groupJid, prefix) {
  const session = sessions.get(groupJid);
  if (!session) {
    throw new Error(`Abra uma sala primeiro com *${prefix}vod abrir* e chame a galera com *${prefix}vod entrar*!`);
  }

  const pool = Array.from(session.players.values());
  if (pool.length < MIN_PLAYERS) {
    throw new Error(
      `Precisa de pelo menos *${MIN_PLAYERS} jogadores inscritos* para iniciar! (Atual: ${pool.length}/${MIN_PLAYERS} — use *${prefix}vod entrar*)`
    );
  }

  touchGroupActivity(groupJid);
  session.status = "playing";

  // Quem responde (target) não repete duas vezes seguidas, se houver mais de 2 jogadores
  const targetCandidates =
    pool.length > 2 && session.lastTargetId
      ? pool.filter((p) => p.cleanId !== session.lastTargetId)
      : pool;
  const target = pickRandom(targetCandidates);
  session.lastTargetId = target.cleanId;

  // Quem pergunta (asker) é sorteado entre os outros inscritos
  const askerCandidates = pool.filter((p) => p.cleanId !== target.cleanId);
  const asker = pickRandom(askerCandidates);

  const mode = getModeForGroup(groupJid);

  const round = {
    modeKey: mode.key,
    asker,
    target,
    stage: "choose", // "choose" | "execute" | "penalty"
    choice: null, // "verdade" | "desafio"
    promptText: null,
    penaltyText: null,
  };

  session.round = round;
  return round;
}

export function formatTurnPrompt(round, prefix) {
  return {
    text:
      `🍾 *VERDADE OU DESAFIO — NOVA RODADA*\n\n` +
      `🎤 *Pergunta:* ${mentionTag(round.asker)}\n` +
      `🎯 *Responde:* ${mentionTag(round.target)}\n\n` +
      `${mentionTag(round.target)}, escolha agora:\n` +
      `• *${prefix}verdade*\n` +
      `• *${prefix}desafio*\n\n` +
      `⏱️ _A partida encerra após 5 min sem resposta._`,
    mentions: [round.asker.jid, round.target.jid],
  };
}

export function chooseTruthOrDare(session, choice, prefix) {
  const round = session.round;
  touchGroupActivity(session.groupJid);

  round.stage = "execute";
  round.choice = choice;

  const isTruth = choice === "verdade";
  const label = isTruth ? "VERDADE 🗣️" : "DESAFIO 🔥";

  if (round.modeKey === "livre") {
    round.promptText = "(Modo Livre — criado na hora)";
    return {
      text:
        `${label} escolhido por ${mentionTag(round.target)}!\n\n` +
        `🎤 ${mentionTag(round.asker)}, mande agora a *${isTruth ? "pergunta" : "tarefa/desafio"}* no chat!\n\n` +
        `Depois que ${mentionTag(round.target)} responder/fazer:\n` +
        `• *${prefix}cumpri* — confirma que cumpriu\n` +
        `• *${prefix}arreguei* — não cumpriu e vai pagar *Prenda/Castigo leve*!`,
      mentions: [round.target.jid, round.asker.jid],
    };
  }

  const bank = isTruth
    ? TRUTHS[round.modeKey] || TRUTHS.classico
    : DARES[round.modeKey] || DARES.classico;
  const challenge = pickRandom(bank);
  round.promptText = challenge;

  return {
    text:
      `${label} para ${mentionTag(round.target)}!\n\n` +
      `📜 *Missão:* _"${challenge}"_\n\n` +
      `Quando terminar (ou se não tiver coragem):\n` +
      `• *${prefix}cumpri* — cumpriu a verdade/desafio\n` +
      `• *${prefix}arreguei* — arregou e vai pagar *Prenda/Castigo leve*!`,
    mentions: [round.target.jid],
  };
}

export function completeChallenge(session, prefix) {
  const round = session.round;
  touchGroupActivity(session.groupJid);

  incrementStat(session.groupJid, round.target, "done");
  const doneLine = `✅ *MANDOU BEM!* ${mentionTag(round.target)} cumpriu o ${round.choice === "verdade" ? "Verdade" : "Desafio"} e marcou ponto no ranking!`;

  const nextRound = startNextRound(session.groupJid, prefix);
  const nextPrompt = formatTurnPrompt(nextRound, prefix);

  return {
    text: `${doneLine}\n\n━━━━━━━━━━━━━━\n\n${nextPrompt.text}`,
    mentions: Array.from(new Set([round.target.jid, ...nextPrompt.mentions])),
  };
}

export function failChallengeAndAssignPenalty(session, prefix) {
  const round = session.round;
  touchGroupActivity(session.groupJid);

  incrementStat(session.groupJid, round.target, "chickened");
  const penalty = pickRandom(PENALTIES);

  round.stage = "penalty";
  round.penaltyText = penalty;

  return {
    text:
      `🐔 *ARREGOU?!* ${mentionTag(round.target)} não cumpriu e agora vai ter que pagar *PRENDA / CASTIGO LEVE*!\n\n` +
      `⚠️ *Castigo sorteado:*\n${penalty}\n\n` +
      `🎤 ${mentionTag(round.asker)} fiscaliza! Assim que ${mentionTag(round.target)} pagar o castigo, mande *${prefix}prenda* para liberar a próxima rodada!`,
    mentions: [round.target.jid, round.asker.jid],
  };
}

export function confirmPenaltyPaid(session, prefix) {
  const round = session.round;
  touchGroupActivity(session.groupJid);

  incrementStat(session.groupJid, round.target, "penalties");
  const paidLine = `🎭 *PRENDA PAGA!* ${mentionTag(round.target)} pagou o castigo e tá livre pra próxima!`;

  const nextRound = startNextRound(session.groupJid, prefix);
  const nextPrompt = formatTurnPrompt(nextRound, prefix);

  return {
    text: `${paidLine}\n\n━━━━━━━━━━━━━━\n\n${nextPrompt.text}`,
    mentions: Array.from(new Set([round.target.jid, ...nextPrompt.mentions])),
  };
}

export function endGame(groupJid) {
  clearInactivityTimer(groupJid);
  inactivityCallbacks.delete(groupJid);
  sessions.delete(groupJid);
}
