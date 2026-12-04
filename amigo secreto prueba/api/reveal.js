import crypto from "node:crypto";

const drawsStore = globalThis.__SECRET_SANTA_DRAWS__ || new Map();
globalThis.__SECRET_SANTA_DRAWS__ = drawsStore;

function decryptTargetForPerson(drawId, person, pin, payload) {
  const iv = Buffer.from(payload.iv, "base64");
  const tag = Buffer.from(payload.tag, "base64");
  const data = Buffer.from(payload.data, "base64");

  const salt = `amigo-secreto-${drawId}`;
  const secret = `${drawId}::${person.toLowerCase()}::${pin}`;
  const key = crypto.pbkdf2Sync(secret, salt, 50000, 32, "sha256");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString("utf8");
}

export default function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no permitido" });
  }

  const { drawId, person, pin } = req.body || {};
  if (!drawId || !person || !/^\d{4}$/.test(String(pin || ""))) {
    return res.status(400).json({ error: "Datos incompletos o PIN inválido." });
  }

  const draw = drawsStore.get(drawId);
  if (!draw) {
    return res.status(404).json({ error: "Sorteo no encontrado en el servidor." });
  }

  const cipherEntry = draw.entries[person];
  if (!cipherEntry) {
    return res.status(404).json({ error: "Participante no encontrado." });
  }

  try {
    const targetName = decryptTargetForPerson(drawId, person, String(pin), cipherEntry);
    return res.status(200).json({
      person,
      target: targetName
    });
  } catch {
    return res.status(401).json({ error: "PIN incorrecto para el nombre seleccionado." });
  }
}