/*
Pedidos pendentes de juntar áudio com figurinha, por grupo e pessoa.
*/

const pendentes = new Map();
const chave = (grupo, pessoa) => `${grupo}:${pessoa}`;

export function guardarJuntar(grupo, pessoa, dados) {
  pendentes.set(chave(grupo, pessoa), { ...dados, quando: Date.now() });
}

export function pegarJuntar(grupo, pessoa) {
  const dados = pendentes.get(chave(grupo, pessoa));
  if (!dados) return null;
  pendentes.delete(chave(grupo, pessoa));
  if (Date.now() - dados.quando > 10 * 60 * 1000) return null;
  return dados;
}
