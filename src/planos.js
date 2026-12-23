/*
Configuração do sistema de planos do bot.
Ajuste o número do dono abaixo: é pra ele que o bot avisa
quando o plano de um grupo está perto de encerrar, e é no PV
desse número que o pagamento é finalizado.
*/

// Número do dono, com DDI e DDD, só números. É pra ele que o
// bot avisa quando um plano está perto de encerrar.
export const NUMERO_DONO = "558881924454";

// Número do bot, com DDI e DDD, só números. É pro PV dele que
// as pessoas são direcionadas pra finalizar o pagamento.
export const NUMERO_BOT = "558598583136";

// Planos: meses e preço em reais. Vitalício não encerra.
export const PLANOS = [
  { meses: 2, preco: 5 },
  { meses: 5, preco: 10 },
  { meses: null, preco: 20, nome: "Vitalício" },
];

// Indicação: o código só serve pro plano de 5 meses e pro
// vitalício, com esses preços pra quem indica e quem resgata.
export const DESCONTO_INDICACAO = { meses: 5, preco: 8, vitalicio: 15 };

// Dias que o bot fica num grupo novo antes de precisar de plano.
export const TEMPO_INICIAL_DIAS = 7;

// Grupos que já tinham o bot quando o sistema de planos chegou:
// silêncio até essa data/hora pra dar tempo de configurar. Depois
// dela, quem não foi configurado recebe o aviso de 1 semana e sai
// 7 dias depois do aviso.
export const GRACA_ATE = "2026-12-23T20:00:00-03:00";

// Avisar o dono quantos dias antes do plano encerrar.
export const AVISO_DIAS_ANTES = 7;
