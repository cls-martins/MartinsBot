/*
Registro dos planos por grupo: quando o bot entrou, quando
encerra, código de indicação e desconto. Fica em
database/planos.json, no computador do dono.
*/

import fs from "node:fs";
import path from "node:path";
import {
  AVISO_DIAS_ANTES,
  DESCONTO_INDICACAO,
  NUMERO_DONO,
  GRACA_ATE,
  TEMPO_INICIAL_DIAS,
} from "../planos.js";

const ARQUIVO = path.resolve(process.cwd(), "database", "planos.json");
const DIA = 24 * 60 * 60 * 1000;

function ler() {
  try {
    return JSON.parse(fs.readFileSync(ARQUIVO, "utf8"));
  } catch {
    return { ativo: true, grupos: {}, codigos: {}, pessoas: {} };
  }
}

function salvar(dados) {
  fs.mkdirSync(path.dirname(ARQUIVO), { recursive: true });
  fs.writeFileSync(ARQUIVO, JSON.stringify(dados, null, 2));
}

export function planosAtivos() {
  return ler().ativo !== false;
}

export function setPlanosAtivos(ativo) {
  const dados = ler();
  dados.ativo = ativo;
  salvar(dados);
}

export function getGrupoPlano(remoteJid) {
  return ler().grupos[remoteJid] || null;
}

export function listarGruposPlano() {
  return Object.entries(ler().grupos).map(([jid, grupo]) => ({ jid, ...grupo }));
}

function gerarCodigo(dados) {
  let codigo;
  do {
    codigo = Math.random().toString(36).slice(2, 8).toUpperCase();
  } while (dados.codigos[codigo]);
  return codigo;
}

/** Registra o grupo quando o bot entra e começa a contagem. */
export function registrarGrupo(remoteJid, nome, desconto = false) {
  const dados = ler();
  if (dados.grupos[remoteJid]) {
    if (nome) dados.grupos[remoteJid].nome = nome;
    salvar(dados);
    return dados.grupos[remoteJid];
  }
  const codigo = gerarCodigo(dados);
  dados.grupos[remoteJid] = {
    nome: nome || remoteJid,
    entrouEm: Date.now(),
    expiraEm: Date.now() + TEMPO_INICIAL_DIAS * DIA,
    vitalicio: false,
    desconto,
    avisado: false,
    codigo,
  };
  dados.codigos[codigo] = remoteJid;
  salvar(dados);
  return dados.grupos[remoteJid];
}

/** Adiciona meses ao grupo (ou vitalício, com meses = null). */
export function adicionarTempo(remoteJid, meses, nome) {
  const dados = ler();
  if (!dados.grupos[remoteJid]) registrarGrupo(remoteJid, nome);
  const atual = ler();
  const grupo = atual.grupos[remoteJid];
  if (meses === null) {
    grupo.vitalicio = true;
    grupo.expiraEm = null;
  } else {
    const base = Math.max(Date.now(), grupo.expiraEm || 0);
    grupo.expiraEm = base + meses * 30 * DIA;
    grupo.vitalicio = false;
  }
  grupo.avisado = false;
  if (nome) grupo.nome = nome;
  salvar(atual);
  return grupo;
}

/** Resgata código de indicação: os dois grupos ganham o desconto. */
export function resgatarCodigo(remoteJid, codigo, nome) {
  const dados = ler();
  const donoDoCodigo = dados.codigos[String(codigo || "").toUpperCase()];
  if (!donoDoCodigo || donoDoCodigo === remoteJid) return null;
  if (!dados.grupos[remoteJid]) registrarGrupo(remoteJid, nome);
  const atual = ler();
  atual.grupos[remoteJid].desconto = true;
  if (atual.grupos[donoDoCodigo]) atual.grupos[donoDoCodigo].desconto = true;
  salvar(atual);
  return atual.grupos[donoDoCodigo];
}

export function formatarData(ts) {
  return new Date(ts).toLocaleDateString("pt-BR");
}

/**
 * Conferência periódica: avisa o dono uma semana antes de
 * encerrar e, no fim do tempo, se despede e sai do grupo.
 */
