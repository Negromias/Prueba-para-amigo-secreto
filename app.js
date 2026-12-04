// Elementos del DOM
const creatorSection = document.querySelector("#creator-section");
const addNameForm = document.querySelector("#add-name-form");
const nameInput = document.querySelector("#name-input");
const participantsList = document.querySelector("#participants-list");
const generateLinkBtn = document.querySelector("#generate-link-btn");
const shareBox = document.querySelector("#share-box");
const shareLinkInput = document.querySelector("#share-link-input");
const copyLinkBtn = document.querySelector("#copy-link-btn");

const drawSection = document.querySelector("#draw-section");
const resetCreatorBtn = document.querySelector("#reset-creator-btn");
const groupCountEl = document.querySelector("#group-count");
const drawParticipantsChips = document.querySelector("#draw-participants-chips");
const pickForm = document.querySelector("#pick-form");
const whoSelect = document.querySelector("#who-select");
const revealBox = document.querySelector("#reveal-box");
const remainingBox = document.querySelector(".remaining-box");

let draftNames = [];
let activeVault = null;

if (remainingBox) {
  remainingBox.classList.add("hidden");
}

function encodeVaultToUrl(vaultObj) {
  const json = JSON.stringify(vaultObj);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeVaultFromUrl(encoded) {
  try {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json);
  } catch {
    return null;
  }
}

// --- MODO CREADOR ---
function renderDraftList() {
  participantsList.innerHTML = "";

  draftNames.forEach((name, index) => {
    const li = document.createElement("li");
    li.className = "chip";
    li.innerHTML = `
      <span>${escapeHtml(name)}</span>
      <button type="button" aria-label="Eliminar ${escapeHtml(name)}" data-index="${index}">&times;</button>
    `;
    participantsList.appendChild(li);
  });

  generateLinkBtn.disabled = draftNames.length < 2;
}

addNameForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const cleanName = nameInput.value.trim();
  if (!cleanName) return;

  const exists = draftNames.some((n) => n.toLowerCase() === cleanName.toLowerCase());
  if (exists) {
    alert("Ese nombre ya está en la lista.");
    return;
  }

  draftNames.push(cleanName);
  nameInput.value = "";
  nameInput.focus();
  renderDraftList();
});

participantsList.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-index]");
  if (!btn) return;
  const idx = Number(btn.dataset.index);
  draftNames.splice(idx, 1);
  renderDraftList();
});

generateLinkBtn.addEventListener("click", async () => {
  if (draftNames.length < 2) return;

  generateLinkBtn.disabled = true;
  generateLinkBtn.textContent = "Generando en servidor...";

  try {
    const res = await fetch("/api/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ participants: draftNames })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "No se pudo crear el sorteo.");
    }

    const encodedVault = encodeVaultToUrl(data.vault);
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("d", encodedVault);

    shareLinkInput.value = url.toString();
    shareBox.classList.remove("hidden");

    renderShareActions(data.participants, data.pins, shareLinkInput.value);
  } catch (err) {
    alert(err.message);
  } finally {
    generateLinkBtn.disabled = draftNames.length < 2;
    generateLinkBtn.textContent = "Generar enlace del sorteo";
  }
});

function renderShareActions(participants, pins, shareBaseUrl) {
  let summaryEl = document.querySelector("#pins-summary");
  if (!summaryEl) {
    summaryEl = document.createElement("div");
    summaryEl.id = "pins-summary";
    summaryEl.className = "share-box";
    shareBox.appendChild(summaryEl);
  }

  summaryEl.innerHTML = `
    <p class="hint"><strong>Enviar a cada amigo (los PINs se copian sin mostrarse aquí):</strong></p>
    <div id="friend-buttons" style="display:grid; gap:0.5rem; margin-top:0.6rem;"></div>
  `;

  const container = summaryEl.querySelector("#friend-buttons");

  participants.forEach((person) => {
    const pin = pins[person];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-ghost";
    btn.style.textAlign = "left";
    btn.textContent = `Copiar mensaje con PIN de ${person}`;

    btn.addEventListener("click", async () => {
      const msg = `¡Hola ${person}! Entra aquí para ver tu amigo secreto: ${shareBaseUrl} — Tu nombre en la lista es "${person}" y tu PIN es: ${pin}`;
      try {
        await navigator.clipboard.writeText(msg);
      } catch {
        prompt("Copia este mensaje para enviar:", msg);
      }
      btn.textContent = `✓ Mensaje copiado para ${person}`;
      setTimeout(() => {
        btn.textContent = `Copiar mensaje con PIN de ${person}`;
      }, 1800);
    });

    container.appendChild(btn);
  });
}

