// Kopplar ihop datan (store.js) med tavlan (board.js).
// Varje ändring går samma väg: ändra datan, spara, rita om.

import { STATUS_LABELS, closeMoveMenu, focusCard, renderBoard } from "./board.js";
import {
  STORAGE_KEY,
  addApplication,
  load,
  moveApplication,
  parse,
  removeApplication,
  save,
  serialize,
  toDateString,
  updateApplication,
  validate,
} from "./store.js";

const board = document.querySelector("#board");
const newButton = document.querySelector("#new-button");
const importFile = document.querySelector("#import-file");
const message = document.querySelector("#message");
const messageText = document.querySelector("#message-text");
const undoBox = document.querySelector("#undo");
const undoText = document.querySelector("#undo-text");
const dialog = document.querySelector("#form-dialog");
const form = document.querySelector("#form");
const formTitle = document.querySelector("#form-title");
const formMessage = document.querySelector("#form-message");
const confirmDialog = document.querySelector("#confirm-dialog");
const confirmText = document.querySelector("#confirm-text");
const confirmYes = document.querySelector("#confirm-yes");

let storage = getStorage();
let applications = [];
let lastMove = null; // { id, before }: senaste flytten och listan som den såg ut innan
let editingId = null; // null betyder att formuläret skapar en ny ansökan

start();

function start() {
  newButton.addEventListener("click", () => openForm());
  form.addEventListener("submit", submitForm);
  document.querySelector("#cancel-button").addEventListener("click", () => dialog.close());
  document.querySelector("#close-button").addEventListener("click", () => dialog.close());
  document.querySelector("#message-close").addEventListener("click", () => {
    message.hidden = true;
    keepFocusVisible();
  });
  document.querySelector("#undo-button").addEventListener("click", undoMove);
  document.querySelector("#undo-close").addEventListener("click", hideUndo);
  window.addEventListener("resize", keepFocusVisible);
  document.querySelector("#export-button").addEventListener("click", exportApplications);
  document.querySelector("#import-button").addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", importApplications);

  // pointerup gäller både mus och pekskärm, men kommer inte när man rullar sidan med fingret.
  document.addEventListener("pointerup", (event) => closeMoveMenu(board, event.target));

  // Händelsen kommer bara när en annan flik har ändrat lagringen. key är null om allt rensades.
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY || event.key === null) loadApplications();
  });

  // Utan det här kan webbläsaren öppna en fil som släpps på sidan, i stället för tavlan.
  for (const eventName of ["dragover", "drop"]) {
    window.addEventListener(eventName, (event) => {
      if (event.dataTransfer.types.includes("Files")) event.preventDefault();
    });
  }

  loadApplications();
}

// Webbläsaren kan blockera localStorage helt. Då fungerar tavlan ändå, men ingenting sparas.
function getStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function loadApplications() {
  const result = load(storage);
  applications = result.applications;
  hideUndo();
  render();

  if (result.problem === "corrupt") {
    showMessage(
      "Dina sparade ansökningar gick inte att läsa, så tavlan är tom. Originalet finns kvar i webbläsarens lagring under namnet jobbjakt-backup."
    );
  }
  if (result.problem === "backup-failed") {
    storage = null; // stoppar all sparning, så att originalet inte skrivs över
    showMessage(
      "Dina sparade ansökningar gick inte att läsa, och det fanns inte plats för en säkerhetskopia. Originalet lämnas orört, så inget nytt sparas. Exportera det du lägger till."
    );
  }
  if (result.problem === "unavailable") {
    showMessage(
      "Webbläsaren ger inte tillgång till lagringen. Det du lägger till försvinner när sidan stängs, om du inte exporterar först."
    );
  }
}

function render() {
  renderBoard(board, applications, { onAdd: () => openForm(), onMove: moveCard, onEdit: openForm, onRemove: removeCard });
}

// Alla ändringar av datan går genom den här funktionen. Returnerar om det gick att spara.
function commit(nextApplications) {
  applications = nextApplications;
  hideUndo();
  const saved = save(applications, storage);
  render();
  if (!saved) {
    showMessage("Ändringen kunde inte sparas. Exportera dina ansökningar så att du inte förlorar dem.");
  }
  return saved;
}

function moveCard(id, status) {
  const before = applications;
  const after = moveApplication(before, id, status);
  if (after === before) return; // kortet släpptes i samma kolumn

  const saved = commit(after);
  if (saved) showUndo(id, before);
  focusCard(board, id);
}

// Hela listan från före flytten läggs tillbaka, så att även plats, datum och historik återställs.
// Det är säkert eftersom varje annan ändring tar bort möjligheten att ångra.
function undoMove() {
  const { id, before } = lastMove;
  commit(before);
  focusCard(board, id);
}

