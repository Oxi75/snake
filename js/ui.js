// Kleine Dialog-Helfer im Windows-Stil (Ersatz für MessageDlg).

function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  Object.assign(e, props);
  for (const c of children) e.append(c);
  return e;
}

/**
 * Zeigt einen modalen Dialog.
 * @param {string} title
 * @param {string|Node} body
 * @param {Array<{label: string, value: any, default?: boolean}>} buttons
 * @param {HTMLInputElement} [input]  optionales Eingabefeld (Wert wird bei OK zurückgegeben)
 */
export function dialog(title, body, buttons = [{ label: 'OK', value: true, default: true }], input = null) {
  return new Promise((resolve) => {
    const dlg = el('dialog', { className: 'win-dialog' });
    const bar = el('div', { className: 'titlebar' }, el('span', { textContent: title }));
    const content = el('div', { className: 'dialog-body' });
    if (typeof body === 'string') {
      for (const para of body.split('\n')) content.append(el('p', { textContent: para }));
    } else content.append(body);
    if (input) content.append(input);
    const row = el('div', { className: 'dialog-buttons' });
    let result = buttons.find((b) => b.value === false || b.value === null)?.value ?? null;
    for (const b of buttons) {
      const btn = el('button', { type: 'button', className: 'win-btn', textContent: b.label });
      btn.addEventListener('click', () => {
        result = b.value === true && input ? input.value : b.value;
        dlg.close();
      });
      if (b.default) btn.dataset.default = '1';
      row.append(btn);
    }
    if (input) {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); row.querySelector('[data-default]')?.click(); }
      });
    }
    dlg.append(bar, content, row);
    dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
    document.body.append(dlg);
    dlg.showModal();
    (input || row.querySelector('[data-default]') || row.querySelector('button'))?.focus();
  });
}

export const alertBox = (text, title = 'Snake') => dialog(title, text);

export const confirmBox = (text, title = 'Bestätigen') =>
  dialog(title, text, [{ label: 'Ja', value: true, default: true }, { label: 'Nein', value: false }]);

export function promptBox(text, value = '', { title = 'Eingabe', maxLength = 25 } = {}) {
  const input = el('input', { type: 'text', value, maxLength, className: 'win-input' });
  queueMicrotask(() => input.select());
  return dialog(title, text, [{ label: 'OK', value: true, default: true }, { label: 'Abbrechen', value: null }], input);
}