copyLinkBtn.addEventListener("click", async () => {
  if (!shareLinkInput.value) return;
  try {
    await navigator.clipboard.writeText(shareLinkInput.value);
    copyLinkBtn.textContent = "¡Copiado!";
    setTimeout(() => {
      copyLinkBtn.textContent = "Copiar";
    }, 1500);
  } catch {
    shareLinkInput.select();
    document.execCommand("copy");
  }
});

// --- MODO SORTEO ---
function ensurePinInputExists() {
  if (document.querySelector("#pin-input")) return;

  const label = document.createElement("label");
  label.setAttribute("for", "pin-input");
  label.textContent = "Tu PIN de 4 dígitos";

  const input = document.createElement("input");
  input.id = "pin-input";
  input.type = "password";
  input.inputMode = "numeric";
  input.pattern = "\\d{4}";
  input.maxLength = 4;
  input.placeholder = "Ej. 4829";
  input.autocomplete = "off";
  input.required = true;

  const submitBtn = pickForm.querySelector('button[type="submit"]');
  pickForm.insertBefore(label, submitBtn);
  pickForm.insertBefore(input, submitBtn);
}

function initDrawMode(vault) {
  activeVault = vault;
  creatorSection.classList.add("hidden");
  drawSection.classList.remove("hidden");
  ensurePinInputExists();

  if (!vault || !Array.isArray(vault.participants) || vault.participants.length < 2) {
    showRevealMessage("El enlace del sorteo está incompleto o dañado.", true);
    pickForm.classList.add("hidden");
    return;
  }

  renderDrawView(vault.participants);
}

function renderDrawView(participants) {
  groupCountEl.textContent = String(participants.length);
  drawParticipantsChips.innerHTML = "";

  participants.forEach((person) => {
    const chip = document.createElement("li");
    chip.className = "chip";
    chip.textContent = person;
    drawParticipantsChips.appendChild(chip);
  });

  whoSelect.innerHTML = `<option value="">Selecciona tu nombre...</option>`;
  participants.forEach((person) => {
    const opt = document.createElement("option");
    opt.value = person;
    opt.textContent = person;
    whoSelect.appendChild(opt);
  });
}

pickForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!activeVault) return;

  const selectedPerson = whoSelect.value;
  const pinInput = document.querySelector("#pin-input");
  const pin = pinInput ? pinInput.value.trim() : "";

  if (!selectedPerson || !/^\d{4}$/.test(pin)) {
    showRevealMessage("Selecciona tu nombre e ingresa un PIN válido de 4 dígitos.", true);
    return;
  }

  const submitBtn = pickForm.querySelector('button[type="submit"]');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "Verificando...";
  }

  try {
    const res = await fetch("/api/reveal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vault: activeVault,
        person: selectedPerson,
        pin
      })
    });

    const data = await res.json();
    if (!res.ok) {
      showRevealMessage(data.error || "No se pudo verificar el PIN.", true);
      return;
    }

    if (pinInput) pinInput.value = "";
    showRevealMessage(
      `<strong>${escapeHtml(data.person)}</strong>, te toca regalarle a <strong>${escapeHtml(data.target)}</strong>.`,
      false
    );
  } catch {
    showRevealMessage("Error de conexión con el servidor.", true);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Sortear / Ver qué me tocó";
    }
  }
});

resetCreatorBtn.addEventListener("click", () => {
  const cleanUrl = new URL(window.location.href);
  cleanUrl.search = "";
  window.location.href = cleanUrl.toString();
});

function showRevealMessage(html, isError) {
  revealBox.classList.remove("hidden", "error");
  if (isError) revealBox.classList.add("error");
  revealBox.innerHTML = html;
}

function escapeHtml(str) {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

(function bootstrap() {
  const params = new URLSearchParams(window.location.search);
  const encodedVault = params.get("d");

  if (encodedVault) {
    const vault = decodeVaultFromUrl(encodedVault);
    initDrawMode(vault);
  } else {
    renderDraftList();
  }
})();