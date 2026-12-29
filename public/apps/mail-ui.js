// Contextual Mail & Relay (`mail`) — Zero standalone inbox UI.
// Emails are created strictly from inside each item's embedded chat pane alongside item activities.
// This lightweight module registers transport edit specs for `mail.provider`.

function registerMailUI() {
  const ui = window.SovereignCellUI;
  if (!ui) return;

  ui.registerEntityUpdateSpec?.("mail.provider", {
    intentId: "mail.registerProvider",
    idField: "providerId",
  });
}

registerMailUI();
