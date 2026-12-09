/**
 * HYDRA — private, account-scoped cloud file storage.
 */

import { $, bus } from './utils.js';
import { storage } from './storage.js';
import { settings } from './settings.js';
import { memory } from './memory.js';
import { apiUrl } from './universal.js';

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const SENSITIVE_KEY = /(key|token|password|secret|credential)/i;
const CATEGORY_NAMES = [
  'Robot Files', 'AI Memory', 'Projects', 'Images', 'Videos',
  'Audio', 'Documents', 'System Files', 'Backups', 'Trash',
];
const CATEGORY_COLORS = [
  '#c084fc', '#f05cff', '#65f2d0', '#8b5cf6', '#ff79c6',
  '#72c7ff', '#ffd166', '#ff9f68', '#a995ff', '#65718a',
];

function formatBytes(bytes) {
  const amount = Math.max(0, Number(bytes) || 0);
  if (amount < 1024) return `${amount} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = amount / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[unit]}`;
}

function safeData(value) {
  if (Array.isArray(value)) return value.map(safeData);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !SENSITIVE_KEY.test(key))
      .map(([key, item]) => [key, safeData(item)]),
  );
}

function safeSettings() {
  return safeData(settings.get());
}

function moduleData(key) {
  if (key === 'settings') return safeSettings();
  if (key === 'ai-memory') {
    return safeData({
      history: memory.getHistory(30).map(({ role, content, at }) => ({
        role,
        content: String(content || '').slice(-2000),
        at,
      })),
      facts: memory.facts.slice(0, 120),
    });
  }
  const values = {};
  for (const storageKey of storage.keys()) {
    if (!/(^|\.)(robot|mission|map|battery|repair|strategy)(\.|$)/i.test(storageKey)) continue;
    if (SENSITIVE_KEY.test(storageKey)) continue;
    values[storageKey] = safeData(storage.get(storageKey));
  }
  return values;
}

class CloudStorage {
  constructor(root) {
    this.root = root;
    this.enabled = false;
    this.configured = false;
    this.unlocked = false;
  }

