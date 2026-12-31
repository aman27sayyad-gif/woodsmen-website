// node build.mjs -> site/index.html (one self-contained page) + workshop.mp4 + workshop.jpg
import { build } from "esbuild"; import fs from "fs";
const b64 = f => "data:font/woff2;base64," + fs.readFileSync(f).toString("base64");
const js = (await build({ entryPoints: ["src/main.js"], bundle: true, minify: true, format: "iife", target: "es2022", write: false })).outputFiles[0].text;
const css = fs.readFileSync("src/style.css", "utf8").replace("/*CASLON*/", () => b64("node_modules/@fontsource/libre-caslon-display/files/libre-caslon-display-latin-400-normal.woff2")).replace("/*JOST*/", () => b64("node_modules/@fontsource-variable/jost/files/jost-latin-wght-normal.woff2"));
fs.mkdirSync("site", { recursive: true });
fs.writeFileSync("site/index.html", fs.readFileSync("src/index.html", "utf8").replace("/*CSS*/", () => css).replace("/*JS*/", () => js.replaceAll("</script", "<\\/script")));
console.log("site/index.html", (fs.statSync("site/index.html").size / 1024 | 0) + " KB");
