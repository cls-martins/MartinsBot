/**
 * Funções reaproveitáveis
 * da biblioteca Baileys (comunicação com o WhatsApp).
 *
 * Funções que podem ser utilizadas em qualquer parte do código, sem a necessidade de instanciar a biblioteca Baileys.
 * As funções são responsáveis por realizar operações relacionadas à comunicação com o WhatsApp, como obter a imagem de perfil de um usuário.
 * Qualquer função que utilize a biblioteca Baileys deve ser importada e utilizada de forma assíncrona, utilizando a palavra-chave "await" para aguardar a conclusão da operação.
 * Para utilizar as funções, é necessário passar o objeto "socket" da biblioteca Baileys como parâmetro, que representa a conexão com o WhatsApp.
 */
import fs from "node:fs";
import path from "node:path";
import { ASSETS_DIR, TEMP_DIR } from "../config.js";
import { getBuffer, getRandomName } from "../utils/index.js";

export async function getProfileImageData(socket, userLid) {
  let profileImage = "";
  let buffer = null;
  let success = true;

  try {
    profileImage = await socket.profilePictureUrl(userLid, "image");

    buffer = await getBuffer(profileImage);

    const tempImage = path.resolve(TEMP_DIR, getRandomName("png"));

    fs.writeFileSync(tempImage, buffer);

    profileImage = tempImage;
  } catch (error) {
    success = false;

    profileImage = path.resolve(ASSETS_DIR, "images", "default-user.png");

    if (fs.existsSync(profileImage)) {
      buffer = fs.readFileSync(profileImage);
    }
  }

  return { buffer, profileImage, success };
}
