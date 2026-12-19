// Kopplar ihop datan (store.js) med tavlan (board.js).
// Varje ändring går samma väg: ändra datan, spara, rita om.

import { focusCard, renderBoard } from "./board.js";
import {
  addApplication,
  load,
  moveApplication,
  removeApplication,
  save,
  updateApplication,
  validate,
} from "./store.js";

const board = document.querySelector("#board");
const newButton = document.querySelector("#new-button");
const message = document.querySelector("#message");
const messageText = document.querySelector("#message-text");
const dialog = document.querySelector("#form-dialog");
const form = document.querySelector("#form");
const formTitle = document.querySelector("#form-title");
const formMessage = document.querySelector("#form-message");

const storage = getStorage();
let applications = [];
let editingId = null; // null betyder att formuläret skapar en ny ansökan

start();

function start() {
  newButton.addEventListener("click", () => openForm());
  form.addEventListener("submit", submitForm);
  document.querySelector("#cancel-button").addEventListener("click", () => dialog.close());
  document.querySelector("#message-close").addEventListener("click", () => {
    message.hidden = true;
  });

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
  render();

  if (result.problem === "corrupt") {
    showMessage(
      "Dina sparade ansökningar gick inte att läsa, så tavlan är tom. Originalet finns kvar i webbläsarens lagring under namnet jobbjakt-backup."
    );
  }
  if (result.problem === "unavailable") {
    showMessage(
      "Webbläsaren ger inte tillgång till lagringen. Det du lägger till försvinner när sidan stängs, om du inte exporterar först."
    );
  }
}

function render() {
  renderBoard(board, applications, { onMove: moveCard, onEdit: openForm, onRemove: removeCard });
}

// Alla ändringar av datan går genom den här funktionen.
function commit(nextApplications) {
  applications = nextApplications;
  const saved = save(applications, storage);
  render();
  if (!saved) {
    showMessage("Ändringen kunde inte sparas. Exportera dina ansökningar så att du inte förlorar dem.");
  }
}

function moveCard(id, status) {
  commit(moveApplication(applications, id, status));
  focusCard(board, id);
}

function removeCard(id) {
  const { company, role } = findApplication(id);
  if (!confirm(`Ta bort ansökan till ${company} (${role})?`)) return;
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

function showMessage(text) {
  message.hidden = false;
  messageText.textContent = text;
}

function findApplication(id) {
  return applications.find((application) => application.id === id);
}
