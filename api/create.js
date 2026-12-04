import crypto from "node:crypto";

function generarRepartoValido(names) {
  let targets = [];
  let valid = false;

  while (!valid) {
    targets = [...names];
    for (let i = targets.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [targets[i], targets[j]] = [targets[j], targets[i]];
    }
    valid = names.every((person, idx) => person !== targets[idx]);
  }

  const pairs = {};
  names.forEach((person, idx) => {
    pairs[person] = targets[idx];
  });
  return pairs;
}

function generatePin() {
  return String(crypto.randomInt(1000, 10000));
}

function encryptTargetForPerson(drawId, person, pin, targetName) {
  const iv = crypto.randomBytes(12);
  const salt = `amigo-secreto-${drawId}`;
  const secret = `${drawId}::${person.toLowerCase()}::${pin}`;
  const key = crypto.pbkdf2Sync(secret, salt, 50000, 32, "sha256");

  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(targetName, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    iv: iv.toString("base64"),
    tag: authTag.toString("base64"),
    data: encrypted.toString("base64")
  };
}

export default function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no permitido" });
  }

  const { participants } = req.body || {};
  if (!Array.isArray(participants) || participants.length < 2) {
    return res.status(400).json({ error: "Se requieren al menos 2 participantes." });
  }

  const cleanNames = participants.map((n) => String(n).trim()).filter(Boolean);
  const uniqueNames = [];
  for (const name of cleanNames) {
    if (!uniqueNames.some((existing) => existing.toLowerCase() === name.toLowerCase())) {
      uniqueNames.push(name);
    }
  }

  if (uniqueNames.length < 2) {
    return res.status(400).json({ error: "Se requieren al menos 2 participantes únicos." });
  }

  const drawId = crypto.randomBytes(4).toString("hex");
  const pairs = generarRepartoValido(uniqueNames);
  const pins = {};
  const entries = {};

  for (const person of uniqueNames) {
    const pin = generatePin();
    pins[person] = pin;
    entries[person] = encryptTargetForPerson(drawId, person, pin, pairs[person]);
  }

  // Devolvemos el vault completo cifrado para incrustarlo en la URL
  const vault = {
    id: drawId,
    participants: uniqueNames,
    entries
  };

  return res.status(200).json({
    drawId,
    participants: uniqueNames,
    pins,
    vault
  });
}