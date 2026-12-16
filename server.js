// Para rodar no seu computador ou em hospedagem Node comum (Render, Railway, VPS).
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const api = require("./api/index.js");
const tipos = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };
const porta = process.env.PORT || 3000;
http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  if (url === "/api") return api(req, res);
  const nome = url === "/" ? "index.html" : path.basename(url);
  fs.readFile(path.join(__dirname, "public", nome), (erro, dados) => {
    if (erro) { res.statusCode = 404; return res.end("Não encontrado"); }
    res.setHeader("Content-Type", tipos[path.extname(nome)] || "application/octet-stream");
    res.end(dados);
  });
}).listen(porta, () => console.log(`Abra http://localhost:${porta}`));
