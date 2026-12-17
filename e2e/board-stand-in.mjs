// Stands in for xDocs' call board in the calls tests: a page with a mark in every corner that speaks the same
// messages as xDocs (ready, then open) and keeps what MeetSphere sends it, for the test to read, notes that a
// meeting is gone included.
import { createServer } from 'node:http';

const port = Number(process.argv[2] ?? 3108);
const page = `<!doctype html>
<html>
  <head>
    <title>Stand-in board</title>
    <style>
      html, body { margin: 0; height: 100%; background: #0b0b0b; overflow: hidden; }
      i { position: fixed; width: 24px; height: 24px; background: #ff3b30; }
      .tl { left: 0; top: 0; } .tr { right: 0; top: 0; } .bl { left: 0; bottom: 0; } .br { right: 0; bottom: 0; }
    </style>
  </head>
  <body>
    <i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i>
    <script>
      window.received = [];
      let opened = false;
      addEventListener('message', (event) => {
        if (event.source !== parent) return;
        window.received.push({ origin: event.origin, data: event.data });
        // As xDocs does: the board opens on the call's pass, and stays theirs (no time) as the meeting's own.
        if (event.data?.type === 'meetsphere:pass' && !opened) {
          opened = true;
          setTimeout(() => parent.postMessage({ type: 'xdocs:board-open', until: null }, '*'), 300);
        }
      });
      parent.postMessage({ type: 'xdocs:ready' }, '*');
    </script>
  </body>
</html>`;

/** What each note that a meeting is gone said, as xDocs would read it, for the test to ask for at /notes. */
const notes = [];

createServer((request, response) => {
  if (request.method === 'POST' && request.url === '/api/call-board/meeting-deleted') {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const [claims] = String(JSON.parse(body).note).split('.');
      notes.push({ type: request.headers['content-type'], ...JSON.parse(Buffer.from(claims, 'base64url').toString('utf8')) });
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ ended: true, removed: 0 }));
    });
    return;
  }
  if (request.url === '/notes') {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify(notes));
    return;
  }
  const found = request.url?.startsWith('/call-board');
  response.writeHead(found ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
  response.end(found ? page : 'Not found');
}).listen(port);
