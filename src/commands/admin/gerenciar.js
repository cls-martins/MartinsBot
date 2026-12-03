/*
Arquivo para gerenciar o painel administrativo do bot.
*/

import { PREFIX } from '../../config.js';
import { handleAdminPanel } from '../../services/adminPanel.js';

export default {
  name: 'gerenciar',
  description: 'Painel de gerenciamento do grupo.',
  commands: ['gerenciar', 'painel'],
  usage: `${PREFIX}gerenciar`,
  handle: handleAdminPanel,
};
