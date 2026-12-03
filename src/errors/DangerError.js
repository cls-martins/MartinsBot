/**
 * Classe de erro customizada para
 * erros críticos.
 *
 * Aqui os erros críticos são tratados de forma diferente, para que o bot não quebre e continue funcionando.
 * Por exemplo, se um comando estiver com erro, o bot não vai quebrar, ele vai apenas ignorar o comando e continuar funcionando.
 *
 */
export default class DangerError extends Error {
  constructor(message) {
    super(message);
    this.name = "DangerError";
  }
}
