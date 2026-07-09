import http from "node:http";
import { createReadStream, existsSync } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const preferredPort = Number(process.env.PORT || 5177);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

function createServer() {
  return http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    const pathname = decodeURIComponent(url.pathname);
    const candidate = path.resolve(root, pathname === "/" ? "index.html" : pathname.slice(1));
    if (!candidate.startsWith(root)) {
      response.writeHead(403);
      response.end("Forbidden");
      return;
    }
    const file = existsSync(candidate) ? candidate : path.join(root, "index.html");
    try {
      const info = await stat(file);
      response.writeHead(200, {
        "Content-Type": mimeTypes[path.extname(file)] || "application/octet-stream",
        "Content-Length": info.size,
        "Cache-Control": "no-store"
      });
      createReadStream(file).pipe(response);
    } catch {
      response.writeHead(404);
      response.end("Not found");
    }
  });
}

async function listen(port) {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  return server;
}

let server;
let port = preferredPort;
for (;;) {
  try {
    server = await listen(port);
    break;
  } catch (error) {
    if (error.code !== "EADDRINUSE") throw error;
    port += 1;
  }
}

console.log(`Clinic AI Workbench running at http://127.0.0.1:${port}/`);
console.log(`Serving ${root}`);

process.on("SIGINT", () => {
  server.close(() => process.exit(0));
});
