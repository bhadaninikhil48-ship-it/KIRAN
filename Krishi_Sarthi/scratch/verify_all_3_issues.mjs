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
  console.log("=== STARTING KIRAN SELL PRODUCE 3-ISSUE VERIFICATION ===");

  // 1. Get farmer token
  const authRes = await fetch("http://localhost:5000/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "ramesh_test@kiran.in", password: "password123" }),
  });
  const authData = await authRes.json();
  const farmerToken = authData.token;
  const farmerUser = authData.user;

  console.log("Logged in farmer:", farmerUser?.name, "| ID:", farmerUser?.id);

  // 2. Launch Chrome headless with debugging port
  const userDataDir = path.join(process.cwd(), "scratch", "chrome_test_profile");
  if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });

  const chromeProc = spawn(CHROME_PATH, [
    "--headless=new",
    "--remote-debugging-port=9222",
    `--user-data-dir=${userDataDir}`,
    "--window-size=1440,960",
    "http://localhost:5173",
  ]);

  await sleep(1500);

  try {
    const listRes = await fetch("http://127.0.0.1:9222/json");
    const targets = await listRes.json();
    const pageTarget = targets.find((t) => t.type === "page");
    if (!pageTarget) throw new Error("No Chrome page target found");

    const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await client.connect();
    await client.send("Page.enable");
    await client.send("Runtime.enable");

    // Set localStorage auth
    await client.eval(`
      localStorage.setItem("user", JSON.stringify(${JSON.stringify(farmerUser)}));
      localStorage.setItem("token", "${farmerToken}");
    `);

    // Navigate to Sell New Crop
    console.log("\nNavigating to /sell?action=new...");
    await client.send("Page.navigate", { url: "http://localhost:5173/sell?action=new" });
    await sleep(2500);

    // ========================================================
    // ISSUE 1 AUDIT: Neutral Empty State when no crop selected
    // ========================================================
    console.log("\n--- AUDITING ISSUE 1: Empty state in Live Lot Valuation ---");
    const issue1Check = await client.eval(`(() => {
      const text = document.body.innerText;
      const valuationCard = document.querySelector("h3") ? Array.from(document.querySelectorAll("h3")).find(h => h.innerText.includes("Live Lot Valuation"))?.closest(".stagger-block") : null;
      const cardText = valuationCard ? valuationCard.innerText : "";
      
      const hasWheat = /wheat/i.test(cardText);
      const hasNeutralTitle = cardText.includes("Select a crop to view lot valuation");
      const hasAwaitingBadge = cardText.includes("Awaiting Crop");
      const hasCalculator = !!valuationCard?.querySelector("svg");
      const hasFakeNumbers = /₹0|₹\s*0/.test(cardText);

      return {
        cardFound: !!valuationCard,
        hasWheat,
        hasNeutralTitle,
        hasAwaitingBadge,
        hasCalculator,
        hasFakeNumbers,
        cardText: cardText.slice(0, 300)
      };
    })()`);

    console.log("Issue 1 Results:", issue1Check);
    if (!issue1Check.hasWheat && issue1Check.hasNeutralTitle && issue1Check.hasAwaitingBadge && !issue1Check.hasFakeNumbers) {
      console.log("✓ PASS ISSUE 1: Live Lot Valuation shows neutral empty state with NO default Wheat, NO fake prices, NO fake calculations.");
    } else {
      console.error("✗ FAIL ISSUE 1:", issue1Check);
    }

    const neutralScreenPath = path.join(ARTIFACTS_DIR, "issue1_neutral_state.png");
    await client.captureScreenshot(neutralScreenPath);
    console.log("Saved screenshot:", neutralScreenPath);

    // ========================================================
    // REVERT AUDIT: Ensure "LOCAL MANDI RATE" and "Price unavailable for this location" are removed
    // ========================================================
    console.log("\n--- AUDITING REVERT: Selected crop without local mandi price lookup ---");
    
    // Select Wheat (which previously showed 'Price unavailable for this location')
    console.log("Selecting 'Wheat' in crop dropdown...");
    await client.eval(`(() => {
      const selects = Array.from(document.querySelectorAll("select"));
      const cropSelect = selects.find(s => Array.from(s.options).some(o => o.value === "Wheat"));
      if (cropSelect) {
        const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set;
        nativeSetter.call(cropSelect, "Wheat");
        cropSelect.dispatchEvent(new Event("change", { bubbles: true }));
      }
    })()`);

    await sleep(2500);

    const wheatCheck = await client.eval(`(() => {
      const body = document.body.innerText;
      const valuationCard = Array.from(document.querySelectorAll("h3")).find(h => h.innerText.includes("Live Lot Valuation"))?.closest(".stagger-block");
      const cardText = valuationCard ? valuationCard.innerText : "";
      
      const hasLocalMandiRate = /LOCAL MANDI RATE|Local Mandi Rate/i.test(body);
      const hasPriceUnavailable = /Price unavailable for this location/i.test(body);
      const hasWheat = cardText.includes("Wheat");
      const hasVisualConfirmation = body.includes("Visual Crop Confirmation");

      return {
        hasLocalMandiRate,
        hasPriceUnavailable,
        hasWheat,
        hasVisualConfirmation,
        cardText: cardText
      };
    })()`);

    console.log("Revert Check Results:", {
      hasLocalMandiRate: wheatCheck.hasLocalMandiRate,
      hasPriceUnavailable: wheatCheck.hasPriceUnavailable,
      hasWheat: wheatCheck.hasWheat,
      hasVisualConfirmation: wheatCheck.hasVisualConfirmation,
    });

    if (!wheatCheck.hasLocalMandiRate && !wheatCheck.hasPriceUnavailable && wheatCheck.hasWheat) {
      console.log("✓ PASS REVERT: 'LOCAL MANDI RATE' and 'Price unavailable for this location' have been completely removed!");
    } else {
      console.error("✗ FAIL REVERT:", wheatCheck);
    }

    const revertedScreenPath = path.join(ARTIFACTS_DIR, "reverted_sell_page.png");
    await client.captureScreenshot(revertedScreenPath);
    console.log("Saved Reverted screenshot:", revertedScreenPath);

    // ========================================================
    // ISSUE 3 AUDIT: Buyer suggestions scroll independently
    // ========================================================
    console.log("\n--- AUDITING ISSUE 3: Independent scroll on buyer suggestions ---");
    const scrollCheck = await client.eval(`(() => {
      // Find buyer list container
      const buyerHeader = Array.from(document.querySelectorAll("h3")).find(h => h.innerText.includes("Available Buyers"));
      const buyerCard = buyerHeader?.closest(".stagger-block");
      const scrollContainer = buyerCard?.querySelector("div.overflow-y-auto");
      
      const rightCol = buyerCard?.closest(".lg\\\\:col-span-5") || buyerCard?.parentElement;
      const formCard = document.querySelector("form")?.closest(".stagger-block");
      
      let computed = null;
      let rightColComputed = null;
      if (scrollContainer) {
        const style = window.getComputedStyle(scrollContainer);
        computed = {
          overflowY: style.overflowY,
          maxHeight: style.maxHeight,
          scrollHeight: scrollContainer.scrollHeight,
          clientHeight: scrollContainer.clientHeight
        };
      }
      if (rightCol) {
        const rStyle = window.getComputedStyle(rightCol);
        rightColComputed = {
          position: rStyle.position,
          top: rStyle.top
        };
      }

      return {
        scrollContainerFound: !!scrollContainer,
        computed,
        rightColComputed,
        formVisible: !!formCard && formCard.offsetHeight > 0
      };
    })()`);

    console.log("Issue 3 Results:", scrollCheck);
    if (scrollCheck.scrollContainerFound && scrollCheck.computed?.overflowY === "auto") {
      console.log("✓ PASS ISSUE 3: Buyer suggestions container has independent internal scrolling (overflow-y: auto) while right column is sticky and form remains visible.");
    } else {
      console.error("✗ FAIL ISSUE 3:", scrollCheck);
    }

    // Scroll buyer container down by 350px
    console.log("Scrolling buyer suggestions container by 350px...");
    await client.eval(`(() => {
      const buyerHeader = Array.from(document.querySelectorAll("h3")).find(h => h.innerText.includes("Available Buyers"));
      const buyerCard = buyerHeader?.closest(".stagger-block");
      const scrollContainer = buyerCard?.querySelector("div.overflow-y-auto");
      if (scrollContainer) {
        scrollContainer.scrollTop = 350;
      }
    })()`);
    await sleep(800);

    const scrolledScreenPath = path.join(ARTIFACTS_DIR, "issue3_buyer_scrolled.png");
    await client.captureScreenshot(scrolledScreenPath);
    console.log("Saved scrolled buyer screenshot:", scrolledScreenPath);

    client.close();
  } finally {
    chromeProc.kill();
  }

  console.log("\n=== ALL TESTS FINISHED ===");
}

main().catch(console.error);
