const fs = require("node:fs");
const path = require("node:path");

const source = path.join(__dirname, "..", "node_modules", "m3u8-parser", "dist", "m3u8-parser.min.js");
const targetDirectory = path.join(__dirname, "..", "vendor");
const target = path.join(targetDirectory, "m3u8-parser.min.js");

if (!fs.existsSync(source)) {
  throw new Error("No se encontró m3u8-parser. Ejecuta npm install antes del build.");
}

fs.mkdirSync(targetDirectory, { recursive: true });
fs.copyFileSync(source, target);
console.log("m3u8-parser copiado a vendor/m3u8-parser.min.js");
