// Ritar tavlan från listan med ansökningar. Filen ändrar aldrig datan själv,
// utan meddelar main.js genom funktionerna i handlers.

import { STATUSES } from "./store.js";

export const STATUS_LABELS = {
  todo: "Att söka",
  applied: "Skickad",
  interview: "Intervju",
  closed: "Avslutad",
};

// En egen typ gör att kolumnerna bara reagerar på kort, inte på filer eller text som dras in.
const CARD_TYPE = "application/x-findworkhelper-id";

let dragged = null; // { card, x, y }: kortet som dras och var på sidan man tog tag i det

// handlers = { onAdd(), onMove(id, status), onEdit(id), onRemove(id) }
export function renderBoard(container, applications, handlers) {
  const columns = STATUSES.map((status) => {
    const inColumn = applications.filter((application) => application.status === status);
    return createColumn(status, inColumn, handlers);
  });
  if (applications.length === 0) showWelcome(columns[0], handlers.onAdd);
  container.replaceChildren(...columns);
}

// Länkar till kolumnerna, för mobil där de ligger under varandra.
export function renderColumnNav(container, applications) {
  const links = STATUSES.map((status) => {
    const count = applications.filter((application) => application.status === status).length;
    const link = createElement("a", "", `${STATUS_LABELS[status]} `);
    link.href = `#column-${status}`;
    link.append(createElement("strong", "", count));
    return link;
  });
  container.replaceChildren(...links);
}

// Tavlan ritas om vid varje ändring, så fokus måste sättas på det nya kortet.
export function focusCard(container, id) {
  const card = [...container.querySelectorAll(".card")].find((item) => item.dataset.id === id);
  if (!card) return;
  card.querySelector("summary").focus({ preventScroll: true });
  card.scrollIntoView({ block: "nearest" }); // visa hela kortet, inte bara knappen
}

export function focusColumn(container, status) {
  container.querySelector(`#column-${status}`).focus();
}

// Stänger den öppna flyttmenyn om target, det man klickade på, ligger utanför den.
export function closeMoveMenu(container, target) {
  const menu = container.querySelector(".move-menu[open]");
  if (menu && !menu.contains(target)) menu.open = false;
}

// På en helt tom tavla visar första kolumnen hur man börjar.
function showWelcome(column, onAdd) {
  const text = "Lägg till ett jobb du vill söka. Allt sparas bara i den här webbläsaren.";
  const button = createElement("button", "", "Lägg till en ansökan");
  button.type = "button";
  button.addEventListener("click", onAdd);
  column.querySelector(".empty").replaceWith(createElement("p", "", text), button);
}

function createColumn(status, applications, handlers) {
  const column = createElement("section", "column");
  column.dataset.status = status;

  const heading = createElement("h2", "", `${STATUS_LABELS[status]} (${applications.length})`);
  heading.id = `column-${status}`;
  heading.tabIndex = -1; // gör att rubriken kan få fokus från koden, men inte med Tab
  column.setAttribute("aria-labelledby", heading.id);
  column.append(heading);

  if (applications.length === 0) {
    column.append(createElement("p", "empty", "Inga ansökningar"));
  }
  column.append(...applications.map((application) => createCard(application, handlers)));
  acceptDroppedCards(column, handlers.onMove);

  return column;
}

function acceptDroppedCards(column, onMove) {
  const isCard = (event) => event.dataTransfer.types.includes(CARD_TYPE);

  column.addEventListener("dragover", (event) => {
    if (!isCard(event)) return;
    event.preventDefault(); // utan det här tillåter webbläsaren inte att kortet släpps
    column.classList.add("drag-over");
  });

  column.addEventListener("dragleave", (event) => {
    // dragleave kommer också när pekaren går över något inuti kolumnen. Då ska markeringen vara kvar.
    if (!column.contains(event.relatedTarget)) column.classList.remove("drag-over");
  });

  column.addEventListener("drop", (event) => {
    if (!isCard(event)) return;
    event.preventDefault();
    column.classList.remove("drag-over");
    if (dragged && !column.contains(dragged.card)) {
      // Lägg kortet vid pekaren, så att det glider till sin plats därifrån.
      const x = event.pageX - dragged.x;
      const y = event.pageY - dragged.y;
      dragged.card.style.transform = `translate(${x}px, ${y}px)`;
    }
    onMove(event.dataTransfer.getData(CARD_TYPE), column.dataset.status);
  });
}

function createCard(application, handlers) {
  const card = createElement("article", "card");
  card.dataset.id = application.id;
  card.draggable = true;
  card.addEventListener("dragstart", (event) => {
    event.dataTransfer.setData(CARD_TYPE, application.id);
    event.dataTransfer.effectAllowed = "move";
    dragged = { card, x: event.pageX, y: event.pageY };
    // Vänta en bild, annars tonas även bilden av kortet som följer med pekaren.
    requestAnimationFrame(() => card.classList.add("dragging"));
  });
  card.addEventListener("dragend", () => {
    dragged = null;
    card.classList.remove("dragging");
  });

  card.append(createElement("h3", "", application.company));
  card.append(createElement("p", "role", application.role));

  if (application.date || application.url) {
    const details = createElement("div", "card-details");
    if (application.date) details.append(createElement("p", "date", `Sökt ${application.date}`));
    if (application.url) details.append(createLink(application.url));
    card.append(details);
  }
  if (application.notes) card.append(createElement("p", "notes", application.notes));

  const removeButton = createCardButton("Ta bort", application, () => handlers.onRemove(application.id));
  removeButton.classList.add("remove");

  const actions = createElement("div", "card-actions");
  actions.append(
    createMoveMenu(application, handlers.onMove),
    createCardButton("Ändra", application, () => handlers.onEdit(application.id)),
    removeButton
  );
  card.append(actions);

  return card;
}

function createLink(url) {
  const link = createElement("a", "", "Annons ↗");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener";
  link.draggable = false; // annars dras länken i stället för kortet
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
  menu.addEventListener("toggle", () => {
    if (menu.open) options.scrollIntoView({ block: "nearest" });
  });
  return menu;
}

function createCardButton(label, application, onClick) {
  const button = createElement("button", "quiet", label);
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
