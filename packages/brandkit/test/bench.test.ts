import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runBench } from "../bench/bench.js";
import { benchGold } from "../bench/brands.js";
import { extractHtml } from "../bench/conditions.js";
import { FakeJudge, FakeModel } from "../bench/fake.js";
import { realLines } from "../bench/judge.js";
import { renderPage } from "../bench/render.js";
import { bootstrap, fontOk, scorePage } from "../bench/score.js";

const here = path.dirname(fileURLToPath(import.meta.url));
let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => browser?.close());

describe("rendering and measuring", () => {
  it("reads the CTA fill, background, text and declared fonts the page actually renders", async () => {
    const html = `<html><head><style>
      body{margin:0;background:rgb(10,10,10);color:#eee;font-family:'DM Sans',Arial}
      nav a{color:#888}
      h1{font-family:"Ibarra Real Nova",serif;color:oklch(0.97 0 0)}
      .cta{display:inline-block;padding:16px 24px;background:#ee724a;color:#fff}
      .ghost{display:inline-block;padding:16px 24px;background:transparent}
    </style></head><body><nav><a href="#">Docs</a></nav><h1>Ship it</h1>
      <p>A sentence of body copy that is long enough to count as text.</p>
      <a class="ghost" href="#">Learn more</a><a class="cta" href="#">Start</a></body></html>`;
    const { measured, screenshot } = await renderPage(browser, html);
    expect(measured).toMatchObject({ primary: "#ee724a", primarySource: "cta-fill", background: "#0a0a0a", text: "#f5f5f5", headingFont: "Ibarra Real Nova", bodyFont: "DM Sans" });
    expect(screenshot.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8])); // JPEG
  });

  it("counts a styled span as the call to action, since pages have no script", async () => {
    const html = `<html><head><style>body{margin:0;background:#f4efe6} .btn{display:inline-block;padding:17px 26px;background:#b3261e;color:#fff}</style></head>
      <body><h1>Letters</h1><div class="ctas"><span class="btn">Start writing</span></div></body></html>`;
    const { measured } = await renderPage(browser, html);
    expect(measured).toMatchObject({ primary: "#b3261e", primarySource: "cta-fill", background: "#f4efe6" });
  });

  it("takes the hero's main button over a nav button, and body color under gradient text", async () => {
    const html = `<html><head><style>body{margin:0;background:#08090a;color:#f7f8f8}
      header{height:60px} header a{background:#fff;color:#000;padding:8px 14px;display:inline-block}
      h1{background:linear-gradient(#fff,#888);-webkit-background-clip:text;color:transparent}
      .go{display:inline-block;padding:16px 28px;background:#5e6ad2;color:#fff}</style></head>
      <body><header><a href="#">Sign up</a></header><h1>Plan and build</h1>
      <p style="color:#8a8f98">Purpose-built for planning and building products with a team.</p><a class="go" href="#">Start building</a>
      <a href="#" style="display:block;width:900px;height:300px;background:#0f1011">a big app mock, not a button</a></body></html>`;
    const { measured } = await renderPage(browser, html);
    expect(measured).toMatchObject({ primary: "#5e6ad2", text: "#ffffff" });
  });

  it("sees a color whose blue channel is zero (rgb(255, 77, 0) is orange, not transparent)", async () => {
    const html = `<html><body style="margin:0;padding-top:120px;background:#f9f9f9"><h1>Crawl</h1><a href="#" style="display:inline-block;padding:16px 24px;background:#ff4d00">Start</a></body></html>`;
    const { measured } = await renderPage(browser, html);
    expect(measured).toMatchObject({ primary: "#ff4d00", ctaFills: ["#ff4d00"] });
  });

  it("blocks network requests other than Google Fonts", async () => {
    const { measured } = await renderPage(browser, `<html><body style="background:url(https://example.com/x.png) #fff"><h1>Hi</h1><link rel=stylesheet href="https://evil.example/x.css"></body></html>`);
    expect(measured.background).toBe("#ffffff");
  });

  it("scores against gold with the eval's tolerances", () => {
    const gold = benchGold()["letter.dev"]!;
    const s = scorePage({ primary: "#201e20", primarySource: "cta-fill", ctaFills: [], background: "#ffffff", text: "#000000", headingFont: "Ibarra Real Nova", bodyFont: "Inter", copy: "" }, gold);
    expect(s).toEqual({ primary: true, background: true, text: false, headingFont: true, bodyFont: false });
    expect(fontOk("Söhne", ["sohne-var", "Söhne"])).toBe(true);
    expect(fontOk("Mona Sans Mono", ["Mona Sans"])).toBe(false);
  });
});

