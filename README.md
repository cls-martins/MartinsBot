# MartinsBot

![MartinsBot](./assets/images/takeshi-bot.png)

[![Version](https://img.shields.io/badge/Vers%C3%A3o-9.1.0-blue)](https://github.com/cls-martins/MartinsBot)
 > Base para bots de WhatsApp multifuncional com diversos comandos prontos.

[![Node.js](https://img.shields.io/badge/Node.js-26-green?logo=node.js)](https://nodejs.org/en)
[![Baileys](https://img.shields.io/badge/Baileys-7.2.0-purple?logo=whatsapp)](https://github.com/WhiskeySockets/Baileys)
[![FFMPEG](https://img.shields.io/badge/FFMPEG-Latest-orange?logo=ffmpeg)](https://ffmpeg.org/)
## Créditos

O código de primeira mão é do [guiireal/takeshi-bot](https://github.com/guiireal/takeshi-bot), desenvolvido do zero no vídeo:

[CRIANDO UM BOT DE WHATSAPP DO ZERO (GUIA DEFINITIVO) - BASE COMPLETA + 6 COMANDOS - JAVASCRIPT](https://youtu.be/6zr2NYIYIyc)

O MartinsBot é uma versão modificada dessa base, com comandos e ajustes próprios.

## 📋 Sumário

1. [Explicação importante](#importante)
2. [Sobre o Projeto](#sobre-este-projeto)
3. [Instalação](#instalação-no-windows)
    - [No Windows (PowerShell)](#instalação-no-windows)
4. [Funcionalidades](#funcionalidades-gerais)
    - [Funcionalidades gerais](#funcionalidades-gerais)
5. [Menu do bot](#onde-fica-o-menu-do-bot)
6. [Mensagens de boas vindas](#onde-modifico-a-mensagem-de-boas-vindas-e-quando-alguém-sai-do-grupo)
7. [Custom Middleware - Personalize o bot sem modificar arquivos principais](#custom-middleware---personalize-o-bot-sem-modificar-arquivos-principais)
8. [Estrutura de pastas](#estrutura-de-pastas)
9. [Atualizar o bot](#atualizar-o-bot)
10. [Erros comuns](#erros-comuns)
11. [Finalização](#finalização)

# Importante!
## Leia o conteúdo abaixo antes de qualquer coisa.

O código original, de primeira mão, é do https://github.com/guiireal/takeshi-bot. Este repositório é a versão alterada para ser usada como MartinsBot, com conteúdo diferente do takeshi-bot.
### LEIA O TUTORIAL COMPLETO! ESTÁ COM O CONTEÚDO DIFERENTE DO TAKESHI-BOT

## Sobre este projeto

Este projeto não possui qualquer vínculo oficial com o WhatsApp. Ele foi desenvolvido de forma independente para interações automatizadas por meio da plataforma.

Não nos responsabilizamos por qualquer uso indevido deste bot. É de responsabilidade exclusiva do usuário garantir que sua utilização esteja em conformidade com os termos de uso do WhatsApp e a legislação vigente.

## Instalação

> ⚠️ **Recomendado: instale o bot no PowerShell, num notebook/computador.**
> O código do bot está um pouco pesado, por isso não é aconselhável instalar e rodar ele no celular (Termux). O tutorial abaixo é só para Windows, no PowerShell.

## Instalação no Windows

> ⚠️ **Instale no PowerShell, num notebook/computador.** O código do bot está um pouco pesado, por isso não é aconselhável rodar ele no celular (Termux).

1 - Abra o PowerShell como administrador.

Clique com o botão direito no menu iniciar, escolha `Terminal (Admin)` ou `Windows PowerShell (Admin)`.

2 - Instale o Git, Node.js 26.x.x ou superior e FFmpeg.

Se você usa Windows 10 ou Windows 11 com `winget`, execute:

```sh
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS -e
winget install --id Gyan.FFmpeg -e
```

Se algum comando acima não funcionar, instale manualmente:

- Git: [https://git-scm.com/downloads/win](https://git-scm.com/downloads/win)
- Node.js 26.x.x ou superior: [https://nodejs.org/en](https://nodejs.org/en)
- FFmpeg: [https://ffmpeg.org/download.html](https://ffmpeg.org/download.html)

3 - Feche e abra o PowerShell novamente para atualizar o PATH.

4 - Verifique se o Node.js, npm, Git e FFmpeg foram instalados.

```sh
node -v
npm -v
git --version
ffmpeg -version
```

O comando `node -v` deve exibir uma versão `v26.x.x` ou superior.

5 - Escolha uma pasta para colocar os arquivos do bot.

No exemplo abaixo, vamos usar a Área de Trabalho:

```sh
cd $env:USERPROFILE\Desktop
```

6 - Clone o repositório.

```sh
git clone https://github.com/cls-martins/martinsbot.git
```

7 - Entre na pasta clonada.

```sh
cd martinsbot
```

8 - Instale as dependências.

```sh
npm install
```
```sh
npm install @napi-rs/canvas
```
```sh
winget install Python.Python.3.13
```
```sh
python -m pip install pillow
```
```sh
winget install --id yt-dlp.yt-dlp -e
```

Depois de instalar, feche e abra o PowerShell novamente para atualizar o PATH, e confira se o yt-dlp foi instalado:

```sh
where.exe yt-dlp
yt-dlp --version
```

> O `!play`/`!yt-musica` e o `!yt-video` usam só esse yt-dlp instalado no sistema. Pra atualizar quando o YouTube mudar: `winget upgrade --id yt-dlp.yt-dlp -e`. Música/vídeo com restrição de termo (palavras inapropriadas) o bot não envia.

> Base atualizada pra 9.1 (Baileys 7.2, Node 26): a sessão migra sozinha dos arquivos antigos pra SQLite (`assets/auth/baileys/state.sqlite`) no primeiro `npm start`. Comandos locais, sem API: `!tomp3`, `!togif`, `!juntar` (áudio de arquivo + figurinha), efeitos de imagem (`!blur`, `!contraste`, `!espelhar`, `!gray`, `!pixel`, `!girar`, `!inverter`, `!sepia`, `!colorido`), `!denunciar` (4 denúncias de membros diferentes banem), `!blacklist`, `!block-sticker`/`!unblock-sticker`, ajudantes com permissões limitadas e as proteções `anti-sticker-audio`/`anti-gemidao` no painel `!gerenciar`.

**IA local:** o comando `!ia` (ou `!qs`) usa um modelo rodando no próprio PC, sem API paga e sem limite de token. Não precisa instalar aplicativo nenhum: no primeiro `npm start`, o bot baixa sozinho o motor portátil (~1,8 GB) e o modelo `llama3.2:3b` (~2 GB) pra dentro da pasta `ia-local/` do próprio bot, mostrando a porcentagem no PowerShell, e nas próximas vezes sobe tudo escondido, sem janela. Se já houver um Ollama rodando no PC, ele usa esse e não baixa nada. Enquanto a IA baixa, o resto do bot funciona normal.

**Anti-gemidão (opcional):** ele precisa do `sonik` e do `fpcalc` instalados no PC; sem eles, o anti-gemidão liga no painel mas não apaga nada. No Windows, instala pelo Scoop. Se ainda não tem o Scoop:

```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
Invoke-RestMethod -Uri https://get.scoop.sh | Invoke-Expression
```

Fecha e abre o PowerShell de novo, volta pra pasta do bot e instala:

```powershell
scoop bucket add sonik https://github.com/Irithell/scoop-sonik
scoop install sonik/sonik
scoop install chromaprint
where.exe sonik
where.exe fpcalc
```

Se os dois `where.exe` mostrarem caminho, reinicia o bot. Alternativa sem Scoop: baixar o `sonik.exe` e o `fpcalc.exe` e colocar os dois numa pasta `bin/` dentro da pasta do bot.
9 - Execute o bot.

```sh
npm start
```

10 - O bot vai solicitar que você digite seu número de telefone.
Digite **exatamente** como está no WhatsApp e apenas números.

Não adicione o 9º dígito em números que não sejam de SP ou RJ.

11 - Informe o código de pareamento no WhatsApp.

No WhatsApp, vá em `dispositivos conectados`, clique em `conectar dispositivo` e depois em `Conectar com número de telefone`.

12 - Aguarde a conexão e digite `CTRL + C` no PowerShell para parar o bot.

Depois configure os seguintes arquivos:
Arquivo `config.js` que está dentro da pasta `src`.

```js
// Prefixo padrão dos comandos.
export const PREFIX = "!";

// Emoji do bot (mude se preferir).
export const BOT_EMOJI = "⚜️";

// Nome do bot (mude se preferir).
export const BOT_NAME = "MartinsBot";

// LID do bot (no caso, o que você rodará o bot).
// Para obter o LID do bot, use o comando <prefixo>lid respondendo em cima de uma mensagem do número do bot
// Troque o <prefixo> pelo prefixo do bot (ex: /lid).
export const BOT_LID = "12345678901234567890@lid";

// LID do dono do bot (no caso, o seu!).
// Para obter o LID do dono do bot, use o comando <prefixo>meu-lid
// Troque o <prefixo> pelo prefixo do bot (ex: /meu-lid).
export const OWNER_LID = "12345678901234567890@lid";
```
Configure o arquivo `feedback.js` que está dentro da pasta `src\commands\member`.

```js
/*
Comando para feedback, reportar e entre outros.
*/

import { PREFIX } from "../../config.js";

// Números formatados (coloque seu número com e sem o 9º dígito para receber feedback do bot)
// é aqui onde você deve alterar, coloque o seu número aqui.
const OWNER_JIDS = [
  "5588981924454@s.whatsapp.net", // Com 9
  "558881924454@s.whatsapp.net"   // Sem 9
];

export default {
  name: "feedback / reportar / bug",
  description: "Envia um feedback, report de erro ou sugestão diretamente para o dono do bot",
  commands: ["feedback", "reportar", "bug", "report", "sugestao"],
  usage: `${PREFIX}reportar <sua mensagem / descrição do erro>`,
```
Configure o arquivo `planos.js` que está dentro da pasta `src`.

É o sistema de planos do bot: quando ele entra num grupo, começa a contagem
do tempo inicial. O comando `!plano` mostra os preços (2 meses R$ 5, 5 meses
R$ 10, vitalício R$ 20), o código de indicação do grupo e leva o pagamento
pro PV do bot. Quem resgata um código de indicação no PV do bot ganha desconto junto com
quem indicou (só pro plano de 5 meses, R$ 8, e pro vitalício, R$ 15). Uma semana antes de encerrar, o
bot avisa o dono no número configurado, com o nome do grupo e a data. No fim
do tempo, se o dono não adicionar tempo com `!adc 2`, `!adc 5` ou `!adc v`
(vitalício) dentro do grupo, o bot se despede e sai. O dono liga e desliga o
sistema com `!planos on` / `!planos off` e lista os grupos com `!planos lista`.

```js
// Número do dono, com DDI e DDD, só números.
// Ajeite esse número: é pra ele que o bot avisa o vencimento dos planos
// e é no PV dele que o pagamento é finalizado.
export const NUMERO_DONO = "558881924454";
```

Você pode apagar os arquivos `biocard.js`, `cinema.js` e `newgen.js` que estão configurados como parceiros
em `src\commands\member`


13 - Inicie o bot novamente.

```sh
npm start
```

## Onde fica o menu do bot?

O menu do bot fica dentro da pasta `src` no arquivo chamado `menu.js`

## Onde modifico a mensagem de boas vindas e quando alguém sai do grupo?

As mensagens ficam dentro da pasta `src` no arquivo chamado `messages.js`

## Custom Middleware - Personalize o bot sem modificar arquivos principais

O arquivo `src/middlewares/customMiddleware.js` permite adicionar lógica personalizada sem mexer nos arquivos core do bot.

### Quando usar?

- ✅ Adicionar comportamentos personalizados
- ✅ Criar logs customizados
- ✅ Implementar lógica específica por grupo
- ✅ Reagir a eventos automáticos

### Exemplos práticos

#### Exemplo 1: Reagir automaticamente a mensagens

```javascript
export async function customMiddleware({ socket, webMessage, type, commonFunctions }) {
  if (type === "message" && commonFunctions) {
    const { userMessageText } = commonFunctions;
    if (userMessageText?.toLowerCase() === "oi") {
      await socket.sendMessage(webMessage.key.remoteJid, {
        react: { text: "👋", key: webMessage.key }
      });
    }
  }
}
```

#### Exemplo 2: Log quando alguém entra no grupo

```javascript
export async function customMiddleware({ webMessage, type, action }) {
  if (type === "participant" && action === "add") {
    console.log("Novo membro:", webMessage.messageStubParameters[0]);
  }
}
```

#### Exemplo 3: Mensagem personalizada em grupo específico

```javascript
export async function customMiddleware({ type, action, commonFunctions }) {
  const grupoVIP = "120363123456789012@g.us";
  
  if (type === "participant" && action === "add" && commonFunctions?.remoteJid === grupoVIP) {
    const { sendReply } = commonFunctions;
    await sendReply("🎉 Bem-vindo ao grupo VIP!");
  }
}
```

#### Exemplo 4: Usar funções avançadas do bot

```javascript
export async function customMiddleware({ type, commonFunctions }) {
  if (type === "message" && commonFunctions) {
    const {
      sendReply,
      sendSuccessReply,
      args,
      userMessageText,
      isImage,
      downloadImage,
    } = commonFunctions;
    
    // Sua lógica personalizada aqui
  }
}
```

### Parâmetros disponíveis

| Parâmetro | Tipo | Descrição |
|-----------|------|----------|
| `socket` | Object | Socket do Baileys para enviar mensagens |
| `webMessage` | Object | Mensagem completa do WhatsApp |
| `type` | String | "message" ou "participant" |
| `commonFunctions` | Object/null | Todas as funções do bot (null para eventos de participantes) |
| `action` | String | "add" ou "remove" (apenas em eventos de participantes) |
| `data` | String | Dados do participante (apenas em eventos de participantes) |

## Estrutura de pastas

- 📁 assets ➔ _arquivos de mídia_
   - 📁 auth ➔ _arquivos da conexão do bot_
   - 📁 images ➔ _arquivos de imagem_
       - 📁 funny ➔ _gifs de comandos de diversão_
   - 📁 stickers/dice ➔ _stickers do comando dado_
   - 📁 temp ➔ _arquivos temporários_
- 📁 database ➔ _arquivos de dados dos comandos_
- 📁 ia-local ➔ _motor e modelo da IA local, baixados pelo bot (não vai pro GitHub)_
- 📁 node_modules ➔ _módulos do Node.js_
- 📁 patches ➔ _patch da Baileys aplicado pelo patch-package no `npm install`_
- 📁 src ➔ _código fonte do bot (geralmente você mexerá mais aqui)_
   - 📁 @types ➔ _pasta onde fica as definições de tipos_
   - 📁 commands ➔ _pasta onde ficam os comandos_
       - 📁 admin ➔ _pasta onde ficam os comandos administrativos_
       - 📁 member ➔ _pasta onde ficam os comandos gerais (todos poderão utilizar)_
          - 📁 exemplos ➔ _pasta de exemplos apenas para exploração e reaproveitamento em comandos próprios_
          - 📁 funny ➔ _pasta dos comandos de gifs_
          - 📁 search ➔ _pasta onde há o comando de pesquisa de cep_
       - 📁 owner ➔ _pasta onde ficam os comandos de dono (grupo e bot)_
       - 📝🤖-como-criar-comandos.js ➔ _arquivo de exemplo de como criar um comando_
   - 📁 errors ➔ _classes de erros usadas nos comandos_
   - 📁 middlewares ➔ _interceptadores de requisições_
   - 📁 services ➔ _serviços diversos_
   - 📁 test ➔ _testes_
       - 📁 helpers ➔ _erros de restrições em grupos_
   - 📁 utils ➔ _utilitários_
   - 📝 config.js ➔ _arquivo de configurações do bot_
   - 📝 connection.js ➔ _script de conexão do bot com a biblioteca Baileys_
   - 📝 index.js ➔ _script ponto de entrada do bot_
   - 📝 loader.js ➔ _script de carga de funções_
   - 📝 menu-admin.js ➔ _configuração do menu de administração_
   - 📝 menu-ajuda.js ➔ _configuração do menu de ajuda_
   - 📝 menu-audios.js ➔ _configuração do menu de audios_
   - 📝 menu-brincadeiras.js ➔ _configuração do menu de brincadeiras_
   - 📝 menu-busca.js ➔ _configuração do menu de busca_
   - 📝 menu-configurações.js ➔ _configuração do menu de configurações_
   - 📝 menu-downloads.js ➔ _configuração do menu de downloads_
   - 📝 menu-fotos.js ➔ _configuração do menu de fotos_
   - 📝 menu-dono.js ➔ _configuração do menu do dono_
   - 📝 menu.js ➔ _menu do bot_
   - 📝 messages.js ➔ _arquivos de mensagens de boas vindas e saída_
- 📝 .gitignore ➔ _arquivo para não subir certas pastas no GitHub_
- 📝 README.md ➔ _esta documentação_
- 📝 package-lock.json ➔ _arquivo de cache das dependências do bot_
- 📝 package.json ➔ _arquivo de definição das dependências do bot_
- 📝 reset-qr-auth.sh ➔ _arquivo para excluir as credenciais do bot_
- 📝 ⚡-cases-estao-aqui.js ➔ _easter egg_

## Atualizar o bot

Configure o src/config.js para você ser o dono do bot. O tutorial está dentro do arquivo e aqui no Readme também. Depois disso crie um grupo e execute `!update` para atualizar o bot

Caso dê erro, peça ao gemini, gpt ou Claude.. qualquer IA para ajudar.

## Erros comuns

### 🔄 Remoção dos arquivos de sessão e conectar novamente

Caso dê algum erro na conexão, digite o seguinte comando:

```sh
bash reset-qr-auth.sh
```

Depois, remova o dispositivo do WhatsApp indo nas configurações do WhatsApp em "dispositivos conectados" e repita
o procedimento de iniciar o bot com `npm start`.

### ⏱️ Erro `rate-overlimit` após muito tempo offline

Quando o bot fica muito tempo desligado (por exemplo, horas ou um dia inteiro), ao religar ele pode tentar processar muitas mensagens acumuladas de uma vez.
Isso pode disparar erro de `rate-overlimit` durante a sincronização.

![erro comum 3](./assets/images/erro-comum-3.png)

Para corrigir, reinicie a autenticação do Baileys:

```sh
bash reset-qr-auth.sh
```

Em seguida, conecte o número novamente no WhatsApp em "dispositivos conectados".

## Finalização
Esse código pertence de primeira mão ao repo: https://github.com/cls-martins/MartinsBot 

O MartinsBot é o Bot principal de um grupo de shitposting! 
https://newgen-shitpost.vercel.app 
