// Ritar tavlan från listan med ansökningar. Filen ändrar aldrig datan själv,
// utan meddelar main.js genom funktionerna i handlers.

import { STATUSES } from "./store.js";

const STATUS_LABELS = {
  todo: "Att söka",
  applied: "Skickad",
  interview: "Intervju",
  closed: "Avslutad",
};

// handlers = { onMove(id, status), onEdit(id), onRemove(id) }
export function renderBoard(container, applications, handlers) {
  const columns = STATUSES.map((status) => {
    const inColumn = applications.filter((application) => application.status === status);
    return createColumn(status, inColumn, handlers);
  });
  container.replaceChildren(...columns);
}

// Tavlan ritas om vid varje ändring, så fokus måste sättas på det nya kortet.
export function focusCard(container, id) {
  const card = [...container.querySelectorAll(".card")].find((item) => item.dataset.id === id);
  card?.querySelector("summary").focus();
}

function createColumn(status, applications, handlers) {
  const column = createElement("section", "column");
  column.dataset.status = status;

  const heading = createElement("h2", "", `${STATUS_LABELS[status]} (${applications.length})`);
  heading.id = `column-${status}`;
  column.setAttribute("aria-labelledby", heading.id);
  column.append(heading);

  if (applications.length === 0) {
    column.append(createElement("p", "empty", "Inga ansökningar"));
  }
  column.append(...applications.map((application) => createCard(application, handlers)));

  return column;
}

function createCard(application, handlers) {
  const card = createElement("article", "card");
  card.dataset.id = application.id;

  card.append(createElement("h3", "", application.company));
  card.append(createElement("p", "role", application.role));
  if (application.url) card.append(createLink(application.url));
  if (application.date) card.append(createElement("p", "date", application.date));
  if (application.notes) card.append(createElement("p", "notes", application.notes));
  card.append(createMoveMenu(application, handlers.onMove));

  const actions = createElement("div", "card-actions");
  actions.append(
    createCardButton("Ändra", application, () => handlers.onEdit(application.id)),
    createCardButton("Ta bort", application, () => handlers.onRemove(application.id))
  );
  card.append(actions);

  return card;
}

function createLink(url) {
  const link = createElement("a", "", "Annons ↗");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener";
  return link;
}

// Menyn är ett <details>-element. Webbläsaren sköter då öppna, stäng och tangentbord.
function createMoveMenu(application, onMove) {
  const menu = createElement("details", "move-menu");
  menu.name = "move-menu"; // samma namn på alla gör att bara en meny är öppen åt gången

  const summary = createElement("summary", "", "Flytta till");
  summary.setAttribute("aria-label", `Flytta till, ${application.company}`);

  const options = createElement("div", "move-options");
  for (const status of STATUSES) {
    if (status === application.status) continue;
    const button = createElement("button", "", STATUS_LABELS[status]);
    button.type = "button";
    button.addEventListener("click", () => onMove(application.id, status));
    options.append(button);
  }

  menu.append(summary, options);
  return menu;
}

function createCardButton(label, application, onClick) {
  const button = createElement("button", "", label);
  button.type = "button";
  // Skärmläsare behöver höra vilket kort knappen hör till.
  button.setAttribute("aria-label", `${label}, ${application.company}`);
  button.addEventListener("click", onClick);
  return button;
}

// textContent visar texten som den är. innerHTML hade kunnat köra kod som någon skrivit in.
function createElement(tag, className, text = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}
