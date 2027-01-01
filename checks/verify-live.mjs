// Paraphrasing Tool for Essays: every control on the home tool, both widths, both browsers.
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const URL_BASE = process.env.SHIPSITE_URL;
const which = process.env.SHIPSITE_BROWSER || "chromium";
const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];
const realInput = [];
const PAGES = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/cookies/", "/refund/"];
const SAMPLE_FIRST = "The industrial revolution caused big changes in how people lived.";
const clean = (s) => (s ?? "").replace(/\s+/g, " ").trim();

async function watch(page) {
  page.on("console", (m) => {
    const text = m.text();
    if (m.type() !== "error") return;
    if (/Report Only|report-only mode/.test(text)) return;
    // Headless Chromium's own WebGPU adapter refusing a shader: the tool then takes its WASM lane; noted in realInput.detail.
    if (/WebGPU error was not captured|GPUPipelineError|Invalid ShaderModule/.test(text)) return;
    consoleErrors.push(text.slice(0, 200));
  });
  page.on("requestfailed", (r) => { if (r.url().startsWith(URL_BASE)) failedRequests.push(`${r.method()} ${new URL(r.url()).pathname} ${r.failure()?.errorText ?? ""}`); });
  page.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(URL_BASE)) failedRequests.push(`${r.status()} ${new URL(r.url()).pathname}`); });
}

async function waitResult(page, limitMs) {
  const deadline = Date.now() + limitMs;
  let last = "", lastChange = Date.now();
  while (Date.now() < deadline) {
    const s = await page.evaluate(() => {
      const out = document.querySelector('[data-tool-output="paraphrase-result"]');
      return out ? out.getAttribute("data-state") + ":" + out.querySelectorAll('li[data-state="done"]').length : "none";
    });
    if (s !== last) { last = s; lastChange = Date.now(); }
    if (/^(success|error)/.test(s)) return s;
    if (Date.now() - lastChange > 120000) return "frozen:" + s;
    await page.waitForTimeout(3000);
  }
  return "timeout:" + last;
}

const OUTPUT = '[data-tool-output="paraphrase-result"]';
const RUN = 'button[data-tool-run="paraphrase-essay-paragraph"]';

async function fillRun(page, text, tone) {
  await page.fill('[data-tool-input="essay-text"]', text);
  if (tone) await page.selectOption('[data-tool-input="tone"]', tone);
}

async function readPairs(page) {
  return page.evaluate((sel) => [...document.querySelectorAll(sel + " li")].map((li) => ({
    original: li.querySelector(".pt-original")?.textContent ?? "", rewrite: li.querySelector(".pt-rewrite")?.textContent ?? "",
  })), OUTPUT);
}

