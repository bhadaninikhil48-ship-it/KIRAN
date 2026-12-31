import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ARTIFACTS_DIR = "C:\\Users\\mohit\\.gemini\\antigravity\\brain\\9fa5e235-6b13-493a-aa3a-e55b5ac4dedb";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 1;
    this.callbacks = new Map();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (err) => reject(err);
      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && this.callbacks.has(msg.id)) {
          const cb = this.callbacks.get(msg.id);
          this.callbacks.delete(msg.id);
          if (msg.error) cb.reject(msg.error);
          else cb.resolve(msg.result);
        }
      };
    });
  }

  send(method, params = {}) {
    const id = this.id++;
    return new Promise((resolve, reject) => {
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res?.exceptionDetails) {
      console.error("Eval Exception:", res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res?.result?.value;
  }

  async captureScreenshot(filePath) {
    const res = await this.send("Page.captureScreenshot", { format: "png" });
    if (res?.data) {
      fs.writeFileSync(filePath, Buffer.from(res.data, "base64"));
    }
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

async function main() {
  const userDataDir = path.join(process.cwd(), "scratch", "chrome_test_profile_real");

  const chromeProc = spawn(CHROME_PATH, [
    "--headless=new",
    "--remote-debugging-port=9228",
    `--user-data-dir=${userDataDir}`,
    "--window-size=1440,1100",
    "http://localhost:5173/transactions",
  ]);

  await sleep(2500);

  try {
    const listRes = await fetch("http://127.0.0.1:9228/json");
    const targets = await listRes.json();
    const pageTarget = targets.find((t) => t.type === "page");
    if (!pageTarget) throw new Error("No Chrome page target found on port 9228");

    const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await client.connect();
    await client.send("Page.enable");
    await client.send("Runtime.enable");

    await client.send("Page.navigate", { url: "http://localhost:5173/transactions" });
    await sleep(2500);

    // Contract #14
    await client.eval(`(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const tab14 = buttons.find(b => b.innerText.includes("#14"));
      if (tab14) tab14.click();
    })()`);
    await sleep(1000);

    // Expand Deal Recovery
    await client.eval(`(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const btn = buttons.find(b => b.innerText.includes("Backup Buyer"));
      if (btn) {
        btn.scrollIntoView({ behavior: 'instant', block: 'center' });
        btn.click();
      }
    })()`);
    await sleep(2000);

    // Click Connect Instantly on Omkar Singh (null price)
    const modalOpenedOmkar = await client.eval(`(() => {
      const cards = Array.from(document.querySelectorAll(".shadow-2xs"));
      const omkarCard = cards.find(c => c.innerText.includes("Omkar Singh"));
      if (omkarCard) {
        const btn = Array.from(omkarCard.querySelectorAll("button")).find(b => b.innerText.includes("Connect Instantly"));
        if (btn) {
          btn.click();
          return true;
        }
      }
      return false;
    })()`);
    console.log("Modal opened for Omkar Singh:", modalOpenedOmkar);
    await sleep(1500);

    const shot = path.join(ARTIFACTS_DIR, "verified_omkar_modal_price.png");
    await client.captureScreenshot(shot);
    console.log("Saved modal screenshot to:", shot);

    client.close();
  } finally {
    chromeProc.kill("SIGKILL");
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
