import { describe, expect, it } from "vitest";
import { fontFaces, rootVariableNames } from "../src/fetchers/css.js";

describe("stylesheet scanning", () => {
  const css = `
    /* comment :root { --ignored: red } */
    :root, [data-theme="light"] { --brand: #635bff; --radius: 8px; }
    .card { --not-root: blue; }
    @media (min-width: 600px) { :root { --space: 4px } }
    @font-face { font-family: "Söhne"; src: url(/fonts/sohne.woff2) format("woff2"), url('/fonts/sohne.woff'); font-weight: 400 700; }
  `;

  it("finds custom properties declared on root selectors only", () => {
    const names = rootVariableNames(css);
    expect(names).toContain("--brand");
    expect(names).toContain("--radius");
    expect(names).toContain("--space");
    expect(names).not.toContain("--not-root");
    expect(names).not.toContain("--ignored");
  });

  it("parses @font-face with absolute URLs", () => {
    const [face] = fontFaces(css, "https://cdn.acme.test/css/main.css");
    expect(face?.family).toBe("Söhne");
    expect(face?.weight).toBe("400 700");
    expect(face?.src).toEqual(["https://cdn.acme.test/fonts/sohne.woff2", "https://cdn.acme.test/fonts/sohne.woff"]);
  });
});