  init() {
    this.root.innerHTML = `
      <section class="cloud-storage">
        <div class="cloud-storage__lock" data-cloud-lock-panel>
          <div class="cloud-storage__lock-icon" aria-hidden="true">⌑</div>
          <p class="eyebrow">PRIVATE CLOUD DRIVE</p>
          <h3>Unlock HYDRA Storage</h3>
          <p>Enter the storage view code. HYDRA account sign-in is still required to access your private files.</p>
          <form class="cloud-storage__unlock-form" data-cloud-unlock-form>
            <label for="cloud-unlock-code">Storage view code</label>
            <div class="cloud-storage__unlock-row">
              <input id="cloud-unlock-code" class="input" type="password" inputmode="numeric" autocomplete="off" aria-label="Storage view code">
              <button class="btn btn--primary" type="submit">Unlock</button>
            </div>
            <span class="cloud-storage__status" data-cloud-lock-status role="status">The view code is a convenience lock, not account authentication.</span>
          </form>
        </div>
        <div class="cloud-storage__content" data-cloud-content hidden>
          <div class="cloud-storage__head">
            <div>
              <p class="eyebrow">HYDRA UNIVERSAL STORAGE</p>
              <h3>Private Cloud Drive</h3>
              <p class="cloud-storage__muted">Your account’s private <code>hydra storage</code> folder, available on signed-in devices.</p>
            </div>
            <div class="cloud-storage__head-actions">
              <span class="cloud-storage__chip" data-cloud-chip data-state="checking">Checking…</span>
              <button class="btn btn--ghost btn--sm" type="button" data-cloud-lock>Lock</button>
            </div>
          </div>
          <p class="cloud-storage__status" data-cloud-status role="status">Checking cloud storage…</p>
          <div class="cloud-storage__notice" data-cloud-setup hidden>Cloud storage needs Supabase configuration on the HYDRA server and the storage migration applied.</div>
          <section class="cloud-storage__panel cloud-storage__usage">
            <div class="cloud-storage__panel-head">
              <div><p class="eyebrow">TOTAL STORAGE USED</p><strong class="cloud-storage__used" data-cloud-used>0 B</strong></div>
              <div class="cloud-storage__orb" aria-label="Tracked storage usage"><strong data-cloud-used-short>0 B</strong><small>USED</small></div>
            </div>
            <p class="cloud-storage__muted" data-cloud-quota>Usage reflects files and synced data tracked by HYDRA. Provider plan limits apply.</p>
            <label class="cloud-storage__consent">
              <input type="checkbox" data-cloud-consent>
              <span><strong>Enable cloud storage for this account</strong><small>Turning this off stops access from this device but does not delete existing cloud data.</small></span>
            </label>
          </section>
          <div class="cloud-storage__grid">
            <section class="cloud-storage__panel">
              <p class="eyebrow">CATEGORIES</p>
              <div class="cloud-storage__categories" data-cloud-categories></div>
            </section>
            <section class="cloud-storage__panel">
              <p class="eyebrow">RECENT FILES</p>
              <p class="cloud-storage__muted" data-cloud-file-count>0 files</p>
              <div class="cloud-storage__recent" data-cloud-recent><p>No cloud files yet.</p></div>
            </section>
          </div>
          <div class="cloud-storage__grid">
            <section class="cloud-storage__panel">
              <p class="eyebrow">STORAGE ANALYTICS</p>
              <p class="cloud-storage__muted">Each percentage is a share of tracked data, not your provider quota.</p>
              <div class="cloud-storage__analytics" data-cloud-analytics></div>
              <div class="cloud-storage__chart" data-cloud-chart aria-label="3D storage category visualization"></div>
            </section>
            <section class="cloud-storage__panel">
              <p class="eyebrow">HYDRA STORAGE ASSISTANT</p>
              <p data-cloud-assistant>Your private storage summary will appear when connected.</p>
              <p class="cloud-storage__muted" data-cloud-assistant-detail>Real-time sync and automatic backups are not active.</p>
              <div class="cloud-storage__security">
                <span>✓ Private per-account paths</span>
                <span>✓ Server-side account authorization</span>
                <span>✓ AI memory sync requires separate consent</span>
                <span class="is-pending">! Two-factor auth is not provided by this feature</span>
                <span class="is-pending">! Versions, Trash recovery and sharing are unavailable</span>
              </div>
            </section>
          </div>
          <section class="cloud-storage__panel cloud-storage__manager" data-cloud-manager hidden>
            <div class="cloud-storage__manager-head">
              <div><p class="eyebrow">HYDRA STORAGE / FILE MANAGER</p><p class="cloud-storage__muted">Maximum upload size: 50 MB per file.</p></div>
              <button class="btn btn--ghost btn--sm" type="button" data-cloud-refresh>Refresh</button>
            </div>
            <div class="cloud-storage__toolbar">
              <label>Folder inside hydra storage<input class="input" data-cloud-folder placeholder="(root)" autocomplete="off"></label>
              <button class="btn btn--ghost btn--sm" type="button" data-cloud-up>Up</button>
              <label>New folder<input class="input" data-cloud-new-folder placeholder="Folder name" autocomplete="off"></label>
              <button class="btn btn--ghost btn--sm" type="button" data-cloud-create-folder>Create folder</button>
              <input type="file" data-cloud-upload-input multiple hidden>
              <button class="btn btn--primary btn--sm" type="button" data-cloud-upload-pick>Upload</button>
            </div>
            <div class="cloud-storage__toolbar">
              <label class="cloud-storage__search">Search HYDRA storage<input class="input" data-cloud-search-input placeholder="Search file names" autocomplete="off"></label>
              <button class="btn btn--ghost btn--sm" type="button" data-cloud-search>Search</button>
            </div>
            <div class="cloud-storage__results" data-cloud-search-results aria-live="polite"></div>
            <div class="cloud-storage__files" data-cloud-files aria-live="polite"></div>
            <div class="cloud-storage__sync">
              <div><p class="eyebrow">MANUAL HYDRA DATA SYNC</p><p class="cloud-storage__muted">Settings credentials are excluded; chat history sync requires AI-memory consent.</p></div>
              <select class="input" data-cloud-module aria-label="HYDRA data module">
                <option value="settings">Settings</option>
                <option value="ai-memory">AI memory</option>
                <option value="robot-config">Robot configuration</option>
              </select>
              <button class="btn btn--ghost btn--sm" type="button" data-cloud-backup>Back up</button>
              <button class="btn btn--ghost btn--sm" type="button" data-cloud-restore>Restore</button>
            </div>
          </section>
        </div>
      </section>`;

    this.bind();
    bus.on('ui:view', ({ view }) => {
      if (view === 'files' && this.unlocked) this.refreshStatus();
    });
    window.addEventListener('hydra:session', () => {
      if (this.unlocked && document.body.dataset.view === 'files') this.refreshStatus();
    });
  }

