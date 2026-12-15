/* Module questionnaire. Answers autosave to this browser, then post to FormSubmit, which emails them to Northlink. */
(() => {
  const ENDPOINT = 'https://formsubmit.co/ajax/kiowa@northlink.mn';
  const KEY = 'nl-modules-draft-v1';
  const MAX = 10 * 1024 * 1024;
  const form = document.getElementById('q');
  const saved = document.getElementById('saved');
  const err = document.getElementById('err');
  const go = document.getElementById('go');
  const files = document.getElementById('files');
  const sizeNote = document.getElementById('filesize');
  const done = document.getElementById('done');

  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch (e) { return false; } },
    clear() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } },
  };

  const collect = () => {
    const out = {};
    for (const el of form.elements) {
      if (!el.name || el.name.startsWith('_') || el.type === 'file') continue;
      if (el.type === 'checkbox') { if (el.checked) (out[el.name] = out[el.name] || []).push(el.value); }
      else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
      else if (el.value.trim()) out[el.name] = el.value.trim();
    }
    return out;
  };
  const restore = (v) => {
    if (!v) return;
    for (const el of form.elements) {
      if (!el.name || !(el.name in v) || el.type === 'file') continue;
      const val = v[el.name];
      if (el.type === 'checkbox') el.checked = Array.isArray(val) && val.includes(el.value);
      else if (el.type === 'radio') el.checked = val === el.value;
      else el.value = val;
    }
  };
  let t;
  form.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => { if (store.set(collect())) saved.textContent = 'Saved on this computer'; }, 400);
  });
  restore(store.get());

  const totalSize = () => Array.from(files.files).reduce((s, f) => s + f.size, 0);
  const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
  files.addEventListener('change', () => {
    const s = totalSize();
    sizeNote.textContent = s > MAX
      ? `These add up to ${mb(s)}, over the 10 MB limit. Please share the bigger ones as a link below.`
      : (files.files.length ? `${files.files.length} file(s), ${mb(s)} of 10 MB.` : 'Up to 10 MB in total.');
    sizeNote.style.color = s > MAX ? 'var(--alert)' : '';
  });

  const show = (msg) => { err.textContent = msg; err.hidden = false; };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    const v = collect();
    const missing = [];
    if (!v.Name) missing.push('your name');
    if (!v.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) missing.push('a valid email');
    if (!v.Topic) missing.push('the topic');
    if (missing.length) { show(`Please add ${missing.join(', ')}.`); return; }
    if (totalSize() > MAX) { show('Your attached files are over 10 MB. Please remove the big ones and share them as a link instead.'); return; }
    if (form.elements._honey.value) return;

    const fd = new FormData();
    fd.append('_subject', `Module questionnaire: ${v.Name}${v.Area ? ` (${v.Area})` : ''}: ${v.Topic}`);
    fd.append('_template', 'table');
    fd.append('_captcha', 'false');
    Object.keys(v).forEach((k) => fd.append(k, Array.isArray(v[k]) ? v[k].join(', ') : v[k]));
    fd.append('Submitted', new Date().toLocaleString());
    Array.from(files.files).forEach((f) => fd.append('attachment', f, f.name));

    go.disabled = true; go.textContent = 'Sending…';
    try {
      const r = await fetch(ENDPOINT, { method: 'POST', body: fd, headers: { Accept: 'application/json' } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.success === 'false' || j.success === false) throw new Error(j.message || `HTTP ${r.status}`);
      store.clear();
      form.hidden = true; done.hidden = false; done.focus(); saved.textContent = '';
      window.scrollTo({ top: 0 });
    } catch (x) {
      show('It didn’t send. Please try again, or email your answers to kiowa@northlink.mn. Your answers are still saved here.');
    } finally {
      go.disabled = false; go.textContent = 'Send to Northlink';
    }
  });

  document.getElementById('again').addEventListener('click', () => {
    const keep = collect();
    form.reset();
    restore({ Name: keep.Name, Role: keep.Role, email: keep.email, Phone: keep.Phone, Area: keep.Area });
    files.value = ''; sizeNote.textContent = 'Up to 10 MB in total.';
    done.hidden = true; form.hidden = false; window.scrollTo({ top: 0 });
  });
})();
