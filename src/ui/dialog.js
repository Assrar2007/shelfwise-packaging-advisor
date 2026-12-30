import { esc } from "./html.js";

// Resolves to null when cancelled; otherwise the entered text, or true when there is no input.
export function askUser({ title, message, confirmLabel, danger = false, input = null }) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "dialog";
    dialog.setAttribute("aria-labelledby", "dialog-title");
    dialog.innerHTML = `<form method="dialog" novalidate><h2 id="dialog-title">${esc(title)}</h2><p>${esc(message)}</p>${input ? `<div class="field"><label for="dialog-input">${esc(input.label)}</label><input id="dialog-input" maxlength="120" value="${esc(input.value)}" aria-describedby="dialog-error"><span class="error-text" id="dialog-error" role="alert"></span></div>` : ""}<div class="row end"><button type="button" class="button button-outline" data-dialog-cancel>Cancel</button><button type="submit" class="button ${danger ? "button-danger" : "button-primary"}">${esc(confirmLabel)}</button></div></form>`;
    document.body.append(dialog);
    const field = dialog.querySelector("#dialog-input");
    const finish = (answer) => { dialog.close(); dialog.remove(); resolve(answer); };
    dialog.querySelector("[data-dialog-cancel]").addEventListener("click", () => finish(null));
    dialog.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      if (field && !field.value.trim()) {
        dialog.querySelector("#dialog-error").textContent = "Enter a name.";
        field.setAttribute("aria-invalid", "true");
        field.focus();
        return;
      }
      finish(field ? field.value.trim() : true);
    });
    dialog.addEventListener("cancel", (event) => { event.preventDefault(); finish(null); }); // Escape key
    dialog.showModal();
    if (field) field.select();
    else if (danger) dialog.querySelector("[data-dialog-cancel]").focus();
  });
}
