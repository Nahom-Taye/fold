# Fold

Turn a public web address into a short link you can share. Fold runs on your computer and uses [is.gd](https://is.gd/) for the redirect, so recipients can open the link after you close the app.

## Quick start

Use Python 3.11 or newer. The app uses only the standard library.

```sh
git clone https://github.com/Nahom-Taye/fold.git
cd fold
python run.py
```

1. Open [Fold](http://127.0.0.1:5173/) if your browser does not open automatically.
2. Paste a public URL and select **Create public link**.
3. Copy the **is.gd** address, scan the QR code or select **Download PNG**. The address starting with 127.0.0.1 only opens the editor on your machine.

## How it works

- The browser submits the destination to a local Python HTTP server.
- The server checks the address and looks for a previously saved result in SQLite.
- On a cache miss, it requests a public short link from is.gd over HTTPS and stores the result locally.
- The browser shows the short link with a copy button and a share button on supported devices.
- Fold draws the QR code in your browser from the short link, including on cache hits. No separate QR service is contacted. The bundled encoder in [qr.js](qr.js) includes its license notices.

## Privacy and limitations

Only submit public destinations. Never submit password resets, private documents or URLs containing tokens. Public links cannot be edited or deleted by their creator. [Service terms and limits](https://is.gd/terms.php) apply.

The local database stores destinations in plain text. It is excluded from Git. Deleting the database does not delete public links. Legacy shortcuts under /go/ work only on the original machine.

## Testing

```sh
python links_test.py
node qr.test.js
```

The QR tests require Node.js 18 or later. Running Fold itself only requires Python and a browser.

The Python tests use a temporary database and simulated provider responses. They check duplicate submissions, private address rejection, redirects, unknown codes and server health without publishing real links.
