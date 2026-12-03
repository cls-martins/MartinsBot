/*
O arquivo groupStatusMessage.js fornece funções para detectar e lidar com mensagens de status de grupo no WhatsApp, utilizando a biblioteca Baileys.
 Ele permite verificar se uma mensagem contém informações de status de grupo, como alterações de membros, configurações do grupo ou outras notificações relacionadas ao grupo.
 - Contém funções para verificar flags de status de grupo, extrair variantes de conteúdo da mensagem e determinar se uma mensagem é uma mensagem de status de grupo.
 - As funções são projetadas para lidar com mensagens aninhadas e estruturas complexas, garantindo que todas as variantes de conteúdo sejam verificadas para a presença de informações de status de grupo.
 Por fim , o módulo fornece uma maneira de identificar mensagens de status de grupo, permitindo que o bot tome decisões apropriadas com base no contexto da mensagem.
*/

const MAX_MESSAGE_UNWRAP_DEPTH = 5;
const MAX_FLAG_SCAN_DEPTH = 8;

const STRONG_GROUP_STATUS_MESSAGE_KEYS = new Set([
  "groupStatusMentionMessage",
  "groupStatusMessage",
  "groupStatusMessageV2",
]);

const WRAPPED_MESSAGE_KEYS = [
  "ephemeralMessage",
  "viewOnceMessage",
  "viewOnceMessageV2",
  "viewOnceMessageV2Extension",
  "documentWithCaptionMessage",
  "statusMentionMessage",
  "groupStatusMentionMessage",
  "groupStatusMessage",
  "groupStatusMessageV2",
];

export function isGroupStatusValue(value) {
  return value === true || value === 1;
}

function canScanObject(value) {
  return (
    value &&
    typeof value === "object" &&
    !(value instanceof ArrayBuffer) &&
    !ArrayBuffer.isView(value)
  );
}

function hasGroupStatusAttribution(statusAttributions) {
  if (!Array.isArray(statusAttributions)) {
    return false;
  }

  return statusAttributions.some(
    (statusAttribution) =>
      canScanObject(statusAttribution) &&
      (Boolean(statusAttribution.groupStatus) ||
        statusAttribution.attributionData === "groupStatus" ||
        statusAttribution.type === "GROUP_STATUS" ||
        statusAttribution.type === 5),
  );
}

function hasGroupStatusContextInfo(contextInfo) {
  return (
    canScanObject(contextInfo) &&
    (isGroupStatusValue(contextInfo.isGroupStatus) ||
      hasGroupStatusAttribution(contextInfo.statusAttributions))
  );
}

export function hasGroupStatusFlag(
  value,
  depth = 0,
  seenObjects = new WeakSet(),
) {
  if (
    !canScanObject(value) ||
    depth > MAX_FLAG_SCAN_DEPTH ||
    seenObjects.has(value)
  ) {
    return false;
  }

  seenObjects.add(value);

  for (const [key, childValue] of Object.entries(value)) {
    if (key === "quotedMessage") {
      continue;
    }

    if (
      STRONG_GROUP_STATUS_MESSAGE_KEYS.has(key) &&
      canScanObject(childValue)
    ) {
      return true;
    }

    if (key === "isGroupStatus" && isGroupStatusValue(childValue)) {
      return true;
    }

    if (key === "statusAttributions" && hasGroupStatusAttribution(childValue)) {
      return true;
    }

    if (key === "contextInfo" && hasGroupStatusContextInfo(childValue)) {
      return true;
    }

    if (hasGroupStatusFlag(childValue, depth + 1, seenObjects)) {
      return true;
    }
  }

  return false;
}

export function getCurrentMessageContentVariants(
  message,
  depth = 0,
  seenObjects = new WeakSet(),
) {
  if (
    !canScanObject(message) ||
    depth > MAX_MESSAGE_UNWRAP_DEPTH ||
    seenObjects.has(message)
  ) {
    return [];
  }

  seenObjects.add(message);

  const variants = [message];

  for (const key of WRAPPED_MESSAGE_KEYS) {
    const wrappedMessage = message[key]?.message;

    variants.push(
      ...getCurrentMessageContentVariants(
        wrappedMessage,
        depth + 1,
        seenObjects,
      ),
    );
  }

  return variants;
}

export function hasGroupStatusMessage(webMessage) {
  return getCurrentMessageContentVariants(webMessage?.message).some((message) =>
    hasGroupStatusFlag(message),
  );
}