function showUndo(id, before) {
  lastMove = { id, before };
  const { company, status, date } = findApplication(id);
  const oldDate = before.find((application) => application.id === id).date;

  undoText.textContent = `${company} flyttad till ${STATUS_LABELS[status]}.`;
  if (date !== oldDate) undoText.textContent += ` Datum satt till ${date}.`;
  undoBox.hidden = false;
  keepFocusVisible();
}

function hideUndo() {
  lastMove = null;
  undoBox.hidden = true;
  keepFocusVisible();
}

async function removeCard(id) {
  const { company, role } = findApplication(id);
  if (!(await askUser(`Ta bort ansökan till ${company} (${role})?`, "Ta bort"))) return;
  commit(removeApplication(applications, id));
  newButton.focus();
}

function openForm(id = null) {
  editingId = id;
  form.reset();
  showErrors({});
  formMessage.textContent = "";
  formTitle.textContent = id ? "Ändra ansökan" : "Ny ansökan";

  if (id) {
    const application = findApplication(id);
    for (const name of ["company", "role", "url", "date", "notes", "status"]) {
      form.elements[name].value = application[name];
    }
  }
  dialog.showModal();
}

function submitForm(event) {
  event.preventDefault();

  const fields = Object.fromEntries(new FormData(form));
  const errors = validate(fields);
  // Ett halvt ifyllt datum läses som tomt, så det måste kontrolleras i själva fältet.
  if (form.elements.date.validity.badInput) errors.date = "Fyll i hela datumet.";
  showErrors(errors);

  const [firstInvalid] = Object.keys(errors);
  if (firstInvalid) {
    form.elements[firstInvalid].focus();
    return;
  }

  if (editingId && !findApplication(editingId)) {
    formMessage.textContent =
      "Ansökan har tagits bort i en annan flik. Kopiera din text och lägg in den som en ny ansökan om du vill ha den kvar.";
    return;
  }

  dialog.close();
  if (editingId) {
    commit(updateApplication(applications, editingId, fields));
    focusCard(board, editingId);
  } else {
    commit(addApplication(applications, fields));
  }
}

function showErrors(errors) {
  for (const name of ["company", "role", "url", "date"]) {
    document.querySelector(`#${name}-error`).textContent = errors[name] ?? "";
    form.elements[name].setAttribute("aria-invalid", name in errors);
  }
}

function exportApplications() {
  const file = new Blob([serialize(applications)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = `findworkhelper-${toDateString(new Date())}.json`;
  link.click();
  // Vänta lite, så att nedladdningen hinner starta innan adressen slutar fungera.
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function importApplications() {
  const [file] = importFile.files;
  if (!file) return;

  let imported;
  try {
    imported = parse(await file.text());
  } catch {
    showMessage("Filen gick inte att importera. Välj en fil som är exporterad från FindWorkHelper. Dina ansökningar är oförändrade.");
    return;
  } finally {
    importFile.value = ""; // så att samma fil går att välja igen
  }

  // Fråga igen om antalet ändrades i ett annat fönster medan frågan visades.
  let count;
  do {
    count = applications.length;
    const question = `Antal ansökningar nu: ${count}. Efter importen: ${imported.length}. Allt på tavlan ersätts. Vill du fortsätta?`;
    if (!(await askUser(question, "Ersätt allt"))) return;
  } while (applications.length !== count);

  commit(imported);
}

// Visar en fråga och väntar på svaret. Webbläsarens confirm() pausar hela sidan, och då missar
// tavlan ändringar från andra fönster och kan skriva över dem. En <dialog> pausar ingenting.
function askUser(question, yesLabel) {
  confirmText.textContent = question;
  confirmYes.textContent = yesLabel;
  confirmDialog.returnValue = ""; // Escape lämnar värdet tomt, vilket räknas som nej
  confirmDialog.showModal();

  return new Promise((resolve) => {
    const answer = () => resolve(confirmDialog.returnValue === "yes");
    confirmDialog.addEventListener("close", answer, { once: true });
  });
}

function showMessage(text) {
  messageText.textContent = text;
  message.hidden = false;
  keepFocusVisible();
}

// Rutorna ligger kvar på skärmen när man rullar. scroll-padding säger åt webbläsaren hur mycket
// plats de tar, så att det man hoppar till med Tab aldrig hamnar bakom dem.
function keepFocusVisible() {
  const { style } = document.documentElement;
  const margin = 24;
  style.scrollPaddingTop = message.hidden ? "" : `${message.offsetHeight + margin}px`;
  style.scrollPaddingBottom = undoBox.hidden ? "" : `${undoBox.offsetHeight + margin}px`;
}

function findApplication(id) {
  return applications.find((application) => application.id === id);
}
