// Kopplar ihop datan (store.js) med tavlan (board.js).
// Varje ändring går samma väg: ändra datan, spara, rita om.

import {
  STATUS_LABELS,
  closeMoveMenu,
  focusCard,
  focusColumn,
  renderBoard,
  renderColumnNav,
} from "./board.js";
import { rememberCards } from "./motion.js";
import {
  STORAGE_KEY,
  addApplication,
  isFirstVisit,
  load,
  moveApplication,
  needsExportReminder,
  parse,
  removeApplication,
  save,
  saveExportDate,
  saveIntroSeen,
  serialize,
  toDateString,
  updateApplication,
  validate,
} from "./store.js";

const board = document.querySelector("#board");
const topBar = document.querySelector("#top-bar");
const columnNav = document.querySelector("#column-nav");
const newButton = document.querySelector("#new-button");
const importFile = document.querySelector("#import-file");
const message = document.querySelector("#message");
const messageText = document.querySelector("#message-text");
const notice = document.querySelector("#notice");
const noticeText = document.querySelector("#notice-text");
const undoButton = document.querySelector("#undo-button");
const reminder = document.querySelector("#reminder");
const introDialog = document.querySelector("#intro-dialog");
const dialog = document.querySelector("#form-dialog");
const form = document.querySelector("#form");
const formTitle = document.querySelector("#form-title");
const formMessage = document.querySelector("#form-message");
const confirmDialog = document.querySelector("#confirm-dialog");
const confirmText = document.querySelector("#confirm-text");
const confirmNo = document.querySelector("#confirm-no");
const confirmYes = document.querySelector("#confirm-yes");

const REMINDER_TIME = 15_000; // millisekunder

let storage = getStorage();
let applications = [];
let undoList = null; // listan som den såg ut före den senaste ändringen, om den går att ångra
let undoId = null; // kortet som ändrades
let editingId = null; // null betyder att formuläret skapar en ny ansökan
let savedForm = ""; // formulärets innehåll när det öppnades

start();

function start() {
  newButton.addEventListener("click", () => openForm());
  form.addEventListener("submit", submitForm);
  document.querySelector("#cancel-button").addEventListener("click", closeForm);
  document.querySelector("#close-button").addEventListener("click", closeForm);
  // Escape stänger annars formuläret direkt. Webbläsaren låter oss bara stoppa det ibland via cancel,
  // så tangenten fångas först. cancel behövs ändå, för bakåtgesten på Android.
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") confirmClose(event);
  });
  dialog.addEventListener("cancel", confirmClose);
  document.querySelector("#message-close").addEventListener("click", () => {
    message.hidden = true;
    keepFocusVisible();
  });
  undoButton.addEventListener("click", undoChange);
  document.querySelector("#notice-close").addEventListener("click", hideNotice);
  document.querySelector("#reminder-export").addEventListener("click", exportApplications);
  document.querySelector("#reminder-close").addEventListener("click", hideReminder);
  introDialog.addEventListener("close", finishIntro);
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
  if (needsExportReminder(applications, storage)) showReminder();
  if (isFirstVisit(storage)) introDialog.showModal();
}

// Körs hur introt än stängs. returnValue är värdet på knappen man klickade på, och tomt för Escape.
function finishIntro() {
  saveIntroSeen(storage);
  if (introDialog.returnValue === "add") openForm();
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
  hideNotice();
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
  renderColumnNav(columnNav, applications);
}

// Alla ändringar av datan går genom den här funktionen. Returnerar om det gick att spara.
function commit(nextApplications) {
  applications = nextApplications;
  hideNotice();
  const saved = save(applications, storage);
  const animateCards = rememberCards(board);
  render();
  requestAnimationFrame(animateCards); // precis innan nästa bild, när sidan också har rullat klart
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
  if (saved) {
    const { company, date } = findApplication(id);
    const oldDate = before.find((application) => application.id === id).date;
    const dateText = date === oldDate ? "" : ` Datum satt till ${date}.`;
    showNotice(`${company} flyttad till ${STATUS_LABELS[status]}.${dateText}`, before, id);
  }
  focusCard(board, id);
}

