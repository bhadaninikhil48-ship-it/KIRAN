import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import jwt from "../backend/node_modules/jsonwebtoken/index.js";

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
  console.log("=== VERIFYING BACKUP BUYER ACTUAL PRICE DISPLAY ===");

  const farmerUser = { id: 5, name: "Kalua", email: "kalua@gmail.com", role: "farmer" };
  const farmerToken = jwt.sign({ id: 5, role: "farmer" }, "your_super_secret_key_change_this", { expiresIn: "7d" });

  const userDataDir = path.join(process.cwd(), "scratch", "chrome_test_profile_price");
  if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });

  const chromeProc = spawn(CHROME_PATH, [
    "--headless=new",
    "--remote-debugging-port=9225",
    `--user-data-dir=${userDataDir}`,
    "--window-size=1440,1100",
    "http://localhost:5173",
  ]);

  await sleep(2000);

  try {
    const listRes = await fetch("http://127.0.0.1:9225/json");
    const targets = await listRes.json();
    const pageTarget = targets.find((t) => t.type === "page");
    if (!pageTarget) throw new Error("No Chrome page target found on port 9225");

    const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await client.connect();
    await client.send("Page.enable");
    await client.send("Runtime.enable");

    // First navigate to app to establish origin context
    await client.send("Page.navigate", { url: "http://localhost:5173" });
    await sleep(2000);

    // Set localStorage auth
    await client.eval(`
      localStorage.setItem("user", JSON.stringify(${JSON.stringify(farmerUser)}));
      localStorage.setItem("token", "${farmerToken}");
    `);

    // Navigate to /transactions
    console.log("Navigating to /transactions...");
    await client.send("Page.navigate", { url: "http://localhost:5173/transactions" });
    await sleep(2500);

    // Select Contract #14 (Sugarcane)
    await client.eval(`(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const tab14 = buttons.find(b => b.innerText.includes("#14"));
      if (tab14) tab14.click();
    })()`);
    await sleep(1000);

    // Expand Deal Recovery
    await client.eval(`(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const btn = buttons.find(b => b.innerText.includes("Find Backup Buyer"));
      if (btn) {
        btn.scrollIntoView({ behavior: 'instant', block: 'center' });
        btn.click();
      }
    })()`);
    await sleep(1500);

    // Inspect the rendered backup buyer cards
    const cardsAudit = await client.eval(`(() => {
      const cards = Array.from(document.querySelectorAll(".shadow-2xs"));
      const extracted = cards.map(c => {
        const text = c.innerText;
        const buyerName = c.querySelector("h5")?.innerText || "";
        const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
        const budgetIdx = lines.findIndex(l => l.includes("Target Budget"));
        const priceText = budgetIdx !== -1 && lines[budgetIdx + 1] ? lines[budgetIdx + 1] : "";
        return {
          buyerName,
          priceText,
          rawText: text
        };
      });

      return extracted;
    })()`);

    console.log("\nExtracted Backup Buyer Cards:");
    console.log(JSON.stringify(cardsAudit, null, 2));

    const shot = path.join(ARTIFACTS_DIR, "verified_buyer_prices.png");
    await client.captureScreenshot(shot);
    console.log("\nCaptured screenshot:", shot);

    // Test Contacted Buyer Modal on RajeshPatil_Trader
    console.log("\nTesting Connect Instantly modal price display...");
    await client.eval(`(() => {
      const cards = Array.from(document.querySelectorAll(".shadow-2xs"));
      const rajeshCard = cards.find(c => c.innerText.includes("RajeshPatil_Trader"));
      if (rajeshCard) {
        const btn = Array.from(rajeshCard.querySelectorAll("button")).find(b => b.innerText.includes("Connect Instantly"));
        if (btn) btn.click();
      }
    })()`);
    await sleep(1000);

    const modalAudit = await client.eval(`(() => {
      const modal = document.querySelector(".fixed");
      return modal ? modal.innerText : "MODAL NOT FOUND";
    })()`);

    console.log("Connect Modal text preview:\n", modalAudit);

    const shotModal = path.join(ARTIFACTS_DIR, "verified_connect_modal_price.png");
    await client.captureScreenshot(shotModal);
    console.log("Captured modal screenshot:", shotModal);

    client.close();
  } finally {
    chromeProc.kill("SIGKILL");
  }

  console.log("\nDone!");
  process.exit(0);
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
