// Local, read-only static server for the prebuilt studio. No npm installation required.
const http = require("http");
const fs = require("fs");
const path = require("path");
const port = 5188;
const home = "http://127.0.0.1:" + port;
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};
const server = http.createServer((req, res) => {
  const name = req.url.split("?")[0];
  const file = name === "/" ? "/index.html" : name;
  const type = types[path.extname(file)];
  if (
    req.headers.host !== "127.0.0.1:" + port ||
    !["GET", "HEAD"].includes(req.method) ||
    !type ||
    !/^\/(index\.html|embed\.html|sdk\/index\.js|assets\/[a-zA-Z0-9._-]+)$/.test(file)
  ) {
    res.writeHead(404).end();
    return;
  }
  fs.readFile(path.join(__dirname, "dist", file), (error, data) => {
    if (error) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": type,
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(data);
  });
});
server.on("error", () => {
  console.error("Cannot start OpenDrama on port " + port);
  process.exitCode = 1;
});
server.listen(port, "127.0.0.1", () => {
  console.log("OpenDrama Studio  " + home + "  (Ctrl+C to stop)");
  if (process.platform === "win32" && process.argv.includes("--open")) {
    require("child_process").spawn("explorer.exe", [home], {
      windowsHide: true,
    });
  }
});
