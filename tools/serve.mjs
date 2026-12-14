import http from 'node:http';
import fs from 'node:fs';
http
  .createServer((req, res) => {
    if (!['/', '/index.html'].includes(req.url.split('?')[0])) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    fs.createReadStream('dist/index.html').pipe(res);
  })
  .listen(4173);
