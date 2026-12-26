const el = id => document.getElementById(id);
const field = el('url');
const error = el('error');
const result = el('result');
const link = el('short');

el('help').onclick = () => el('guide').showModal();
el('close').onclick = () => el('guide').close();

async function checkServer() {
  let online = false;
  try {
    const response = await fetch('/health', {signal: AbortSignal.timeout(3500)});
    online = response.ok && (await response.json()).ready;
  } catch {}
  el('status').classList.toggle('ok', Boolean(online));
  el('status').textContent = online ? 'Fold is running' : 'Fold is offline';
  setTimeout(checkServer, 15000);
}
checkServer();

function resetResult() {
  el('qr').hidden = true;
  el('download').removeAttribute('href');
  el('code').width = 0;
  result.hidden = true;
  error.textContent = '';
}
field.oninput = resetResult;

el('form').onsubmit = async event => {
  event.preventDefault();
  const button = el('submit');
  if (button.disabled) return;
  resetResult();
  button.disabled = true;
  button.textContent = 'Creating…';
  const original = field.value;
  try {
    const destination = new URL(original);
    if (!['https:', 'http:'].includes(destination.protocol) || destination.username || destination.password)
      throw Error('Use an HTTP or HTTPS address without login details.');
    const response = await fetch('/publish', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({url:destination.href}),signal:AbortSignal.timeout(18000)
    });
    const data = await response.json();
    if (original !== field.value) return;
    if (!response.ok) throw Error(data.error);
    if (typeof data !== 'string' || !/^https:\/\/is\.gd\/[a-zA-Z0-9_]+$/.test(data))
      throw Error('No public link was returned.');
    link.textContent = link.href = data;
    el('copy').textContent = 'Copy link';
    el('share').hidden = !navigator.share;
    result.hidden = false;
    try {
      const download = el('download');
      download.href = FoldQR(el('code'), data);
      download.download = 'fold-' + data.split('/').pop() + '.png';
      el('qr').hidden = false;
    } catch {
      error.textContent = 'QR code unavailable. You can still copy the link.';
    }
  } catch (e) {
    if (original !== field.value) return;
    error.textContent = e.name === 'SyntaxError' ? 'Restart Fold to load the public link service.' : e.message;
  } finally {
    button.disabled = false;
    button.textContent = 'Create public link ↗';
  }
};
el('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(link.href);
    el('copy').textContent = 'Copied ✓';
  } catch {
    error.textContent = 'Select the public link and copy it manually.';
  }
};
el('share').onclick = async () => {
  try { await navigator.share({url: link.href}); }
  catch (e) { if (e.name !== 'AbortError') error.textContent = 'Use Copy link to share instead.'; }
};
