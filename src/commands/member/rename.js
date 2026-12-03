// MARTINSBOT_SOUND_STICKER_V2
import fs from 'node:fs';
import { PREFIX } from '../../config.js';
import { DangerError, InvalidParameterError } from '../../errors/index.js';
import {
  isAnimatedSticker,
  processAnimatedSticker,
  processStaticSticker
} from '../../services/sticker.js';
import {
  getStickerAudio,
  sendRenamedSoundSticker
} from '../../services/soundSticker.js';
import { getContent, getRandomName } from '../../utils/index.js';

export default {
  name: 'rename',
  description: 'Adiciona novos meta-dados à figurinha.',
  commands: ['rename', 'renomear', 'rn'],
  usage: PREFIX + 'rename pacote / autor (responda a uma figurinha)',

  handle: async ({
    isSticker,
    downloadSticker,
    webMessage,
    socket,
    remoteJid,
    sendWaitReact,
    sendSuccessReact,
    sendStickerFromFile,
    args
  }) => {
    if (!isSticker) {
      throw new InvalidParameterError(
        'Você precisa responder a uma figurinha!'
      );
    }

    if (args.length !== 2 || !args[0] || !args[1]) {
      throw new InvalidParameterError(
        'Você precisa fornecer o pacote e o autor no formato: pacote / autor'
      );
    }

    const [pack, author] = args;

    for (const [name, value] of [
      ['pacote', pack],
      ['autor', author]
    ]) {
      if (value.length < 2 || value.length > 50) {
        throw new DangerError(
          'O ' + name + ' deve ter entre 2 e 50 caracteres.'
        );
      }
    }

    const original = getContent(webMessage, 'sticker');
    const audio = getStickerAudio(original);

    // Diagnostico de figurinhas com audio
    console.log('\n========== RENAME DEBUG ==========');
    console.log('[RENAME] Figurinha encontrada:', !!original);
    console.log('[RENAME] Campos:', Object.keys(original || {}));
    console.log('[RENAME] Audio encontrado:', !!audio);
    console.log('[RENAME] Audio possui mediaKey:', !!audio?.mediaKey);
    console.log('[RENAME] Audio possui directPath:', !!audio?.directPath);
    console.log('[RENAME] Audio possui URL:', !!audio?.url);
    console.log('[RENAME] Duracao do audio:', audio?.seconds);
    console.log('[RENAME] Figurinha animada:', original?.isAnimated);
    console.log('[RENAME] Fluxo:', audio ? 'COM AUDIO' : 'SEM AUDIO');

    let inputPath = null;
    let finalStickerPath = null;

    try {
      await sendWaitReact();

      inputPath = await downloadSticker(
        webMessage,
        getRandomName()
      );

      if (!inputPath || !fs.existsSync(inputPath)) {
        throw new Error('Não consegui baixar a figurinha.');
      }

      console.log('[RENAME] Download da figurinha: OK');

      const metadata = {
        username: pack,
        botName: author
      };

      if (audio || await isAnimatedSticker(inputPath)) {
        finalStickerPath = await processAnimatedSticker(
          inputPath,
          metadata
        );
      } else {
        finalStickerPath = await processStaticSticker(
          inputPath,
          metadata
        );
      }

      console.log('[RENAME] Alteracao dos metadados: OK');

      if (audio) {
        console.log('[RENAME] Enviando figurinha COM AUDIO...');

        await sendRenamedSoundSticker(
          socket,
          remoteJid,
          finalStickerPath,
          original,
          audio,
          webMessage
        );
      } else {
        console.log('[RENAME] Enviando figurinha SEM AUDIO...');

        await sendStickerFromFile(finalStickerPath);
      }

      console.log('[RENAME] Envio concluido');
      await sendSuccessReact();

    } catch (error) {
      console.error('[RENAME] ERRO:', error);

      throw new Error(
        'Erro ao renomear a figurinha: ' + error.message
      );

    } finally {
      await Promise.all(
        [inputPath, finalStickerPath]
          .filter(Boolean)
          .map(file =>
            fs.promises.rm(file, { force: true })
              .catch(() => {})
          )
      );

      console.log('==================================\n');
    }
  },
};
