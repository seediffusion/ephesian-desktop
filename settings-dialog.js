(() => {
  const existing = document.getElementById('ephesian-settings-dialog');
  if (existing) {
    if (!existing.open) existing.showModal();
    existing.querySelector('#ephesian-settings-server-url')?.focus();
    return;
  }

  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const style = document.createElement('style');
  style.id = 'ephesian-settings-style';
  style.textContent = `
    #ephesian-settings-dialog {
      width: min(560px, calc(100vw - 32px));
      max-height: calc(100vh - 32px);
      border: 1px solid #d9deea;
      border-radius: 6px;
      padding: 0;
      background: #ffffff;
      color: #172033;
      font: 15px/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    #ephesian-settings-dialog::backdrop {
      background: rgba(15, 23, 42, 0.55);
    }
    #ephesian-settings-dialog * {
      box-sizing: border-box;
    }
    #ephesian-settings-dialog .settings-inner {
      padding: 24px;
    }
    #ephesian-settings-dialog h2 {
      margin: 0 0 18px;
      font-size: 1.35rem;
      line-height: 1.2;
      color: #172033;
    }
    #ephesian-settings-dialog h3 {
      margin: 0 0 12px;
      font-size: 1rem;
      color: #172033;
    }
    #ephesian-settings-dialog form {
      display: grid;
      gap: 18px;
    }
    #ephesian-settings-dialog label {
      display: block;
      font-weight: 600;
      margin-bottom: 6px;
      color: #172033;
    }
    #ephesian-settings-dialog input {
      width: 100%;
      border: 1px solid #d9deea;
      border-radius: 6px;
      padding: 9px 10px;
      background: #ffffff;
      color: #172033;
      font: inherit;
    }
    #ephesian-settings-dialog input[aria-invalid="true"] {
      border-color: #a23636;
    }
    #ephesian-settings-dialog button {
      border: 1px solid #d9deea;
      border-radius: 6px;
      background: #ffffff;
      color: #172033;
      padding: 8px 12px;
      font: inherit;
      cursor: pointer;
    }
    #ephesian-settings-dialog button.primary {
      border-color: #126c6a;
      background: #126c6a;
      color: #ffffff;
    }
    #ephesian-settings-dialog button:focus-visible,
    #ephesian-settings-dialog input:focus-visible {
      outline: 3px solid rgba(18, 108, 106, 0.45);
      outline-offset: 2px;
    }
    #ephesian-settings-dialog .help {
      color: #5b6475;
      margin: 6px 0 0;
      font-size: 0.93rem;
    }
    #ephesian-settings-dialog .error {
      color: #a23636;
      margin-top: 6px;
    }
    #ephesian-settings-dialog .actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      flex-wrap: wrap;
      padding-top: 8px;
    }
    #ephesian-settings-dialog .status {
      min-height: 1.5em;
      color: #5b6475;
    }
    #ephesian-settings-dialog .panel {
      border: 1px solid #d9deea;
      border-radius: 6px;
      background: #ffffff;
      padding: 14px;
    }
    @media (prefers-color-scheme: dark) {
      #ephesian-settings-dialog {
        border-color: #303947;
        background: #181f29;
        color: #eef2f7;
      }
      #ephesian-settings-dialog h2,
      #ephesian-settings-dialog h3,
      #ephesian-settings-dialog label {
        color: #eef2f7;
      }
      #ephesian-settings-dialog input,
      #ephesian-settings-dialog button,
      #ephesian-settings-dialog .panel {
        border-color: #303947;
        background: #181f29;
        color: #eef2f7;
      }
      #ephesian-settings-dialog button.primary {
        border-color: #44aaa5;
        background: #44aaa5;
        color: #071314;
      }
      #ephesian-settings-dialog .help,
      #ephesian-settings-dialog .status {
        color: #b2bdcc;
      }
      #ephesian-settings-dialog .error {
        color: #ffb4ab;
      }
    }
  `;

  const dialog = document.createElement('dialog');
  dialog.id = 'ephesian-settings-dialog';
  dialog.setAttribute('aria-labelledby', 'ephesian-settings-title');
  dialog.innerHTML = `
    <div class="settings-inner">
      <h2 id="ephesian-settings-title">Settings</h2>
      <form id="ephesian-settings-form" method="dialog">
        <section class="panel" aria-labelledby="ephesian-settings-server-heading">
          <h3 id="ephesian-settings-server-heading">Server</h3>
          <label for="ephesian-settings-server-url">Ephesian server URL</label>
          <input id="ephesian-settings-server-url" type="url" required autocomplete="url" spellcheck="false" aria-describedby="ephesian-settings-server-help ephesian-settings-server-error">
          <p id="ephesian-settings-server-help" class="help">Use the web address for the Ephesian server this desktop app should open.</p>
          <p id="ephesian-settings-server-error" class="error" role="alert" hidden></p>
        </section>

        <section class="panel" aria-labelledby="ephesian-settings-local-heading">
          <h3 id="ephesian-settings-local-heading">Local data</h3>
          <p class="help">Ephesian Desktop stores settings, browser profile data, and offline metadata in the app-data folder.</p>
          <button type="button" id="ephesian-settings-open-data">Open app-data folder</button>
        </section>

        <p id="ephesian-settings-status" class="status" role="status" aria-live="polite"></p>

        <div class="actions">
          <button type="button" id="ephesian-settings-restore-default">Restore default server</button>
          <button type="button" id="ephesian-settings-cancel">Cancel</button>
          <button class="primary" type="submit">Save</button>
        </div>
      </form>
    </div>
  `;

  const serverUrl = dialog.querySelector('#ephesian-settings-server-url');
  const serverError = dialog.querySelector('#ephesian-settings-server-error');
  const status = dialog.querySelector('#ephesian-settings-status');
  const form = dialog.querySelector('#ephesian-settings-form');
  let defaultServerUrl = 'https://ephesian.seedy.cc';

  function setError(message) {
    serverError.textContent = message;
    serverError.hidden = !message;
    if (message) serverUrl.setAttribute('aria-invalid', 'true');
    else serverUrl.removeAttribute('aria-invalid');
  }

  function normalize(value) {
    const raw = String(value || '').trim();
    const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
    const url = new URL(withScheme);
    if (!/^https?:$/.test(url.protocol)) throw new Error('Use an http or https URL.');
    url.hash = '';
    return url.toString().replace(/\/$/, '');
  }

  function closeAsCancel() {
    dialog.close('cancel');
  }

  dialog.addEventListener('close', () => {
    dialog.remove();
    style.remove();
    if (previousFocus?.isConnected) previousFocus.focus();
  });

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeAsCancel();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError('');
    let normalized;
    try {
      normalized = normalize(serverUrl.value);
    } catch (err) {
      setError(err.message || 'Enter a valid server URL.');
      serverUrl.focus();
      return;
    }

    const result = await window.ephesianDesktop.saveSettings({ serverUrl: normalized });
    if (!result?.ok) {
      setError(result?.error || 'Settings could not be saved.');
      serverUrl.focus();
      return;
    }

    status.textContent = result.ignoredBecauseEnvironmentOverride
      ? 'Saved, but EPHESIAN_SERVER_URL is still overriding the server for this session.'
      : 'Settings saved. Ephesian is reloading with the selected server.';
    dialog.close('save');
  });

  dialog.querySelector('#ephesian-settings-restore-default').addEventListener('click', () => {
    serverUrl.value = defaultServerUrl;
    setError('');
    status.textContent = 'Default server restored. Save to apply it.';
  });

  dialog.querySelector('#ephesian-settings-open-data').addEventListener('click', () => {
    window.ephesianDesktop.openUserDataFolder();
  });

  dialog.querySelector('#ephesian-settings-cancel').addEventListener('click', closeAsCancel);

  document.head.append(style);
  document.body.append(dialog);

  window.ephesianDesktop.getSettings().then((settings) => {
    defaultServerUrl = settings?.defaultServerUrl || defaultServerUrl;
    const envServerUrl = settings?.envServerUrl || '';
    serverUrl.value = envServerUrl || settings?.serverUrl || defaultServerUrl;
    serverUrl.disabled = !!envServerUrl;
    status.textContent = envServerUrl
      ? 'The server URL is being set by EPHESIAN_SERVER_URL, so changes here are disabled.'
      : '';
    dialog.showModal();
    serverUrl.focus();
  }).catch(() => {
    serverUrl.value = defaultServerUrl;
    dialog.showModal();
    serverUrl.focus();
  });
})();