  async request(endpoint, options = {}) {
    const base = apiUrl();
    const token = localStorage.getItem('hydra.token');
    if (!base || !token) throw new Error('Sign in to your HYDRA account to access cloud storage.');
    const headers = { ...(options.headers || {}), Authorization: `Bearer ${token}` };
    if (options.body && typeof options.body === 'string' && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const response = await fetch(base + endpoint, {
      credentials: 'include',
      ...options,
      headers,
    });
    const result = response.headers.get('content-type')?.includes('application/json')
      ? await response.json()
      : null;
    if (!response.ok) throw new Error(result?.error || `Cloud request failed (${response.status}).`);
    return { response, result };
  }

  bind() {
    this.root.querySelector('[data-cloud-unlock-form]').addEventListener('submit', (event) => {
      event.preventDefault();
      const input = this.root.querySelector('#cloud-unlock-code');
      const status = this.root.querySelector('[data-cloud-lock-status]');
      if (input.value !== '0909') {
        input.value = '';
        status.textContent = 'Incorrect view code.';
        input.focus();
        return;
      }
      this.unlocked = true;
      input.value = '';
      this.root.querySelector('[data-cloud-lock-panel]').hidden = true;
      this.root.querySelector('[data-cloud-content]').hidden = false;
      this.setStatus('checking', 'Checking account and cloud storage…');
      this.refreshStatus();
    });
    this.root.querySelector('[data-cloud-lock]').addEventListener('click', () => this.lock());
    this.root.querySelector('[data-cloud-consent]').addEventListener('change', (event) => this.updateConsent(event.target));
    this.root.querySelector('[data-cloud-refresh]').addEventListener('click', () => this.refreshFiles());
    this.root.querySelector('[data-cloud-up]').addEventListener('click', () => {
      const parts = this.folderPath().split('/').filter(Boolean);
      parts.pop();
      this.root.querySelector('[data-cloud-folder]').value = parts.join('/');
      this.refreshFiles();
    });
    this.root.querySelector('[data-cloud-create-folder]').addEventListener('click', () => this.createFolder());
    this.root.querySelector('[data-cloud-upload-pick]').addEventListener('click', () => this.root.querySelector('[data-cloud-upload-input]').click());
    this.root.querySelector('[data-cloud-upload-input]').addEventListener('change', (event) => this.uploadFiles(event.target));
    this.root.querySelector('[data-cloud-search]').addEventListener('click', () => this.searchFiles());
    this.root.querySelector('[data-cloud-search-input]').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') this.searchFiles();
    });
    this.root.querySelector('[data-cloud-backup]').addEventListener('click', () => this.backupModule());
    this.root.querySelector('[data-cloud-restore]').addEventListener('click', () => this.restoreModule());
  }

  setStatus(state, message) {
    const chip = this.root.querySelector('[data-cloud-chip]');
    chip.dataset.state = state;
    chip.textContent = state === 'online' ? '● ONLINE' : state === 'setup' ? '● SETUP REQUIRED' : state === 'checking' ? '● CHECKING' : '● OFFLINE';
    this.root.querySelector('[data-cloud-status]').textContent = message;
  }

  lock() {
    this.unlocked = false;
    this.root.querySelector('[data-cloud-content]').hidden = true;
    this.root.querySelector('[data-cloud-lock-panel]').hidden = false;
    this.root.querySelector('#cloud-unlock-code').focus();
    this.clearDashboard();
  }

  clearDashboard() {
    this.root.querySelector('[data-cloud-used]').textContent = '0 B';
    this.root.querySelector('[data-cloud-used-short]').textContent = '0 B';
    this.root.querySelector('[data-cloud-file-count]').textContent = '0 files';
    this.root.querySelector('[data-cloud-recent]').replaceChildren();
    this.root.querySelector('[data-cloud-files]').replaceChildren();
    this.root.querySelector('[data-cloud-search-results]').replaceChildren();
    this.root.querySelector('[data-cloud-categories]').replaceChildren();
    this.root.querySelector('[data-cloud-analytics]').replaceChildren();
    this.root.querySelector('[data-cloud-manager]').hidden = true;
    this.root.querySelector('[data-cloud-chart]').style.background = 'conic-gradient(var(--bg-3) 0deg 360deg)';
  }

  async refreshStatus() {
    if (!this.unlocked) return;
    try {
      const { result } = await this.request('/api/cloud/status');
      this.configured = Boolean(result.configured);
      this.enabled = Boolean(result.enabled);
      this.root.querySelector('[data-cloud-consent]').checked = this.enabled;
      this.root.querySelector('[data-cloud-setup]').hidden = this.configured;
      this.root.querySelector('[data-cloud-manager]').hidden = !this.configured || !this.enabled;
      if (!this.configured) {
        this.clearDashboard();
        this.setStatus('setup', 'Cloud storage is waiting for server configuration.');
        this.root.querySelector('[data-cloud-assistant]').textContent = 'Your private hydra storage folder will be provisioned once Supabase is configured and cloud access is enabled.';
        this.root.querySelector('[data-cloud-assistant-detail]').textContent = 'Cloud usage is not available yet.';
        return;
      }
      if (!this.enabled) {
        this.clearDashboard();
        this.setStatus('offline', 'Enable cloud storage for this account to access its private files.');
        this.root.querySelector('[data-cloud-assistant]').textContent = 'Enable cloud storage to create your private hydra storage folder.';
        this.root.querySelector('[data-cloud-assistant-detail]').textContent = 'Your existing cloud data is kept when access is disabled.';
        return;
      }
      await this.refreshAll();
      this.setStatus('online', 'Cloud storage connected. Maximum file size: 50 MB.');
      this.root.querySelector('[data-cloud-assistant-detail]').textContent = 'Cloud data is available across signed-in devices. Automatic backup and real-time sync are not active.';
    } catch (error) {
      this.clearDashboard();
      this.setStatus('offline', error.message);
      this.root.querySelector('[data-cloud-assistant]').textContent = 'Sign in to HYDRA and enable cloud storage to view this account’s private files.';
      this.root.querySelector('[data-cloud-assistant-detail]').textContent = error.message;
      this.root.querySelector('[data-cloud-manager]').hidden = true;
    }
  }

  async updateConsent(input) {
    const enabled = input.checked;
    input.disabled = true;
    try {
      const { result } = await this.request('/api/cloud/consent', {
        method: 'POST',
        body: JSON.stringify({ enabled }),
      });
      input.checked = Boolean(result.enabled);
      await this.refreshStatus();
    } catch (error) {
      input.checked = !enabled;
      this.setStatus('offline', error.message);
    } finally {
      input.disabled = false;
    }
  }

  folderPath() {
    return this.root.querySelector('[data-cloud-folder]').value.trim().replace(/^\/+|\/+$/g, '');
  }

  async refreshAll() {
    const [{ result: summary }, { result: files }] = await Promise.all([
      this.request('/api/cloud/summary'),
      this.request('/api/cloud/files' + (this.folderPath() ? `?folder=${encodeURIComponent(this.folderPath())}` : '')),
    ]);
    this.renderSummary(summary);
    this.renderFiles(files.files || []);
  }

  async refreshFiles() {
    try {
      const folder = this.folderPath();
      const { result } = await this.request('/api/cloud/files' + (folder ? `?folder=${encodeURIComponent(folder)}` : ''));
      this.renderFiles(result.files || []);
      this.setStatus('online', 'HYDRA storage is up to date.');
      return true;
    } catch (error) {
      this.setStatus('offline', error.message);
      return false;
    }
  }

  renderSummary(summary = {}) {
    const usedBytes = Number(summary.usedBytes) || 0;
    const categories = Array.isArray(summary.categories) ? summary.categories : [];
    const byName = new Map(categories.map((item) => [item.name, item]));
    this.root.querySelector('[data-cloud-used]').textContent = formatBytes(usedBytes);
    this.root.querySelector('[data-cloud-used-short]').textContent = formatBytes(usedBytes);
    this.root.querySelector('[data-cloud-file-count]').textContent = `${Number(summary.fileCount) || 0} files`;
    const categoryGrid = this.root.querySelector('[data-cloud-categories]');
    categoryGrid.replaceChildren();
    const analytics = this.root.querySelector('[data-cloud-analytics]');
    analytics.replaceChildren();
    const chartSlices = [];
    let start = 0;
    CATEGORY_NAMES.forEach((name, index) => {
      const item = byName.get(name) || {};
      const itemCount = Number(item.itemCount) || 0;
      const bytes = Number(item.usedBytes) || 0;
      const share = usedBytes ? bytes / usedBytes * 100 : 0;
      categoryGrid.append(el('div', { class: 'cloud-storage__category' }, [
        el('strong', {}, name),
        el('span', {}, `${itemCount} ${itemCount === 1 ? 'item' : 'items'} · ${formatBytes(bytes)}`),
      ]));
      const row = el('div', { class: 'cloud-storage__analytics-row' }, [
        el('span', {}, name),
        el('progress', { max: 100, value: share, 'aria-label': `${name} share of tracked storage` }),
        el('span', {}, `${share.toFixed(0)}%`),
      ]);
      analytics.append(row);
      if (share > 0) {
        const end = start + share * 3.6;
        chartSlices.push(`${CATEGORY_COLORS[index]} ${start}deg ${end}deg`);
        start = end;
      }
    });
    this.root.querySelector('[data-cloud-chart]').style.background = chartSlices.length
      ? `conic-gradient(${chartSlices.join(',')}, var(--bg-3) ${start}deg 360deg)`
      : 'conic-gradient(var(--bg-3) 0deg 360deg)';

    const recent = this.root.querySelector('[data-cloud-recent]');
    recent.replaceChildren();
    const recentFiles = Array.isArray(summary.recentFiles) ? summary.recentFiles : [];
    if (!recentFiles.length) {
      recent.append(el('p', { class: 'empty-note' }, 'No cloud files yet. Upload your first file to hydra storage.'));
    } else {
      recentFiles.forEach((file) => {
        const row = el('div', { class: 'cloud-storage__recent-row' }, [
          el('strong', {}, file.file_path),
          el('span', {}, formatBytes(file.file_size)),
        ]);
        const button = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, 'Download');
        button.addEventListener('click', () => this.download(file.file_path));
        row.append(button);
        recent.append(row);
      });
    }

    const name = settings.get('userName') || 'Commander';
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    this.root.querySelector('[data-cloud-assistant]').textContent = summary.fileCount
      ? `${greeting}, ${name}. Your private hydra storage contains ${summary.fileCount} files using ${formatBytes(usedBytes)}.`
      : `${greeting}, ${name}. Your private hydra storage folder is ready for its first upload.`;
  }

  renderFiles(files) {
    const list = this.root.querySelector('[data-cloud-files]');
    list.replaceChildren();
    const visibleFiles = files.filter((item) => item.name !== '.hydra-folder');
    if (!visibleFiles.length) {
      list.append(el('p', { class: 'empty-note' }, 'This folder is empty.'));
      return;
    }
    visibleFiles.forEach((item) => {
      const row = el('div', { class: 'cloud-storage__file' });
      row.append(el('span', { class: 'cloud-storage__file-name' }, `${item.isFolder ? '📁' : '📄'} ${item.name}`));
      if (item.isFolder) {
        const open = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, 'Open');
        open.addEventListener('click', () => {
          this.root.querySelector('[data-cloud-folder]').value = [this.folderPath(), item.name].filter(Boolean).join('/');
          this.refreshFiles();
        });
        row.append(open);
      } else {
        const filePath = [this.folderPath(), item.name].filter(Boolean).join('/');
        const download = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, 'Download');
        download.addEventListener('click', () => this.download(filePath));
        const remove = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, 'Delete');
        remove.addEventListener('click', () => this.deleteFile(filePath));
        row.append(download, remove);
      }
      list.append(row);
    });
  }

  async download(filePath) {
    try {
      const { response } = await this.request(`/api/cloud/file?path=${encodeURIComponent(filePath)}`);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = filePath.split('/').pop();
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      this.setStatus('offline', error.message);
    }
  }

  async deleteFile(filePath) {
    if (!window.confirm(`Delete "${filePath}" from HYDRA storage?`)) return;
    try {
      await this.request(`/api/cloud/file?path=${encodeURIComponent(filePath)}`, { method: 'DELETE' });
      await this.refreshAll();
      this.setStatus('online', 'Cloud file deleted.');
    } catch (error) {
      this.setStatus('offline', error.message);
    }
  }

  async createFolder() {
    const input = this.root.querySelector('[data-cloud-new-folder]');
    const name = input.value.trim();
    if (!name || name.includes('/') || name.includes('\\')) {
      this.setStatus('offline', 'Enter a single valid folder name.');
      return;
    }
    const folder = [this.folderPath(), name].filter(Boolean).join('/');
    try {
      await this.request('/api/cloud/folders', { method: 'POST', body: JSON.stringify({ path: folder }) });
      input.value = '';
      if (!await this.refreshFiles()) return;
      this.setStatus('online', 'Folder created.');
    } catch (error) {
      this.setStatus('offline', error.message);
    }
  }

  async uploadFiles(input) {
    if (!input.files.length) {
      this.setStatus('offline', 'Choose one or more files to upload.');
      return;
    }
    try {
      for (const file of input.files) {
        if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} exceeds the 50 MB file limit.`);
        const filePath = [this.folderPath(), file.name].filter(Boolean).join('/');
        await this.request(`/api/cloud/file?path=${encodeURIComponent(filePath)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-Hydra-Content-Type': file.type || 'application/octet-stream',
          },
          body: file,
        });
      }
      input.value = '';
      await this.refreshAll();
      this.setStatus('online', 'Files uploaded to HYDRA storage.');
    } catch (error) {
      this.setStatus('offline', error.message);
    }
  }

  async searchFiles() {
    const query = this.root.querySelector('[data-cloud-search-input]').value.trim();
    const resultsNode = this.root.querySelector('[data-cloud-search-results]');
    resultsNode.replaceChildren();
    if (!query) {
      resultsNode.textContent = 'Enter a file name or search term.';
      return;
    }
    try {
      const { result } = await this.request(`/api/cloud/search?q=${encodeURIComponent(query)}`);
      if (!result.results.length) {
        resultsNode.textContent = 'No matching files.';
        return;
      }
      result.results.forEach((file) => {
        const row = el('div', { class: 'cloud-storage__file' }, [
          el('span', { class: 'cloud-storage__file-name' }, `${file.file_path} · ${formatBytes(file.file_size)}`),
        ]);
        const button = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, 'Download');
        button.addEventListener('click', () => this.download(file.file_path));
        row.append(button);
        resultsNode.append(row);
      });
    } catch (error) {
      this.setStatus('offline', error.message);
    }
  }

  async backupModule() {
    const key = this.root.querySelector('[data-cloud-module]').value;
    try {
      await this.request('/api/cloud/data', {
        method: 'PUT',
        body: JSON.stringify({ key, value: moduleData(key) }),
      });
      await this.refreshAll();
      this.setStatus('online', `${key} backed up to HYDRA storage.`);
    } catch (error) {
      this.setStatus('offline', error.message);
    }
  }

  async restoreModule() {
    const key = this.root.querySelector('[data-cloud-module]').value;
    try {
      const { result } = await this.request('/api/cloud/data');
      const record = result.data.find((item) => item.data_key === key);
      if (!record) {
        this.setStatus('online', `No ${key} backup was found.`);
        return;
      }
      const value = safeData(record.value_json);
      if (key === 'settings') {
        settings.set(value);
      } else if (key === 'ai-memory') {
        memory.history = Array.isArray(value.history) ? value.history : [];
        memory.facts = Array.isArray(value.facts) ? value.facts : [];
        storage.set('chat.history', memory.history);
        storage.set('memory.facts', memory.facts);
      } else {
        Object.entries(value).forEach(([storageKey, item]) => {
          if (/(^|\.)(robot|mission|map|battery|repair|strategy)(\.|$)/i.test(storageKey)
              && !SENSITIVE_KEY.test(storageKey)) storage.set(storageKey, item);
        });
      }
      this.setStatus('online', `${key} restored from HYDRA storage.`);
    } catch (error) {
      this.setStatus('offline', error.message);
    }
  }
}

export function initCloudStorage() {
  const root = $('#cloud-storage');
  if (!root || root.dataset.initialized) return;
  root.dataset.initialized = 'true';
  const cloud = new CloudStorage(root);
  cloud.init();
}
