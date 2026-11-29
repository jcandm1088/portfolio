/* Content-fidelity and function checks for the rendered portfolio.

   Usage:
     python3 tools/extract_source.py "/path/to/source.docx" > /tmp/source.json
     (serve the folder that CONTAINS the repo, so the site lives under /portfolio/)
     node tools/verify_site.js /tmp/source.json http://localhost:8766/portfolio/

   Requires Playwright (Chromium). Compares the text a browser actually renders
   against paragraphs extracted independently from the Word document. Only
   whitespace is normalised; every other character must match exactly. */
const { chromium } = require("playwright");
const fs = require("fs");

const [srcPath, base] = process.argv.slice(2);
const src = JSON.parse(fs.readFileSync(srcPath, "utf8")).paragraphs;
const norm = (s) => s.replace(/\s+/g, " ").trim();
const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: !!ok, detail });

// Wording changes the author has explicitly authorized but has NOT yet made in
// the source document. Each must match BOTH the exact current source text and
// the exact approved website text; anything else fails. Once the source document
// is updated, the entry reports "reconciled" and should be deleted from this list.
// R-005 (Entry 1) and R-011 (Entry 2) were reconciled in the source document (CP4-A).
// R-025 remains: the updated source reads "RUN" where the authorized title reads "Run".
const AUTHORIZED = {
  P30: { ref: "R-025 (unresolved: source capitalization)", source: "Entry 3 - Roll, Crawl, RUN App",
         website: "Entry 3 - Roll, Crawl, Run App" },
};
// Entry headings: the website shows the "Entry N" label and the title separately and never
// displays the separator between them, so a hyphen, en dash or em dash there is treated as
// the same separator. The label and the title themselves are compared exactly.
const normHeading = (h) => h.replace(/^(Entry \d+) [-\u2013\u2014] /, "$1 - ");
const authorized = [];