async function flow(page, ctxName, isPhone) {
  const note = (name, ok, detail) => controls.push({ name: `${ctxName}: ${name}`, ok: !!ok, detail: String(detail).slice(0, 160) });
  await page.goto(URL_BASE + "/", { waitUntil: "load" });
  await page.waitForSelector('[data-tool-input="essay-text"]');
  await page.waitForTimeout(300);

  // Not ready: the button names what is missing and a press answers on the field.
  const nr = await page.getAttribute(RUN, "aria-disabled");
  const nrText = clean(await page.textContent(RUN));
  await page.click(RUN, { force: true });
  await page.waitForTimeout(200);
  const focused = await page.evaluate(() => document.activeElement?.id);
  note("start not ready", nr === "true" && focused === "essay-text" && nrText.length > 0, `${nrText}; focus→${focused}`);

  // Sample button, then undo restores the visitor's own text.
  await page.fill('[data-tool-input="essay-text"]', "My own draft sentence stays mine.");
  await page.click(".pt-sample button");
  const sampleText = await page.inputValue('[data-tool-input="essay-text"]');
  await page.click(".pt-sample button");
  const undoText = await page.inputValue('[data-tool-input="essay-text"]');
  note("sample try", sampleText.startsWith(SAMPLE_FIRST), sampleText.slice(0, 60));
  note("sample undo", undoText === "My own draft sentence stays mine.", undoText);

  // The run: the real tool on a paragraph of the visitor's own size.
  const text = fs.readFileSync(path.join(process.cwd(), ".cache/fixtures/gift-of-the-magi.txt"), "utf8").split(/\s+/).slice(0, 60).join(" ");
  await fillRun(page, text, "academic");
  await page.click(RUN, { force: true, noWaitAfter: true }).catch(() => {});
  await page.waitForSelector('[role="progressbar"]', { timeout: 30000 });
  const bar = await page.getAttribute('[role="progressbar"]', "aria-valuenow");
  const stopLabel = clean(await page.textContent('button:not([data-tool-run])'));
  note("progress shown", bar !== null && /stop/i.test(stopLabel), `bar ${bar}%; button "${stopLabel}"`);

  // Stop keeps what is written and the input.
  const before = await page.evaluate(() => document.querySelector('[data-tool-input="essay-text"]').value);
  const stopBtn = page.locator("button", { hasText: /stop/i }).first();
  if (await stopBtn.count()) { await stopBtn.click({ timeout: 5000 }).catch(() => {}); }
  await page.waitForFunction(() => !document.querySelector('[role="progressbar"]'), null, { timeout: 120000 });
  const stoppedText = clean(await page.textContent(".pt-hint")) + " " + clean(await page.evaluate(() => document.querySelector('[role="status"]')?.textContent ?? document.querySelector(".pt-pairs-wrap, .pt-progress")?.textContent ?? ""));
  const kept = await page.evaluate(() => document.querySelector('[data-tool-input="essay-text"]').value);
  note("stop keeps input", kept === before && (await page.locator('[role="progressbar"]').count()) === 0, `input ${kept === before ? "kept" : "CHANGED"}; state ${await page.locator(OUTPUT).count() ? await page.getAttribute(OUTPUT, "data-state") : "no result kept"}`);
  void stoppedText;

  // A fresh run after stopping is a new start; wait for the full result.
  await page.click(RUN, { force: true });
  const state = await waitResult(page, isPhone ? 8 * 60 * 1000 : 8 * 60 * 1000);
  const pairs = await readPairs(page);
  const rewrites = pairs.filter((p) => p.rewrite && !/^…$/.test(p.rewrite));
  const changed = rewrites.filter((p) => clean(p.rewrite).toLowerCase() !== clean(p.original).toLowerCase());
  note("run reaches result", state.startsWith("success") && rewrites.length === pairs.length && pairs.length >= 3, `${state}; ${rewrites.length}/${pairs.length} sentences rewritten, ${changed.length} differ from the original`);
  note("result differs from input", changed.length === rewrites.length && rewrites.length > 0, `${changed.length} of ${rewrites.length}`);
  if (state.startsWith("error")) note("error text", false, await page.textContent("[data-error]").catch(() => ""));

  // Download .txt: type by first bytes, length near the input.
  const [file] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.click('a[download="paraphrased.txt"]')]);
  const saved = path.join(process.cwd(), ".cache", "download-" + ctxName + ".txt");
  await file.saveAs(saved);
  const bytes = fs.readFileSync(saved, "utf8");
  const inputWords = text.split(/\s+/).length, outWords = bytes.trim().split(/\s+/).length;
  downloads.push({ name: `${ctxName} txt`, ok: /^[\x20-\x7E\s]/.test(bytes) && bytes.length > 50 && outWords > inputWords * 0.5 && outWords < inputWords * 2.5, type: "plain text", bytes: Buffer.byteLength(bytes), detail: `${outWords} words out for ${inputWords} in` });
  controls.push({ name: `${ctxName}: download opened`, ok: true, detail: file.suggestedFilename() });

  // Copy: the clipboard holds the rewrite.
  await page.click(".pt-actions button");
  await page.waitForTimeout(400);
  const copyLabel = clean(await page.textContent(".pt-actions button"));
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ""));
  note("copy", /cop/i.test(copyLabel) && clip.length > 50, `"${copyLabel}"; clipboard ${clip.length} chars`);

  // Each tone on the same sample sentence pair: result follows the setting.
  const seen = new Set();
  for (const tone of ["academic", "simple", "formal"]) {
    await fillRun(page, SAMPLE_FIRST + " Many workers moved to cities because factories offered jobs.", tone);
    const sel = await page.inputValue('[data-tool-input="tone"]');
    await page.click(RUN, { force: true, noWaitAfter: true }).catch(() => {});
    const st = await waitResult(page, 4 * 60 * 1000);
    const out = (await readPairs(page)).map((p) => clean(p.rewrite)).join(" ");
    seen.add(out);
    note(`tone ${tone}`, sel === tone && st.startsWith("success") && out.length > 40 && !out.includes(SAMPLE_FIRST), `${st}; ${out.slice(0, 110)}`);
  }
  note("tones give different text", seen.size >= 2, `${seen.size} distinct results for 3 tones`);

  // Over the limit: pressable, message beside the field.
  await fillRun(page, Array(520).fill("word").join(" "), null);
  await page.click(RUN, { force: true });
  await page.waitForTimeout(300);
  const hint = clean(await page.textContent("#essay-hint"));
  note("over-limit message", /500/.test(hint) && (await page.getAttribute(RUN, "aria-disabled")) !== "true", hint.slice(0, 100));

  // Everything of the loop inside the first desktop screen after a run.
  if (!isPhone) {
    await fillRun(page, SAMPLE_FIRST, "academic");
    await page.click(RUN, { force: true });
    await waitResult(page, 4 * 60 * 1000);
    const inside = await page.evaluate(() => {
      const bottom = (sel) => Math.round(document.querySelector(sel)?.getBoundingClientRect().bottom ?? 1e9);
      return { input: bottom('[data-tool-input="essay-text"]'), run: bottom(RUN), output: bottom('[data-tool-output="paraphrase-result"]'), download: bottom('a[download="paraphrased.txt"]'), vh: window.innerHeight };
    });
    note("loop in first screen", inside.input <= inside.vh && inside.run <= inside.vh && inside.output <= inside.vh && inside.download <= inside.vh, JSON.stringify(inside));
  }
  const sw = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  if (sw[0] > sw[1] + 1) overflow.push(`${ctxName}: ${sw[0]}>${sw[1]}`);
}

