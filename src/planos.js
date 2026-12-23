/*
Configuração do sistema de planos do bot.
Ajuste o número do dono abaixo: é pra ele que o bot avisa
quando o plano de um grupo está perto de encerrar, e é no PV
desse número que o pagamento é finalizado.
*/

// Número do dono, com DDI e DDD, só números.
export const NUMERO_DONO = "558881924454";

// Planos: meses e preço em reais. Vitalício não encerra.
export const PLANOS = [
  { meses: 2, preco: 5 },
  { meses: 5, preco: 10 },
  { meses: null, preco: 20, nome: "Vitalício" },
];

// Indicação: quem indica e quem resgata o código pagam esse
// preço pelo plano de 2 meses.
export const DESCONTO_INDICACAO = { meses: 2, preco: 3 };

// Dias que o bot fica num grupo novo antes de precisar de plano.
export const TEMPO_INICIAL_DIAS = 7;

// Grupos que já tinham o bot quando o sistema de planos chegou:
// entram com esse prazo pra dar tempo de configurar. O aviso de
// 1 semana sai no meio dele.
export const TEMPO_GRACA_DIAS = 14;

// Avisar o dono quantos dias antes do plano encerrar.
export const AVISO_DIAS_ANTES = 7;
