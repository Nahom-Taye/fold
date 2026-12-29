const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const render = require('./qr.js');

const sample = 'https://is.gd/P4EIAm';

// Read a pristine version 2 QR symbol in byte mode, independently of the encoder.
function readPayload(grid) {
  const n = grid.length;
  assert.equal(n, 25);
  // The format strip in column 8 carries the mask number in bits 10-12.
  const mask = ((grid[22][8] << 2) | (grid[21][8] << 1) | grid[20][8]) ^ 5;
  const bits = [];
  let up = true;
  for (let right = n - 1; right > 0; right -= 2) {
    if (right === 6) right--;
    for (let step = 0; step < n; step++) {
      const y = up ? n - 1 - step : step;
      for (const x of [right, right - 1]) {
        if (x === 6 || y === 6 || (x <= 8 && y <= 8) ||
            (x >= 17 && y <= 8) || (x <= 8 && y >= 17) ||
            (Math.abs(x - 18) <= 2 && Math.abs(y - 18) <= 2)) continue;
        const p = x * y;
        const masks = [(x+y)%2, y%2, x%3, (x+y)%3,
          (Math.floor(y/2)+Math.floor(x/3))%2, p%2+p%3,
          (p%2+p%3)%2, (p%3+(x+y)%2)%2];
        bits.push(grid[y][x] ^ Number(masks[mask] === 0));
      }
    }
    up = !up;
  }
  const take = count => parseInt(bits.splice(0, count).join(''), 2);
  assert.equal(take(4), 4);
  return String.fromCharCode(...Array.from({length:take(8)}, () => take(8)));
}

test('draws the short URL with a four-module white border', () => {
  for (const url of [sample, 'https://is.gd/Abc_123']) {
    const pixels = Array.from({length:33}, () => Array(33).fill(-1));
    const canvas = {
      getContext() { return this; },
      fillRect(x, y, w, h) {
        for (let row = y/12; row < (y+h)/12; row++) {
          pixels[row].fill(Number(this.fillStyle === '#000'), x/12, (x+w)/12);
        }
      },
      toDataURL(type) {
        assert.equal(type, 'image/png');
        return 'data:image/png;base64,test';
      }
    };
    render(canvas, url);
    assert.equal(canvas.width, 396);
    assert.equal(canvas.height, 396);
    pixels.forEach((row, y) => row.forEach((value, x) => {
      if (Math.min(x,y,32-x,32-y) < 4) assert.equal(value, 0);
    }));
    assert.equal(readPayload(pixels.slice(4,-4).map(row => row.slice(4,-4))), url);
  }
});

test('rejects local editor addresses', () => {
  assert.throws(() => render({}, 'http://127.0.0.1:5173/'), /Invalid short link/);
});

test('clears stale downloads and preserves copying after canvas failure', async () => {
  const nodes = {};
  const getElementById = id => nodes[id] ??= {
    classList: {toggle() {}},
    removeAttribute(key) { delete this[key]; }
  };
  let copied;
  const png = 'data:image/png;base64,test';
  const context = {
    document: {getElementById}, URL, AbortSignal, setTimeout() {},
    navigator: {clipboard: {writeText(value) { copied = value; }}},
    fetch: async path => ({ok:true, json:async () => path === '/health' ? {ready:true} : sample}),
    FoldQR: (_, url) => { assert.equal(url, sample); return png; }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('./app.js'), 'utf8'), context);
  nodes.url.value = 'https://example.org/';
  const submit = () => nodes.form.onsubmit({preventDefault() {}});
  await submit();
  assert.equal(nodes.download.href, png);
  assert.equal(nodes.download.download, 'fold-P4EIAm.png');
  nodes.url.value = 'https://example.org/other';
  nodes.url.oninput();
  assert.equal(nodes.download.href, undefined);
  assert.equal(nodes.result.hidden, true);
  context.FoldQR = () => { throw Error('No canvas'); };
  await submit();
  assert.equal(nodes.result.hidden, false);
  assert.equal(nodes.qr.hidden, true);
  await nodes.copy.onclick();
  assert.equal(copied, sample);
});


test('delayed copy and share feedback cannot overwrite a newer QR result', async () => {
  const nodes = {};
  const getElementById = id => nodes[id] ??= {
    classList: {add() {}},
    removeAttribute(key) { delete this[key]; }
  };
  let copied, failed;
  const context = {
    document: {getElementById}, URL, location: {protocol:'https:'},
    navigator: {
      clipboard: {writeText: () => new Promise(resolve => { copied = resolve; })},
      share: () => new Promise((resolve, reject) => { failed = reject; })
    },
    FoldQR: (_, url) => url
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('./app.js'), 'utf8'), context);
  async function direct(url) {
    nodes.url.value = url;
    nodes.url.oninput();
    await nodes.form.onsubmit({preventDefault() {}, submitter: getElementById('direct')});
    assert.equal(nodes.download.href, url);
  }
  await direct('https://example.org/first');
  const copy = nodes.copy.onclick();
  const share = nodes.share.onclick();
  await direct('https://example.org/second');
  copied();
  failed(Error('Share unavailable'));
  await Promise.all([copy, share]);
  assert.equal(nodes.copy.textContent, 'Copy link');
  assert.equal(nodes.error.textContent, '');
});