const LEADS = ["Summary.", "The problem.", "What I built.", "How I tested it.",
  "What I changed.", "Limits and supervision.", "What this shows.", "See it."];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const failedRequests = [];
  page.on("response", (r) => { if (r.status() >= 400) failedRequests.push(`${r.status()} ${r.url()}`); });
  await page.goto(base, { waitUntil: "networkidle" });

  const dom = await page.evaluate(() => {
    const t = (el) => (el ? el.innerText : null);
    const out = { blocks: [], heads: {}, hrefs: {} };
    document.querySelectorAll("[data-src],[data-src-lead],[data-src-heading]").forEach((el) => {
      if (el.dataset.src) out.blocks.push({ id: el.dataset.src, text: t(el) });
      if (el.dataset.srcHeading) {
        const h2 = el.closest(".entry__head").querySelector("h2");
        // textContent, not innerText: the "Entry N" label is uppercased by CSS only.
        out.blocks.push({ id: el.dataset.srcHeading, text: `${el.textContent} - ${t(h2)}` });
      }
      if (el.dataset.srcLead) {
        const id = el.dataset.srcLead;
        const body = document.querySelector(`[data-src-body="${id}"]`);
        if (body) {
          out.blocks.push({ id, text: `${t(el)} ${t(body)}`, lead: t(el) });
        } else {
          // "See it" paragraphs: the URL is not displayed (R-019); it lives in the
          // button(s) tagged with the same source paragraph id.
          const links = document.querySelector(`[data-src-link="${id}"]`);
          const btn = links && links.querySelector("a.button--primary");
          out.blocks.push({ id, linkOnly: true, lead: t(el), href: btn ? btn.getAttribute("href") : null });
          if (btn) out.hrefs[id] = btn.getAttribute("href");
        }
      }
    });
    const li = document.querySelector("[data-src-href]");
    out.blocks.push({ id: li.dataset.srcHref, text: li.getAttribute("href"), hrefOnly: true });
    return out;
  });

  // 1. Every non-empty source paragraph appears on the page, exactly, once.
  const byId = {};
  dom.blocks.forEach((b) => { (byId[b.id] = byId[b.id] || []).push(b); });
  // The page tags each block with its paragraph number in the .docx (e.g. "P12").
  // Sorted by that number, the blocks must line up one-to-one with the
  // non-empty source paragraphs.
  const ids = Object.keys(byId).sort((a, b) => +a.slice(1) - +b.slice(1));
  check("source paragraph count matches rendered blocks", ids.length === src.length,
    `source=${src.length} rendered=${ids.length}`);
  ids.forEach((id, i) => {
    const want = normHeading(norm(src[i] || ""));
    const got = norm(byId[id][0].text || "");
    const blk = byId[id][0];
    if (blk.linkOnly) {
      // The source paragraph must be exactly "See it." plus a URL (optionally a
      // closing period), so that no prose can be hidden behind a button, and that
      // URL must be the button's exact destination.
      const m = want.match(/^See it\. (https?:\/\/\S+?)\.?$/);
      const ok = byId[id].length === 1 && !!m && blk.lead.trim() === "See it." && blk.href === (m && m[1]);
      check(`link paragraph ${id}: heading shown, button destination equals source URL`, ok,
        `\n    SOURCE:  ${want}\n    HEADING: ${blk.lead}\n    BUTTON:  ${blk.href}`);
      return;
    }
    const auth = AUTHORIZED[id];
    if (auth && want === got) {
      check(`text ${id}`, true);
      authorized.push(`${id} (${auth.ref}): RECONCILED, source document now matches; remove from AUTHORIZED`);
      return;
    }
    if (auth) {
      const ok = byId[id].length === 1 && want === auth.source && got === auth.website;
      check(`authorized difference ${id} (${auth.ref}) matches approved wording exactly`, ok,
        `\n    SOURCE:  ${want}\n    WEBSITE: ${got}`);
      if (ok) authorized.push(`${id} (${auth.ref})\n      source:  ${want}\n      website: ${got}`);
      return;
    }
    const ok = byId[id].length === 1 && want === got;
    check(`text ${id}`, ok, ok ? "" : `\n    SOURCE:  ${want}\n    WEBSITE: ${got}`);
  });

  // 2. Eight subheadings per entry, in order.
  const entries = await page.$$eval("article.entry", (arts) => arts.map((a) =>
    [...a.querySelectorAll("[data-src-lead]")].map((e) => e.innerText.trim())));
  check("three entries present", entries.length === 3, `found ${entries.length}`);
  entries.forEach((leads, i) => check(`entry ${i + 1}: 8 subheadings in order`,
    JSON.stringify(leads) === JSON.stringify(LEADS), leads.join(" | ")));

  // 3. Project links exactly match the source URLs; DOM order of blocks follows the source order.
  for (const [id, href] of Object.entries(dom.hrefs)) {
    const srcText = src[ids.indexOf(id)];
    check(`See it URL ${id} matches source`, srcText.includes(href) && !href.endsWith("."), href);
    const shown = await page.$$eval(`.part--see`, (ss, h) => ss.filter((x) => x.innerText.includes(h)).length, href);
    check(`See it does not display the raw URL ${href} (R-019)`, shown === 0, `${shown}`);
    const inSeeIt = await page.$$eval(`.part--see a.button--primary[href="${href}"]`, (a) => a.length);
    const all = await page.$$eval(`a.button--primary[href="${href}"]`, (a) => a.length);
    const off = await page.$$eval(`a[href^="http"]`, (as, h) => as.filter((a) => a.hostname === new URL(h).hostname && a.pathname.replace(/\/$/, "") === new URL(h).pathname.replace(/\/$/, "") && a.getAttribute("href") !== h).length, href);
    check(`See it has a project button using the source URL (${href})`, inSeeIt === 1, `${inSeeIt} in See it, ${all} total`);
    check(`no link points to a variant of ${href}`, off === 0, `${off} variants`);
  }
  const domOrder = dom.blocks.map((b) => b.id);
  const sorted = [...domOrder].filter((v, i, a) => a.indexOf(v) === i);
  check("content order follows source order (P3 link handled separately)",
    JSON.stringify(sorted.filter((x) => x !== "P3")) === JSON.stringify(ids.filter((x) => x !== "P3")));

  // 3b. The entry index repeats each entry title exactly.
  const idx = await page.evaluate(() => [...document.querySelectorAll(".index__name")].map((e) => e.textContent));
  const titles = await page.evaluate(() => [...document.querySelectorAll(".entry__title")].map((e) => e.textContent));
  check("entry index titles match entry headings", JSON.stringify(idx) === JSON.stringify(titles), idx.join(" | "));

  // 4. Everything visible in <main> that is NOT source prose (for human review).
  const extra = await page.evaluate(() => {
    const skip = (n) => n.parentElement.closest("[data-src],[data-src-lead],[data-src-body],[data-src-heading],.entry__title,.index__name,script,style");
    const w = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
    const s = new Set(); let n;
    while ((n = w.nextNode())) { const v = n.nodeValue.trim(); if (v && !skip(n) && n.parentElement.offsetParent !== null) s.add(v); }
    return [...s];
  });

  // 5. Internal anchors resolve; assets load.
  const anchors = await page.$$eval("a[href^='#']", (as) => as.map((a) => a.getAttribute("href")));
  const missing = await page.evaluate((as) => as.filter((h) => h !== "#" && !document.querySelector(h)), anchors);
  check("all internal anchors resolve", missing.length === 0, missing.join(", "));
  const assets = await page.evaluate(() => [
    ...[...document.querySelectorAll("a.zoom, a[href$='.pdf']")].map((a) => a.href),
    ...[...document.images].map((i) => i.currentSrc || i.src)].filter(Boolean));
  const bad = [];
  for (const u of [...new Set(assets)]) {
    const r = await page.request.get(u);
    if (!r.ok()) bad.push(`${r.status()} ${u}`);
  }
  check(`all ${new Set(assets).size} image/PDF assets return 200`, bad.length === 0, bad.join("\n"));
  check("no failed network requests on load", failedRequests.length === 0, failedRequests.join("\n"));

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  results.forEach((r) => console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail && !r.ok ? "  " + r.detail : ""}`));
  console.log(`\nAuthorized wording differences from the source document (pending source update):`);
  authorized.forEach((a) => console.log(`  · ${a}`));
  console.log(`\nInterface text outside the source prose (review that none of it is a substantive claim):`);
  extra.forEach((e) => console.log(`  · ${e}`));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  process.exit(failed.length ? 1 : 0);
})();
