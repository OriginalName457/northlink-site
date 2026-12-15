/* Training module request form.
   Answers save to this browser as you type (each person's own computer, so people never overwrite each other).
   Sending: 1) the backend gives the request its number, 2) each file uploads straight to Northlink's Drive,
   3) the answers are saved and Kiowa gets an email. Retrying uses the same request id, so it never makes a duplicate. */
(() => {
  const ENDPOINT = 'https://script.google.com/macros/s/AKfycbw5zo9zy-KBRgYsJxPLUPEaIUcu2_x7sJTauQy5jAc9G4_OOZ91mgxGYEsPj05RX_Jv/exec';
  const KEY = 'northlink-module-request-v2';
  const MAX_FILE = 5 * 1024 * 1024 * 1024;
  const MAX_FILES = 40;
  const KEEP = ['name', 'email', 'title', 'phone', 'program'];

  const $ = (id) => document.getElementById(id);
  const form = $('q');
  const savedEl = $('saved');
  const err = $('err');
  const go = $('go');
  const picker = $('files');
  const list = $('filelist');
  const drop = $('drop');
  const progress = $('progress');
  const progressText = $('progresstext');
  const progressBar = $('progressbar');

  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch (e) { return false; } },
    clear() { try { localStorage.removeItem(KEY); } catch (e) { /* private mode */ } },
  };

  let requestId = newId();
  let files = [];
  const uploaded = new Set();
  const fileKey = (f) => `${f.name}|${f.size}|${f.lastModified}`;

  /* ---------- Other boxes ---------- */
  const syncOthers = () => {
    form.querySelectorAll('input[data-other]').forEach((opt) => {
      const box = form.elements[opt.dataset.other];
      if (!box) return;
      const show = opt.checked;
      if (box.hidden === show) {
        box.hidden = !show;
        if (show && document.activeElement === opt) box.focus({ preventScroll: true });
      }
    });
  };

  /* ---------- Save as you go ---------- */
  const fields = () => {
    const out = {};
    for (const el of form.elements) {
      if (!el.name || el.name.startsWith('_') || el.type === 'file') continue;
      if (el.type === 'checkbox') { if (el.checked) (out[el.name] = out[el.name] || []).push(el.value); }
      else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
      else if (el.value) out[el.name] = el.value;
    }
    return out;
  };
  const fill = (v) => {
    for (const el of form.elements) {
      if (!el.name || el.type === 'file' || el.name.startsWith('_')) continue;
      const val = v[el.name];
      if (el.type === 'checkbox') el.checked = Array.isArray(val) && val.includes(el.value);
      else if (el.type === 'radio') el.checked = val === el.value;
      else el.value = val == null ? '' : val;
    }
    syncOthers();
  };
  let timer;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (store.set({ requestId, fields: fields(), at: Date.now() })) savedEl.textContent = 'Saved';
    }, 350);
  };
  form.addEventListener('input', save);
  form.addEventListener('change', () => { syncOthers(); save(); });

  const draft = store.get();
  if (draft && draft.fields && Object.keys(draft.fields).length) {
    requestId = draft.requestId || requestId;
    fill(draft.fields);
    $('restored').hidden = false;
    savedEl.textContent = 'Saved';
  }
  $('startover').addEventListener('click', () => {
    store.clear();
    requestId = newId();
    uploaded.clear();
    form.reset();
    fill({});
    files = []; renderFiles();
    $('restored').hidden = true;
    savedEl.textContent = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* ---------- Files ---------- */
  const size = (n) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(2)} GB` : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const renderFiles = () => {
    list.textContent = '';
    files.forEach((f, i) => {
      const li = document.createElement('li');
      const name = document.createElement('span'); name.className = 'mr-fname'; name.textContent = f.name;
      const meta = document.createElement('span'); meta.className = 'mr-fsize'; meta.textContent = uploaded.has(fileKey(f)) ? `${size(f.size)} · sent` : size(f.size);
      const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'mr-frm'; rm.textContent = 'Remove'; rm.setAttribute('aria-label', `Remove ${f.name}`);
      rm.addEventListener('click', () => { files.splice(i, 1); renderFiles(); });
      li.append(name, meta, rm);
      list.append(li);
    });
  };
  const addFiles = (incoming) => {
    const msgs = [];
    Array.from(incoming).forEach((f) => {
      if (f.size === 0) { msgs.push(`${f.name} is empty.`); return; }
      if (f.size > MAX_FILE) { msgs.push(`${f.name} is over 5 GB. Please share it as a link instead.`); return; }
      if (files.some((g) => fileKey(g) === fileKey(f))) return;
      if (files.length >= MAX_FILES) { msgs.push(`You can add up to ${MAX_FILES} files.`); return; }
      files.push(f);
    });
    renderFiles();
    if (msgs.length) show(msgs.join(' ')); else err.hidden = true;
  };
  picker.addEventListener('change', () => { addFiles(picker.files); picker.value = ''; });
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
  drop.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files); });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  /* ---------- Answers for the email ---------- */
  const answers = () => {
    const out = [];
    form.querySelectorAll('[data-q]').forEach((el) => {
      const section = el.closest('[data-section]').dataset.section;
      let value = '';
      if (el.matches('input, textarea')) value = el.value.trim();
      else {
        value = Array.from(el.querySelectorAll('input:checked')).map((i) => {
          const extra = i.dataset.other && form.elements[i.dataset.other] ? form.elements[i.dataset.other].value.trim() : '';
          if (!extra) return i.value;
          return i.value === 'Other' ? `Other: ${extra}` : `${i.value}: ${extra}`;
        }).join(', ');
      }
      if (value) out.push({ section, label: el.dataset.q, value });
    });
    return out;
  };

  /* ---------- Sending ---------- */
  const show = (msg) => { err.textContent = msg; err.hidden = false; };
  const api = async (payload) => {
    const r = await fetch(ENDPOINT, { method: 'POST', body: JSON.stringify({ requestId, ...payload }) });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'The server said no.');
    return j;
  };
  const setProgress = (text, frac) => {
    progressText.textContent = text;
    progressBar.style.width = `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`;
  };
  const put = (url, file, onProgress) => new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url);
    x.upload.onprogress = (e) => onProgress(e.loaded);
    x.onload = () => (x.status === 200 || x.status === 201 ? resolve() : reject(new Error(`Upload stopped (${x.status}).`)));
    x.onerror = () => reject(new Error('The connection dropped.'));
    x.send(file);
  });
  const uploadFile = async (file, onProgress) => {
    let last;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const { url } = await api({ action: 'upload', name: file.name, size: file.size, type: file.type || 'application/octet-stream', origin: location.origin });
        await put(url, file, onProgress);
        return;
      } catch (e) { last = e; await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); }
    }
    throw last;
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    if (form.elements._honey.value) return;
    const v = fields();
    const missing = [];
    if (!(v.name || '').trim()) missing.push('your name');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((v.email || '').trim())) missing.push('your email');
    if (missing.length) {
      show(`Please add ${missing.join(' and ')}. That's all we need to send it.`);
      form.elements[missing[0] === 'your name' ? 'name' : 'email'].focus();
      return;
    }

    const topic = (v.topic || '').trim() || (Array.isArray(v.ideas) ? v.ideas.filter((x) => x !== 'Other')[0] : '') || '';
    const program = (v.program || '').trim();
    go.disabled = true; go.textContent = 'Sending...';
    progress.hidden = false;
    setProgress('Starting...', 0.03);
    try {
      const { num } = await api({ action: 'begin', name: v.name.trim(), email: v.email.trim(), title: v.title || '', phone: v.phone || '', program, topic });
      const todo = files.filter((f) => !uploaded.has(fileKey(f)));
      const total = todo.reduce((n, f) => n + f.size, 0) || 1;
      let doneBytes = 0;
      for (let i = 0; i < todo.length; i += 1) {
        const f = todo[i];
        await uploadFile(f, (loaded) => {
          const pct = Math.round((loaded / f.size) * 100);
          setProgress(`Uploading file ${i + 1} of ${todo.length}: ${f.name} (${pct}%)`, 0.05 + 0.85 * ((doneBytes + loaded) / total));
        });
        doneBytes += f.size;
        uploaded.add(fileKey(f));
        renderFiles();
      }
      setProgress('Almost done...', 0.95);
      await api({ action: 'finish', name: v.name.trim(), email: v.email.trim(), topic, answers: answers(), links: v.links || '' });
      setProgress('Sent', 1);

      $('num').textContent = `#${num}`;
      $('doneemail').textContent = v.email.trim();
      store.clear();
      form.hidden = true; $('restored').hidden = true; document.querySelector('.mr-hero').hidden = true;
      $('done').hidden = false; $('done').focus();
      savedEl.textContent = '';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (x) {
      show(`It didn't finish sending (${x.message}). Your answers are still saved. Press Send again to try again. If it keeps happening, email kiowa@northlink.mn.`);
    } finally {
      go.disabled = false; go.textContent = 'Send to Northlink';
      progress.hidden = true;
    }
  });

  /* Start a new request but keep who they are. */
  $('again').addEventListener('click', () => {
    const keep = {};
    const v = fields();
    KEEP.forEach((k) => { if (v[k]) keep[k] = v[k]; });
    requestId = newId();
    uploaded.clear();
    files = []; renderFiles();
    form.reset();
    fill(keep);
    store.set({ requestId, fields: keep, at: Date.now() });
    $('done').hidden = true; form.hidden = false; document.querySelector('.mr-hero').hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
