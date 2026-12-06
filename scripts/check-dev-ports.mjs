import net from "node:net";
import { execSync } from "node:child_process";

function probe(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: "127.0.0.1" });
    socket.setTimeout(1500);
    socket.on("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.on("error", () => resolve(false));
    socket.on("timeout", () => {
      socket.destroy();
      resolve(false);
    });
  });
}

const p3000 = await probe(3000);
const p3001 = await probe(3001);

console.log("=== HKJC 賽馬專案 — 埠號排查 ===\n");
console.log(
  `localhost:3000 → ${p3000 ? "✓ 有程序（npm run dev 應在此）" : "✗ 無（請在專案目錄 npm run dev）"}`,
);
console.log(
  `localhost:3001 → ${p3001 ? "⚠ 有程序在聽（建議 npm run kill:ports）" : "✓ 無 server（正常）"}`,
);

if (process.platform === "win32") {
  try {
    const out = execSync('netstat -ano | findstr ":3000" | findstr LISTENING', {
      encoding: "utf8",
    }).trim();
    if (out) {
      const pid = out.split(/\s+/).pop();
      const cmd = execSync(`wmic process where "ProcessId=${pid}" get CommandLine`, {
        encoding: "utf8",
      });
      console.log("\n3000 行程：");
      console.log(cmd.split("\n").find((l) => l.includes("node"))?.trim() ?? pid);
    }
  } catch {
    /* ignore */
  }
}

console.log(`
若 Chrome 仍顯示 localhost:3001 有畫面，但上面寫 3001「無 server」：
→ 幾乎一定是瀏覽器快取／舊 PWA，不是本機還在跑。
→ 請刪除 chrome://settings/content/all 內 localhost:3001 的網站資料，並只用 http://localhost:3000/
`);

process.exit(p3001 ? 1 : 0);