/*
Aqui está o código do comando Brat, que gera uma imagem com o texto fornecido pelo usuário.
O bot irá gerar uma imagem com o texto que você digitar, no estilo Brat (verde, branco ou riscado).
A imagem será enviada como resposta à mensagem que você respondeu ou como uma nova mensagem, dependendo de como você usar o comando.
*/

import fs from "node:fs";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { TEMP_DIR } from "../config.js";
import { getRandomName } from "./index.js";

function quebrarLinhas(ctx, texto, larguraMax) {
  const palavras = texto.split(/\s+/).filter(Boolean);
  if (!palavras.length) return [];

  const linhas = [];
  let atual = palavras[0];

  for (let i = 1; i < palavras.length; i++) {
    const teste = `${atual} ${palavras[i]}`;
    if (ctx.measureText(teste).width <= larguraMax) {
      atual = teste;
    } else {
      linhas.push(atual);
      atual = palavras[i];
    }
  }
  linhas.push(atual);
  return linhas;
}

function desenharRabisco(ctx, x, y, w, fonte) {
  ctx.save();
  ctx.globalAlpha = 0.88;
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = Math.max(2.5, Math.round(fonte * 0.022));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.filter = "blur(0.6px)";

  const topo = y - fonte * 0.72;
  const base = y - fonte * 0.06;
  const passadas = 6; // quantas idas e voltas a caneta faz na linha

  ctx.beginPath();
  let px = x - 16;
  let py = topo + (base - topo) * 0.25;
  ctx.moveTo(px, py);

  for (let i = 0; i < passadas; i++) {
    const indoDireita = i % 2 === 0;
    const destinoX = indoDireita
      ? x + w + 16 + (Math.random() * 14 - 7)
      : x - 16 + (Math.random() * 14 - 7);

    const progresso = (i + 0.5) / passadas;
    const meioY =
      topo + progresso * (base - topo) + (Math.random() * 16 - 8);
    const destinoY =
      topo + ((i + 1) / passadas) * (base - topo) + (Math.random() * 14 - 7);

    const meioX = (px + destinoX) / 2 + (Math.random() * 24 - 12);

    ctx.quadraticCurveTo(meioX, meioY, destinoX, destinoY);
    px = destinoX;
    py = destinoY;
  }

  ctx.stroke();
  ctx.restore();
}

export async function gerarBratArquivo(texto, { fundo = "#8ACE00", riscado = false } = {}) {
  const tamanho = 1000;
  const canvas = createCanvas(tamanho, tamanho);
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = fundo;
  ctx.fillRect(0, 0, tamanho, tamanho);

  const margem = 100;
  const larguraMax = tamanho - margem * 2;

  let fonte = 130;
  let linhas = [];

  while (fonte >= 34) {
    ctx.font = `500 ${fonte}px Arial, sans-serif`;
    linhas = quebrarLinhas(ctx, texto, larguraMax);
    const alturaTotal = linhas.length * (fonte * 1.08);
    if (
      alturaTotal <= tamanho - margem * 2 &&
      linhas.every((l) => ctx.measureText(l).width <= larguraMax)
    ) {
      break;
    }
    fonte -= 6;
  }

  const alturaLinha = fonte * 1.08;
  const inicioY = (tamanho - linhas.length * alturaLinha) / 2 + fonte * 0.8;

  ctx.font = `500 ${fonte}px Arial, sans-serif`;
  ctx.fillStyle = "#111111";
  ctx.filter = "blur(3.6px)";

  linhas.forEach((linha, i) => {
    const w = ctx.measureText(linha).width;
    const x = (tamanho - w) / 2;
    const y = inicioY + i * alturaLinha;

    ctx.fillText(linha, x, y);

    if (riscado) {
      desenharRabisco(ctx, x, y, w, fonte);
    }
  });

  ctx.filter = "none";

  fs.mkdirSync(TEMP_DIR, { recursive: true });
  const arquivo = path.resolve(TEMP_DIR, getRandomName("png"));
  await fs.promises.writeFile(arquivo, canvas.toBuffer("image/png"));
  return arquivo;
}
