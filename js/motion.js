// Låter korten glida till sin nya plats när tavlan har ritats om.
// Tekniken kallas FLIP: mät var kortet var, mät var det hamnade, och animera skillnaden.
// Bara transform och opacity animeras, eftersom webbläsaren slipper räkna om sidans layout för dem.

const TIMING = { duration: 280, easing: "cubic-bezier(0.16, 1, 0.3, 1)" };

// Anropas innan tavlan ritas om. Funktionen som returneras anropas efteråt och startar animationerna.
export function rememberCards(board) {
  const before = new Map();
  for (const card of board.querySelectorAll(".card")) before.set(card.dataset.id, measure(card));

  return () => {
    // Mät alla kort först och animera sedan. Annars måste layouten räknas om för varje kort.
    const changes = [...board.querySelectorAll(".card")].map((card) => {
      return { card, from: before.get(card.dataset.id), to: measure(card) };
    });
    for (const { card, from, to } of changes) animateCard(card, from, to);
  };
}

function measure(card) {
  const { left, top, bottom } = card.getBoundingClientRect();
  return {
    left,
    top,
    pageTop: top + window.scrollY,
    isVisible: bottom > 0 && top < window.innerHeight,
    status: card.closest(".column").dataset.status,
  };
}

function animateCard(card, from, to) {
  if (!to.isVisible) return;

  const isNew = !from;
  const changedColumn = !isNew && from.status !== to.status;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (isNew || (changedColumn && reduceMotion)) {
    card.animate({ opacity: [0, 1] }, TIMING);
    return;
  }
  if (reduceMotion) return;

  const x = from.left - to.left;
  // Sidan kan ha rullat till det flyttade kortet. Det ska starta där man såg det på skärmen,
  // medan de andra bara ska glida så långt som de har flyttats på sidan.
  const y = changedColumn ? from.top - to.top : from.pageTop - to.pageTop;
  if (Math.abs(x) < 1 && Math.abs(y) < 1) return;

  const animation = card.animate({ transform: [`translate(${x}px, ${y}px)`, "none"] }, TIMING);
  if (changedColumn) {
    card.classList.add("moving"); // ligger över de andra korten på vägen
    animation.onfinish = () => card.classList.remove("moving");
  }
}
