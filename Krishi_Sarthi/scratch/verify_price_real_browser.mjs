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
  console.log("=== STARTING KIRAN VERIFICATION: BACKUP BUYER ACTUAL PRICE DISPLAY ===");

  const userDataDir = path.join(process.cwd(), "scratch", "chrome_test_profile_real");
  if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });

  const chromeProc = spawn(CHROME_PATH, [
    "--headless=new",
    "--remote-debugging-port=9227",
    `--user-data-dir=${userDataDir}`,
    "--window-size=1440,1100",
    "http://localhost:5173/login",
  ]);

  await sleep(2500);

  try {
    const listRes = await fetch("http://127.0.0.1:9227/json");
    const targets = await listRes.json();
    const pageTarget = targets.find((t) => t.type === "page");
    if (!pageTarget) throw new Error("No Chrome page target found on port 9227");

    const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await client.connect();
    await client.send("Page.enable");
    await client.send("Runtime.enable");

    console.log("Navigating to /login...");
    await client.send("Page.navigate", { url: "http://localhost:5173/login" });
    await sleep(2500);

    // Fill in login form
    console.log("Submitting login form for Kalua...");
    const loginSuccess = await client.eval(`(() => {
      const emailInput = document.querySelector('input[type="email"]') || document.querySelector('input[name="email"]');
      const passInput = document.querySelector('input[type="password"]');
      const submitBtn = document.querySelector('button[type="submit"]') || Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Sign In'));

      if (emailInput && passInput && submitBtn) {
        // React synthetic events
        const setVal = (el, val) => {
          const proto = Object.getPrototypeOf(el);
          const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
          setter.call(el, val);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        };

        setVal(emailInput, 'kalua@gmail.com');
        setVal(passInput, '123456');
        submitBtn.click();
        return true;
      }
      return false;
    })()`);

    console.log("Login form submitted:", loginSuccess);
    await sleep(3500);

    // Navigate to /transactions
    console.log("Navigating to /transactions...");
    await client.send("Page.navigate", { url: "http://localhost:5173/transactions" });
    await sleep(3000);

    // Select Contract #14 (Sugarcane)
    console.log("Selecting Sugarcane Contract (#14)...");
    const contractSelected = await client.eval(`(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const tab14 = buttons.find(b => b.innerText.includes("#14"));
      if (tab14) {
        tab14.click();
        return true;
      }
      return false;
    })()`);
    console.log("Contract #14 selected:", contractSelected);
    await sleep(1500);

    // Click "Find Backup Buyer"
    console.log("Expanding Deal Recovery / Find Backup Buyer...");
    const btnClicked = await client.eval(`(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const btn = buttons.find(b => b.innerText.includes("Backup Buyer"));
      if (btn) {
        btn.scrollIntoView({ behavior: 'instant', block: 'center' });
        btn.click();
        return true;
      }
      return false;
    })()`);
    console.log("Find Backup Buyer clicked:", btnClicked);
    await sleep(2500);

    // Extract all backup buyer cards data
    const cardsData = await client.eval(`(() => {
      const cards = Array.from(document.querySelectorAll(".shadow-2xs"));
      return cards.map(c => {
        const text = c.innerText;
        const buyerName = c.querySelector("h5")?.innerText || "";
        const lines = text.split("\\n").map(l => l.trim()).filter(Boolean);
        const budgetIdx = lines.findIndex(l => l.includes("Target Budget"));
        const priceText = budgetIdx !== -1 && lines[budgetIdx + 1] ? lines[budgetIdx + 1] : "";
        return {
          buyerName,
          priceText,
          fullText: text
        };
      });
    })()`);

    console.log("\nExtracted Backup Buyer Cards:");
    console.log(JSON.stringify(cardsData, null, 2));

    const shot1 = path.join(ARTIFACTS_DIR, "verified_buyer_prices.png");
    await client.captureScreenshot(shot1);
    console.log("Saved cards screenshot to:", shot1);

    // Now test clicking "Connect Instantly" on RajeshPatil_Trader
    console.log("\nOpening Connect Instantly modal for RajeshPatil_Trader...");
    const modalOpenedRajesh = await client.eval(`(() => {
      const cards = Array.from(document.querySelectorAll(".shadow-2xs"));
      const rajeshCard = cards.find(c => c.innerText.includes("RajeshPatil_Trader"));
      if (rajeshCard) {
        const btn = Array.from(rajeshCard.querySelectorAll("button")).find(b => b.innerText.includes("Connect Instantly"));
        if (btn) {
          btn.click();
          return true;
        }
      }
      return false;
    })()`);
    console.log("Modal opened for RajeshPatil_Trader:", modalOpenedRajesh);
    await sleep(1500);

    const rajeshModalText = await client.eval(`(() => {
      const modal = document.querySelector(".fixed");
      return modal ? modal.innerText : "MODAL NOT FOUND";
    })()`);
    console.log("\nRajesh Modal Text:\n", rajeshModalText);

    const shot2 = path.join(ARTIFACTS_DIR, "verified_connect_modal_price.png");
    await client.captureScreenshot(shot2);
    console.log("Saved modal screenshot to:", shot2);

    client.close();
  } finally {
    chromeProc.kill("SIGKILL");
  }

  console.log("\nVerification complete!");
  process.exit(0);
}

main().catch((err) => {
  console.error("Verification error:", err);
  process.exit(1);
});
