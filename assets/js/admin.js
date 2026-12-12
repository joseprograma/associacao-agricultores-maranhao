(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  /* Olho para mostrar/esconder o que está sendo digitado nos campos de senha */
  const EYE_OPEN = '<svg class="eye-open" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_SHUT = '<svg class="eye-shut" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  const setEye = (input, button, show) => {
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(show));
    button.setAttribute('aria-label', show ? 'Esconder senha' : 'Mostrar senha');
    button.title = show ? 'Esconder senha' : 'Mostrar senha';
  };
  document.querySelectorAll('input[type="password"]').forEach(input => {
    // campo dentro de <label>: guarda o nome do campo antes de o botão entrar no rótulo
    const label = input.closest('label');
    if (label && !input.hasAttribute('aria-label')) input.setAttribute('aria-label', label.textContent.trim());
    const wrap = document.createElement('span'); wrap.className = 'pass-field';
    input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'pass-eye'; button.innerHTML = EYE_OPEN + EYE_SHUT;
    if (input.id) button.setAttribute('aria-controls', input.id);
    setEye(input, button, false);
    button.addEventListener('click', event => {
      event.preventDefault();
      const end = input.selectionEnd;
      setEye(input, button, input.type === 'password');
      input.focus();
      try { input.setSelectionRange(end, end); } catch {}
    });
    wrap.appendChild(button);
    // ao enviar o formulário, a senha volta a ficar escondida
    input.form && input.form.addEventListener('submit', () => setEye(input, button, false));
  });
  let items = [];
  let dirty = false;
  const message = text => { $('#message').textContent = text; clearTimeout(message.timer); message.timer = setTimeout(() => $('#message').textContent = '', 5000); };
  async function request(url, options = {}) {
    const response = await fetch(url, { credentials: 'same-origin', ...options });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Não foi possível concluir.');
    return data;
  }
  const json = value => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
  function inspectFile(file) {
    const isVideo = file.type === 'video/mp4' || file.type === 'video/webm';
    const isImage = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type);
    if (!isImage && !isVideo) return Promise.reject(Error('Escolha uma imagem JPG, PNG, WebP ou GIF, ou um vídeo MP4 ou WebM.'));
    if (file.size === 0 || file.size > (isVideo ? 80 : 12) * 1024 * 1024) return Promise.reject(Error(`O arquivo deve ter até ${isVideo ? 80 : 12} MB.`));
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const media = document.createElement(isVideo ? 'video' : 'img');
      let done = false;
      const finish = (valid) => {
        if (done) return; done = true; clearTimeout(timer); URL.revokeObjectURL(url);
        if (valid) resolve(); else reject(Error('O arquivo não abriu corretamente. Escolha outra foto ou vídeo.'));
      };
      media.addEventListener(isVideo ? 'loadeddata' : 'load', () => finish(isVideo ? media.videoWidth > 0 && media.videoHeight > 0 : media.naturalWidth > 0 && media.naturalHeight > 0), { once: true });
      media.addEventListener('error', () => finish(false), { once: true });
      const timer = setTimeout(() => finish(false), 30000);
      media.src = url;
      if (isVideo) media.load();
    });
  }
  function view(authed) { $('#login-panel').hidden = authed; $('#editor').hidden = !authed; }
  async function load() { items = await request('/api/gallery'); dirty = false; render(); }
  function render() {
    const container = $('#items'); container.replaceChildren();
    items.forEach((item, index) => {
      const card = document.createElement('article'); card.className = 'item';
      const media = document.createElement(item.type === 'video' ? 'video' : 'img');
      media.src = item.thumb || item.src; if (item.type === 'video') { media.muted = true; media.preload = 'metadata'; } else media.alt = item.caption;
      card.append(media);
      const fields = document.createElement('div'); fields.className = 'item-fields';
      const captionLabel = document.createElement('label'); captionLabel.className = 'caption'; captionLabel.textContent = `Descrição ${index + 1} (${item.type === 'video' ? 'vídeo' : 'foto'})`;
      const caption = document.createElement('textarea'); caption.value = item.caption; caption.maxLength = 500; caption.rows = 2;
      caption.addEventListener('input', () => { item.caption = caption.value; dirty = true; }); captionLabel.append(caption);
      const categoryLabel = document.createElement('label'); categoryLabel.textContent = 'Categoria';
      const category = document.createElement('select');
      [['producao', 'Produção e entregas'], ['reunioes', 'Assembleias'], ['sede', 'Sede e diretoria'], ['outros', 'Outros']].forEach(([value, label]) => { const option = document.createElement('option'); option.value = value; option.textContent = label; category.append(option); });
      category.value = item.cat; category.addEventListener('change', () => { item.cat = category.value; dirty = true; }); categoryLabel.append(category);
      const actions = document.createElement('div'); actions.className = 'item-actions';
      [['↑', -1, 'Mover para cima'], ['↓', 1, 'Mover para baixo']].forEach(([label, step, title]) => {
        const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.title = title; button.disabled = index + step < 0 || index + step >= items.length;
        button.addEventListener('click', () => { [items[index], items[index + step]] = [items[index + step], items[index]]; dirty = true; render(); }); actions.append(button);
      });
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'remove'; remove.textContent = 'Remover';
      remove.addEventListener('click', () => { if (confirm('Remover este item da galeria?')) { items.splice(index, 1); dirty = true; render(); } }); actions.append(remove);
      fields.append(captionLabel, categoryLabel, actions); card.append(fields); container.append(card);
    });
  }
  async function save() {
    const button = $('#save'); button.disabled = true;
    try { await request('/api/gallery', { method: 'PUT', ...json(items) }); dirty = false; message('Alterações publicadas no site.'); }
    catch (err) { message(err.message); }
    finally { button.disabled = false; }
  }
  $('#login-form').addEventListener('submit', async event => {
    event.preventDefault();
    try { await request('/api/login', { method: 'POST', ...json({ username: $('#username').value.trim(), password: $('#password').value }) }); $('#password').value = ''; view(true); await load(); }
    catch (err) { message(err.message); }
  });
  $('#logout').addEventListener('click', async () => { await request('/api/logout', { method: 'POST' }); view(false); items = []; });
  $('#password-form').addEventListener('submit', async event => {
    event.preventDefault();
    const current = $('#current-password').value;
    const next = $('#new-password').value;
    if (next !== $('#confirm-password').value) { message('A confirmação não corresponde à nova senha.'); return; }
    const button = $('#password-form button[type=submit]'); button.disabled = true;
    try {
      await request('/api/password', { method: 'PUT', ...json({ current, next }) });
      $('#password-form').reset(); items = []; dirty = false; view(false);
      message('Sua senha foi criada. Entre novamente com a nova senha.');
    } catch (err) { message(err.message); }
    finally { button.disabled = false; }
  });
  $('#save').addEventListener('click', save);
  $('#upload-form').addEventListener('submit', async event => {
    event.preventDefault();
    const file = $('#media-file').files[0]; if (!file) return;
    if (dirty) { message('Salve as alterações pendentes antes de enviar outro arquivo.'); return; }
    const button = $('#upload-form button[type=submit]'); button.disabled = true; button.textContent = 'Enviando...';
    try {
      await inspectFile(file);
      const uploaded = document.body.dataset.storage === 'vercel'
        ? await window.uploadToBlob(file)
        : await request('/api/upload', { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
      items.unshift({ id: 'midia-' + crypto.randomUUID(), type: uploaded.type, cat: $('#new-category').value, caption: $('#new-caption').value.trim(), src: uploaded.src });
      await request('/api/gallery', { method: 'PUT', ...json(items) });
      dirty = false; $('#upload-form').reset(); render(); message('Arquivo publicado no site.');
    } catch (err) { message(err.message); await load().catch(() => {}); }
    finally { button.disabled = false; button.textContent = 'Enviar e publicar'; }
  });
  addEventListener('beforeunload', event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
  request('/api/session').then(() => { view(true); return load(); }).catch(err => { view(false); if (err.message.includes('configura')) message(err.message); });
})();