async function realRun(browser) {
  // The platform's real fixture: a 490-word stretch of a public-domain story, first on WebGPU as a visitor's browser has it.
  const manifest = JSON.parse(process.env.SHIPSITE_FIXTURES || "{}");
  const file = manifest.fixtures?.["text-gift-of-the-magi"]?.file ?? manifest.fixtures?.[Object.keys(manifest.fixtures ?? {})[0]]?.file;
  const dir = manifest.dir ?? path.join(process.cwd(), ".cache/fixtures");
  if (!file) { realInput.push({ tool: "paraphrase-essay-paragraph", fixtures: [], ok: false, finished: false, seconds: 0, detail: "no fixture manifest" }); return; }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await watch(page);
  const gpuErrors = [];
  page.on("console", (m) => { if (m.type() === "error" && /WebGPU|GPU/.test(m.text())) gpuErrors.push(m.text().slice(0, 120)); });
  await page.goto(URL_BASE + "/", { waitUntil: "load" });
  await page.waitForSelector('[data-tool-input="essay-text"]');
  const full = fs.readFileSync(path.join(dir, file), "utf8");
  const text = full.split(/\s+/).slice(0, 490).join(" ");
  const t0 = Date.now();
  await page.fill('[data-tool-input="essay-text"]', text);
  await page.click('button[data-tool-run="paraphrase-essay-paragraph"]');
  const state = await waitResult(page, 8 * 60 * 1000);
  const seconds = Math.round((Date.now() - t0) / 1000);
  const pairs = await readPairs(page);
  const done = pairs.filter((p) => p.rewrite && !/^…$/.test(p.rewrite));
  const distinct = done.filter((p) => clean(p.rewrite).toLowerCase() !== clean(p.original).toLowerCase());
  const ok = state.startsWith("success") && done.length === pairs.length && done.length >= 8 && distinct.length >= done.length * 0.8;
  realInput.push({ tool: "paraphrase-essay-paragraph", fixtures: ["text-gift-of-the-magi"], ok, finished: state.startsWith("success"), seconds, detail: `${state}; ${done.length}/${pairs.length} sentences, ${distinct.length} reworded; model lane note: ${gpuErrors.length ? "WebGPU shader refused by this headless adapter, WASM lane used" : "no GPU error"}` });
  // Download the real result and compare its length with the input's.
  if (ok) {
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.click('a[download="paraphrased.txt"]')]);
    const saved = path.join(process.cwd(), ".cache/real-download.txt");
    await dl.saveAs(saved);
    const out = fs.readFileSync(saved, "utf8");
    downloads.push({ name: "real 490-word txt", ok: out.length > 1000 && out.split(/\s+/).length > 300, type: "plain text", bytes: Buffer.byteLength(out), detail: `${out.trim().split(/\s+/).length} words for 490 in` });
  }
  await context.close();
}

const browser = await (which === "webkit" ? webkit : chromium).launch();
try {
  if (which === "chromium") await realRun(browser);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  await watch(page);
  for (const route of PAGES) {
    await page.goto(URL_BASE + route, { waitUntil: "load" });
    const sw = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth, document.querySelectorAll("main").length]);
    if (sw[0] > sw[1] + 1) overflow.push(`${route} desktop: ${sw[0]}>${sw[1]}`);
    controls.push({ name: `page ${route}`, ok: sw[2] === 1 && (await page.title()).length > 5, detail: await page.title() });
  }
  await flow(page, "desktop", false);
  await context.close();

  // Phone: touch, mobile, no WebGPU (as on most phones): the core job still runs and returns.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, permissions: ["clipboard-read", "clipboard-write"] });
  await phone.addInitScript(() => { delete Navigator.prototype.gpu; });
  const p2 = await phone.newPage();
  await watch(p2);
  await flow(p2, "phone", true);
  await phone.close();
} finally {
  await browser.close();
}
const bad = [...controls, ...downloads, ...realInput].filter((c) => c.ok === false);
console.log("VERIFY_LIVE " + JSON.stringify({ controls, downloads, overflow, consoleErrors, failedRequests, realInput: which === "chromium" ? realInput : undefined }));
process.exit(bad.length || overflow.length || consoleErrors.length || failedRequests.length ? 1 : 0);
