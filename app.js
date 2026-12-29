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
const hosted = ['https:', 'file:'].includes(globalThis.location?.protocol);
const shortPattern = /^https:\/\/is\.gd\/[a-zA-Z0-9_]+$/;
if (hosted) {
  el('status').textContent = 'QR codes made on this device';
  el('status').classList.add('ok');
} else {
  checkServer();
}

// Keep the provider's cross-origin callback in a separate, opaque origin.
function shortenOnline(url) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.setAttribute('sandbox', 'allow-scripts');
    const timer = setTimeout(() => finish(null), 12000);
    function finish(data) {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      frame.remove();
      if (typeof data === 'string' && shortPattern.test(data)) resolve(data);
      else reject(Error('Shortening is unavailable for this address. Try Create QR only.'));
    }
    function receive(event) {
      if (event.source === frame.contentWindow && event.origin === 'null') finish(event.data);
    }
    window.addEventListener('message', receive);
    const query = new URLSearchParams({format:'json', callback:'foldResult', url});
    frame.srcdoc = '<meta name="referrer" content="no-referrer">' +
      '<script>function foldResult(d){parent.postMessage(d.shorturl || null,"*")}</script>' +
      '<script src="https://is.gd/create.php?' + query.toString().replaceAll('&', '&amp;') +
      '" onerror="foldResult({})"></script>';
    document.body.append(frame);
  });
}

async function shorten(url) {
  if (shortPattern.test(url)) return url;
  if (hosted) return shortenOnline(url);
  const response = await fetch('/publish', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({url}), signal:AbortSignal.timeout(18000)
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  if (typeof data !== 'string' || !shortPattern.test(data)) throw Error('No public link was returned.');
  return data;
}


let resultVersion = 0;
function resetResult() {
  resultVersion++;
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
  el('direct').disabled = button.disabled = true;
  button.textContent = 'Creating…';
  const original = field.value;
  try {
    const destination = new URL(original);
    if (!['https:', 'http:'].includes(destination.protocol) || destination.username || destination.password)
      throw Error('Use an HTTP or HTTPS address without login details.');
    const host = destination.hostname.replace(/\.$/, '');
    if (!host.includes('.') || /\.(local|localhost|internal|lan|home|test)$/.test(host) ||
        /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host))
      throw Error('Enter a public website address.');
    const direct = event.submitter === el('direct');
    const data = direct ? destination.href : await shorten(destination.href);
    if (original !== field.value) return;
    el('kind').textContent = direct ? 'Original link' : 'Public link';
    link.textContent = link.href = data;
    el('copy').textContent = 'Copy link';
    el('share').hidden = !navigator.share;
    result.hidden = false;
    try {
      const download = el('download');
      download.href = FoldQR(el('code'), data);
      download.download = direct ? 'fold-qr.png' : 'fold-' + data.split('/').pop() + '.png';
      el('qr').hidden = false;
      result.scrollIntoView?.({block:'nearest'});
    } catch {
      error.textContent = 'QR code unavailable. Try a shorter address or copy the link.';
    }
  } catch (e) {
    if (original !== field.value) return;
    error.textContent = e.name === 'SyntaxError' ? 'Restart Fold to load the public link service.' : e.message;
  } finally {
    el('direct').disabled = button.disabled = false;
    button.textContent = 'Create public link ↗';
  }
};
el('copy').onclick = async () => {
  const version = resultVersion;
  try {
    await navigator.clipboard.writeText(link.href);
    if (version !== resultVersion) return;
    el('copy').textContent = 'Copied ✓';
  } catch {
    if (version !== resultVersion) return;
    error.textContent = 'Select the public link and copy it manually.';
  }
};
el('share').onclick = async () => {
  const version = resultVersion;
  try { await navigator.share({url: link.href}); }
  catch (e) { if (version === resultVersion && e.name !== 'AbortError') error.textContent = 'Use Copy link to share instead.'; }
};
