/*
Aqui estão funções para verificar se uma mensagem contém informações de pagamento e para extrair o contexto de pagamento citado em mensagens. O código percorre recursivamente os objetos da mensagem, procurando por chaves específicas relacionadas a pagamentos, como "paymentInviteMessage", "requestPaymentMessage", "sendPaymentMessage", "cancelPaymentRequestMessage", "declinePaymentRequestMessage" e "invoiceMessage".
O registro é usado para:
1. Corroborar marcações de pagamento: o bot só pune se tiver recebido a mensagem original do mesmo autor e a reconheceu como pagamento.
2. Contradizer marcações forjadas: se o bot recebeu a mensagem original de outro autor ou a leu como conteúdo legível que não é pagamento, a marcação é considerada forjada e o autor citado não é punido.
3. Evitar punições injustas: se o bot não recebeu a mensagem original ou não conseguiu decifrar o conteúdo, ele não corrobora a marcação e não pune o autor citado.
*/

const MAX_PAYMENT_SCAN_DEPTH = 8;
const PAYMENT_MESSAGE_KEYS = new Set([
  "paymentInviteMessage",
  "requestPaymentMessage",
  "sendPaymentMessage",
  "cancelPaymentRequestMessage",
  "declinePaymentRequestMessage",
  "invoiceMessage",
]);

function canScanObject(value) {
  return (
    value &&
    typeof value === "object" &&
    !(value instanceof ArrayBuffer) &&
    !ArrayBuffer.isView(value)
  );
}

function hasPaymentMessageKey(value, depth = 0, seenObjects = new WeakSet()) {
  if (
    !canScanObject(value) ||
    depth > MAX_PAYMENT_SCAN_DEPTH ||
    seenObjects.has(value)
  ) {
    return false;
  }

  seenObjects.add(value);

  for (const [key, childValue] of Object.entries(value)) {
    if (key === "quotedMessage") {
      continue;
    }

    if (PAYMENT_MESSAGE_KEYS.has(key) && canScanObject(childValue)) {
      return true;
    }

    if (hasPaymentMessageKey(childValue, depth + 1, seenObjects)) {
      return true;
    }
  }

  return false;
}

export function hasPaymentMessage(webMessage) {
  return hasPaymentMessageKey(webMessage?.message);
}

function findQuotedPaymentContext(
  value,
  depth = 0,
  seenObjects = new WeakSet(),
) {
  if (
    !canScanObject(value) ||
    depth > MAX_PAYMENT_SCAN_DEPTH ||
    seenObjects.has(value)
  ) {
    return null;
  }

  seenObjects.add(value);

  const contextInfo = value.contextInfo;

  if (
    canScanObject(contextInfo) &&
    typeof contextInfo.participant === "string" &&
    canScanObject(contextInfo.quotedMessage) &&
    hasPaymentMessageKey(contextInfo.quotedMessage)
  ) {
    return {
      participant: contextInfo.participant,
      stanzaId:
        typeof contextInfo.stanzaId === "string"
          ? contextInfo.stanzaId
          : undefined,
    };
  }

  for (const [key, childValue] of Object.entries(value)) {
    if (key === "quotedMessage") {
      continue;
    }

    const found = findQuotedPaymentContext(childValue, depth + 1, seenObjects);

    if (found) {
      return found;
    }
  }

  return null;
}

export function getQuotedPaymentContext(webMessage) {
  return findQuotedPaymentContext(webMessage?.message);
}