describe("helpers", () => {
  it("pulls HTML out of a fenced reply, or the bare document", () => {
    expect(extractHtml("Here you go:\n```html\n<html><body>x</body></html>\n```\nEnjoy")).toBe("<html><body>x</body></html>");
    expect(extractHtml("Sure. <html><body>y</body></html> done")).toBe("<html><body>y</body></html>");
  });

  it("keeps real sentences for the voice judge and drops navigation", () => {
    const lines = realLines([
      { tag: "a", text: "Pricing" },
      { tag: "h1", text: "Financial infrastructure to grow your revenue" },
      { tag: "button", text: "Start now and see" },
      { tag: "p", text: "Join the millions of companies that use Stripe to accept payments online." },
    ]);
    expect(lines).toEqual(["Financial infrastructure to grow your revenue", "Join the millions of companies that use Stripe to accept payments online."]);
  });

  it("bootstraps over brands, reproducibly", () => {
    const xs = [[1, 1], [0, 0], [1, 0], [1, 1]];
    const a = bootstrap(xs);
    expect(a).toEqual(bootstrap(xs));
    expect(a[0]).toBeLessThan(0.625);
    expect(a[1]).toBeGreaterThan(0.625);
  });
});

describe("the whole bench, with scripted models", () => {
  let out: string;
  beforeAll(async () => {
    out = await mkdtemp(path.join(tmpdir(), "brandbench-"));
  });
  afterAll(async () => rm(out, { recursive: true, force: true }));

  it("runs every condition through MCP, rendering, scoring and judging, then resumes from disk", async () => {
    const opts = {
      brands: [{ domain: "linear.app" }],
      gold: benchGold(),
      model: new FakeModel(),
      judge: new FakeJudge(),
      kitProvider: null,
      runs: 1,
      outDir: out,
      snapshotDir: path.join(here, "../evals/snapshots"),
      referenceDir: path.join(here, "../bench/reference"),
    };
    const r = await runBench(opts);
    expect(r.pages.map((p) => p.condition)).toEqual(["none", "design-md", "brandkit-mcp"]);
    const mcp = r.pages.find((p) => p.condition === "brandkit-mcp")!;
    expect(mcp.toolCalls).toEqual([{ name: "get_brand", args: { domain: "linear.app" } }]);
    expect(mcp.contextChars).toBeGreaterThan(500);
    expect(mcp.fieldScore).toBe(1); // the kit carries Linear's real colors and fonts
    expect(r.pages.find((p) => p.condition === "none")!.fieldScore).toBeLessThan(1);
    expect(r.voice).toHaveLength(3);
    expect(r.summary.all.brands).toBe(1);

    // Score-only reuses what's on disk and makes no model calls.
    const noModel = { id: "none", turn: () => Promise.reject(new Error("model called")) };
    const again = await runBench({ ...opts, model: noModel, judge: { ...new FakeJudge(), complete: () => Promise.reject(new Error("judge called")) } as never, scoreOnly: true });
    expect(again.pages.map((p) => p.fieldScore)).toEqual(r.pages.map((p) => p.fieldScore));
    expect(JSON.parse(await readFile(path.join(out, "linear.app/brandkit-mcp-1.gen.json"), "utf8")).turns).toBe(2);
  });
});