// Hela listan från före ändringen läggs tillbaka, så att även plats, datum och historik återställs.
// Det är säkert eftersom nästa ändring alltid tar bort möjligheten att ångra.
function undoChange() {
  const id = undoId;
  commit(undoList);
  focusCard(board, id);
}

// Berättar vad som hände. Skickas listan från före ändringen med går det att ångra.
function showNotice(text, before = null, id = null) {
  undoList = before;
  undoId = id;
  noticeText.textContent = text;
  undoButton.hidden = before === null;
  notice.hidden = false;
  keepFocusVisible();
}

function hideNotice() {
  undoList = null;
  notice.hidden = true;
  keepFocusVisible();
}

async function removeCard(id) {
  const { company, role, status } = findApplication(id);
  if (!(await askUser(`Ta bort ansökan till ${company} (${role})?`, "Ta bort"))) return;

  const before = applications;
  const inColumn = before.filter((application) => application.status === status);
  const index = inColumn.findIndex((application) => application.id === id);
  const neighbor = inColumn[index + 1] ?? inColumn[index - 1];

  const saved = commit(removeApplication(before, id));
  if (saved) showNotice(`${company} borttagen.`, before, id);

  // Stanna kvar på samma ställe på tavlan när kortet försvinner.
  if (neighbor) focusCard(board, neighbor.id);
  else focusColumn(board, status);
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
  savedForm = readForm();
  dialog.showModal();
}

function confirmClose(event) {
  event.preventDefault();
  closeForm();
}

// Stänger formuläret, men frågar först om något är ändrat.
async function closeForm() {
  const isChanged = readForm() !== savedForm;
  if (isChanged && !(await askUser("Kasta det du har skrivit?", "Kasta", "Fortsätt skriva"))) return;
  dialog.close();
}

function readForm() {
  return JSON.stringify(Object.fromEntries(new FormData(form)));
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
    const saved = commit(updateApplication(applications, editingId, fields));
    if (saved) showNotice(`${fields.company.trim()} sparad.`);
    focusCard(board, editingId);
  } else {
    const saved = commit(addApplication(applications, fields));
    const [added] = applications; // en ny ansökan läggs alltid först
    if (saved) showNotice(`${added.company} tillagd i ${STATUS_LABELS[added.status]}.`);
    focusCard(board, added.id);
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

  saveExportDate(storage);
  hideReminder();
}

function showReminder() {
  reminder.hidden = false;
  setTimeout(hideUnusedReminder, REMINDER_TIME);
}

// Rutan ska inte försvinna precis när man är på väg att klicka i den.
function hideUnusedReminder() {
  if (reminder.matches(":hover, :focus-within")) setTimeout(hideUnusedReminder, 1000);
  else hideReminder();
}

function hideReminder() {
  reminder.hidden = true;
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

  const before = applications;
  const saved = commit(imported);
  saveExportDate(storage); // ansökningarna finns ju redan i filen
  hideReminder();
  if (saved) showNotice(`Importen är klar. Antal ansökningar: ${imported.length}.`, before);
}

// Visar en fråga och väntar på svaret. Webbläsarens confirm() pausar hela sidan, och då missar
// tavlan ändringar från andra fönster och kan skriva över dem. En <dialog> pausar ingenting.
function askUser(question, yesLabel, noLabel = "Avbryt") {
  confirmText.textContent = question;
  confirmYes.textContent = yesLabel;
  confirmNo.textContent = noLabel;
  confirmDialog.returnValue = ""; // Escape lämnar värdet tomt, vilket räknas som nej
  confirmDialog.showModal();

  return new Promise((resolve) => {
    confirmDialog.onclose = () => {
      if (confirmDialog.open) return; // en sen händelse från förra frågan
      resolve(confirmDialog.returnValue === "yes");
    };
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
  style.scrollPaddingTop = `${topBar.offsetHeight + margin}px`;
  style.scrollPaddingBottom = `${notice.offsetHeight + margin}px`; // höjden är 0 när rutan är dold
}

function findApplication(id) {
  return applications.find((application) => application.id === id);
}
