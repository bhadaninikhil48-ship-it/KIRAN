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
  console.log("=== STARTING KIRAN TRANSACTIONS BACKUP BUYER VERIFICATION ===");

  // 1. Generate farmer token for Kalua (user ID 5)
  const farmerUser = { id: 5, name: "Kalua", email: "kalua@gmail.com", role: "farmer" };
  const farmerToken = jwt.sign({ id: 5, role: "farmer" }, "your_super_secret_key_change_this", { expiresIn: "7d" });

  console.log("Authenticated as Farmer:", farmerUser.name, "(ID: 5)");

  // 2. Launch Chrome headless with debugging port
  const userDataDir = path.join(process.cwd(), "scratch", "chrome_test_profile_tx");
  if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });

  const chromeProc = spawn(CHROME_PATH, [
    "--headless=new",
    "--remote-debugging-port=9223",
    `--user-data-dir=${userDataDir}`,
    "--window-size=1440,1050",
    "http://localhost:5173",
  ]);

  await sleep(2000);

  try {
    const listRes = await fetch("http://127.0.0.1:9223/json");
    const targets = await listRes.json();
    const pageTarget = targets.find((t) => t.type === "page");
    if (!pageTarget) throw new Error("No Chrome page target found on port 9223");

    const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await client.connect();
    await client.send("Page.enable");
    await client.send("Runtime.enable");

    // Set localStorage auth
    await client.eval(`
      localStorage.setItem("user", JSON.stringify(${JSON.stringify(farmerUser)}));
      localStorage.setItem("token", "${farmerToken}");
    `);

    // Navigate to Transactions page
    console.log("\nNavigating to /transactions...");
    await client.send("Page.navigate", { url: "http://localhost:5173/transactions" });
    await sleep(2500);

    // ========================================================
    // TEST CASE 1 & 2 & 3: Active Sugarcane Contract (#14)
    // ========================================================
    console.log("\n--- TEST CASE 1, 2, 3: Active Sugarcane Contract Backup Buyers ---");
    
    // Select contract #14 if not already selected
    await client.eval(`(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const tab14 = buttons.find(b => b.innerText.includes("#14"));
      if (tab14) tab14.click();
    })()`);
    await sleep(1500);

    // Scroll to Deal Recovery section and click "Find Backup Buyer"
    const clickedBtn = await client.eval(`(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const btn = buttons.find(b => b.innerText.includes("Backup Buyer"));
      if (btn) {
        btn.scrollIntoView({ behavior: 'instant', block: 'center' });
        btn.click();
        return { clicked: true, text: btn.innerText };
      }
      return { clicked: false, buttons: buttons.map(b => b.innerText) };
    })()`);
    console.log("Button click result:", clickedBtn);
    await sleep(2000);

    const test1Audit = await client.eval(`(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const backupBtn = buttons.find(b => b.innerText.includes("Backup Buyer"));
      const recoveryContainer = backupBtn ? backupBtn.closest(".rounded-2xl") : null;
      const secText = recoveryContainer ? recoveryContainer.innerText : document.body.innerText;

      const hasAmitAgro = /AmitAgroBuyer/i.test(secText);
      const hasRameshKumar = /Ramesh Kumar/i.test(secText);
      const hasRajeshPatil = /RajeshPatil_Trader/i.test(secText);
      const hasWheat = /Wheat/i.test(secText);
      const hasPotato = /Potato/i.test(secText);
      const hasLemon = /Lemon/i.test(secText);
      const hasSugarcane = /Sugarcane/i.test(secText);
      const hasNaN = /₹NaN|NaN/.test(secText);
      const isExpanded = /Active Open Demands|Backup Buyers for/i.test(secText);

      return {
        sectionFound: !!recoveryContainer,
        isExpanded,
        secText,
        hasAmitAgro,
        hasRameshKumar,
        hasRajeshPatil,
        hasWheat,
        hasPotato,
        hasLemon,
        hasSugarcane,
        hasNaN
      };
    })()`);

    console.log("Test 1 Audit Results:");
    console.log("- Recovery Section found:", test1Audit.sectionFound);
    console.log("- Section expanded with buyers:", test1Audit.isExpanded);
    console.log("- Sugarcane present in backup section:", test1Audit.hasSugarcane);
    console.log("- Current buyer AmitAgroBuyer EXCLUDED:", !test1Audit.hasAmitAgro);
    console.log("- Eligible backup buyer Ramesh Kumar present:", test1Audit.hasRameshKumar);
    console.log("- Eligible backup buyer RajeshPatil_Trader present:", test1Audit.hasRajeshPatil);
    console.log("- Unrelated crops (Wheat, Potato, Lemon) absent:", !test1Audit.hasWheat && !test1Audit.hasPotato && !test1Audit.hasLemon);
    console.log("- No ₹NaN displayed:", !test1Audit.hasNaN);

    const shot1 = path.join(ARTIFACTS_DIR, "test1_sugarcane_backup_buyers.png");
    await client.captureScreenshot(shot1);
    console.log("Captured screenshot 1:", shot1);

    // ========================================================
    // TEST CASE 4 & 5: Active Lemon Contract (#10) - Dynamic Empty State
    // ========================================================
    console.log("\n--- TEST CASE 4 & 5: Active Lemon Contract (#10) Empty State ---");

    // Click tab for Contract #10
    await client.eval(`(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const tab10 = buttons.find(b => b.innerText.includes("#10"));
      if (tab10) tab10.click();
    })()`);
    await sleep(1500);

    // Ensure button is clicked open if not already open
    await client.eval(`(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const btn = buttons.find(b => b.innerText.includes("Find Backup Buyer"));
      if (btn) {
        btn.scrollIntoView({ behavior: 'instant', block: 'center' });
        btn.click();
      }
    })()`);
    await sleep(1500);

    const test4Audit = await client.eval(`(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const backupBtn = buttons.find(b => b.innerText.includes("Backup Buyer"));
      const recoveryContainer = backupBtn ? backupBtn.closest(".rounded-2xl") : null;
      const secText = recoveryContainer ? recoveryContainer.innerText : document.body.innerText;

      const hasNoBackupTitle = secText.includes("No Backup Buyer Available");
      const hasDynamicLemonText = secText.includes("Currently, no eligible buyer is available for") && secText.includes("Lemon");
      const hasWheat = /Wheat/i.test(secText);
      const hasSugarcane = /Sugarcane/i.test(secText);
      const hasPotato = /Potato/i.test(secText);

      return {
        secText,
        hasNoBackupTitle,
        hasDynamicLemonText,
        hasWheat,
        hasSugarcane,
        hasPotato
      };
    })()`);

    console.log("Test 4 Audit Results:");
    console.log("- 'No Backup Buyer Available' title present:", test4Audit.hasNoBackupTitle);
    console.log("- Dynamic 'Currently, no eligible buyer is available for Lemon.' text present:", test4Audit.hasDynamicLemonText);
    console.log("- No unrelated crops (Wheat, Sugarcane, Potato) present in list:", !test4Audit.hasWheat && !test4Audit.hasSugarcane && !test4Audit.hasPotato);

    const shot2 = path.join(ARTIFACTS_DIR, "test2_lemon_no_backup_buyer.png");
    await client.captureScreenshot(shot2);
    console.log("Captured screenshot 2:", shot2);


    client.close();
  } finally {
    chromeProc.kill("SIGKILL");
  }
}

main().catch((err) => {
  console.error("FATAL ERROR:", err);
  process.exit(1);
});
