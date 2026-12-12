import assert from "node:assert";
import { describe, it } from "node:test";
import { isOwnCommandMessage } from "../loader.js";

describe("isOwnCommandMessage", () => {
  const base = { key: { remoteJid: "123@g.us", fromMe: true } };

  it("aceita comando digitado pelo próprio número", () => {
    assert.strictEqual(
      isOwnCommandMessage({ ...base, message: { conversation: "!menu" } }),
      true,
    );
  });

  it("aceita clique no painel pelo próprio número", () => {
    assert.strictEqual(
      isOwnCommandMessage({
        ...base,
        message: {
          interactiveResponseMessage: {
            nativeFlowResponseMessage: {
              paramsJson: JSON.stringify({ id: "!gerenciar anti 0" }),
            },
          },
        },
      }),
      true,
    );
  });

  it("ignora mensagem comum do próprio bot", () => {
    assert.strictEqual(
      isOwnCommandMessage({
        ...base,
        message: { conversation: "Aviso: os comandos do painel..." },
      }),
      false,
    );
  });

  it("ignora mídia sem legenda de comando", () => {
    assert.strictEqual(
      isOwnCommandMessage({ ...base, message: { imageMessage: {} } }),
      false,
    );
  });
});