export async function conferirPlanos(socket) {
  if (!planosAtivos()) return;
  const dados = ler();

  // Primeira vez com o sistema de planos: os grupos onde o bot já
  // estava entram com prazo de graça, sem aviso imediato. O aviso
  // de 1 semana sai quando faltar 1 semana, como nos outros.
  if (!dados.existentesRegistrados || !Object.keys(dados.grupos).length) {
    const todos = await socket.groupFetchAllParticipating().catch(() => ({}));
    // Se a busca falhou ou voltou vazia (bot ainda conectando), não
    // marca como feito: tenta de novo na próxima conferência.
    if (!Object.keys(todos).length) return;
    for (const grupo of Object.values(todos)) {
      if (!dados.grupos[grupo.id]) {
        const codigo = gerarCodigo(dados);
        dados.grupos[grupo.id] = {
          nome: grupo.subject || grupo.id,
          entrouEm: Date.now(),
          expiraEm: new Date(GRACA_ATE).getTime() + 7 * DIA,
          vitalicio: false,
          desconto: false,
          avisado: false,
          codigo,
        };
        dados.codigos[codigo] = grupo.id;
      }
    }
    dados.existentesRegistrados = true;
    salvar(dados);
  }
  let mudou = false;

  for (const [jid, grupo] of Object.entries(dados.grupos)) {
    if (grupo.vitalicio || !grupo.expiraEm) continue;
    const restante = grupo.expiraEm - Date.now();

    if (restante <= 0) {
      await socket
        .sendMessage(jid, {
          text: "⚜️ O tempo do MartinsBot neste grupo encerrou. Obrigado por me receberem aqui! Isso não é um adeus: pra eu voltar, é só chamar o dono e renovar o plano com o comando !plano. Até logo! 👋",
        })
        .catch(() => {});
      await socket.groupLeave(jid).catch(() => {});
      delete dados.grupos[jid];
      mudou = true;
    } else if (restante <= AVISO_DIAS_ANTES * DIA && !grupo.avisado) {
      grupo.avisado = true;
      mudou = true;
      await socket
        .sendMessage(`${NUMERO_DONO}@s.whatsapp.net`, {
          text: `⚠️ O plano do grupo "${grupo.nome}" encerra em ${formatarData(grupo.expiraEm)} (daqui a ${Math.ceil(restante / DIA)} dia(s)).`,
        })
        .catch(() => {});
      await socket
        .sendMessage(jid, {
          text: `⚠️ O plano do MartinsBot neste grupo encerra em ${formatarData(grupo.expiraEm)}. Pra renovar, qualquer pessoa pode usar o comando\n\`!plano\`.\n\n🎁 Lembrando: o código de indicação só serve pro plano de ${DESCONTO_INDICACAO.meses} meses, que sai por R$ ${DESCONTO_INDICACAO.preco},00, e pro vitalício, que sai por R$ ${DESCONTO_INDICACAO.vitalicio},00.`,
        })
        .catch(() => {});
    }
  }

  if (mudou) salvar(dados);
}

/** Todos os grupos onde o bot está, registrados ou não, ordenados por nome. */
export async function listarTodosGrupos(socket) {
  const todos = await socket.groupFetchAllParticipating().catch(() => ({}));
  const registrados = ler().grupos;
  return Object.values(todos)
    .map((g) => ({
      jid: g.id,
      nome: g.subject || g.id,
      registro: registrados[g.id] || null,
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome));
}

/** Resgate no PV do bot: a pessoa ganha o desconto pra adicionar
 * o bot num grupo, e o grupo que indicou ganha junto. */
export function resgatarCodigoPessoa(userLid, codigo) {
  const dados = ler();
  const donoDoCodigo = dados.codigos[String(codigo || "").toUpperCase()];
  if (!donoDoCodigo || !userLid) return null;
  dados.pessoas = dados.pessoas || {};
  dados.pessoas[userLid] = true;
  if (dados.grupos[donoDoCodigo]) dados.grupos[donoDoCodigo].desconto = true;
  salvar(dados);
  return dados.grupos[donoDoCodigo];
}

export function pessoaTemDesconto(userLid) {
  return Boolean(userLid && ler().pessoas?.[userLid]);
}
