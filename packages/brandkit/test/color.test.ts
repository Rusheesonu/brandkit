import { describe, expect, it } from "vitest";
import { chroma, contrastRatio, deltaE, flatten, hueDistance, parseCssColor, parseHex, toHex, wcag } from "../src/color.js";

describe("color math", () => {
  it("parses hex in all lengths", () => {
    expect(parseHex("#fff")).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHex("635BFF")).toEqual({ r: 99, g: 91, b: 255 });
    expect(parseHex("#635bff80")).toEqual({ r: 99, g: 91, b: 255 });
    expect(parseHex("nope")).toBeNull();
  });

  it("parses computed-style rgb() and rgba()", () => {
    expect(parseCssColor("rgb(99, 91, 255)")).toEqual({ rgb: { r: 99, g: 91, b: 255 }, alpha: 1 });
    expect(parseCssColor("rgba(0, 0, 0, 0.5)")?.alpha).toBe(0.5);
    expect(parseCssColor("rgb(0 0 0 / 50%)")?.alpha).toBe(0.5);
    expect(parseCssColor("transparent")).toBeNull();
  });

  it("computes WCAG contrast", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBe(21);
    expect(contrastRatio("#ffffff", "#ffffff")).toBe(1);
    const pair = wcag("#767676", "#ffffff");
    expect(pair.aa).toBe(true); // #767676 is the classic AA-passing grey (4.54:1)
    expect(wcag("#777777", "#ffffff").aa).toBe(false);
  });

  it("measures perceptual distance in OKLab", () => {
    expect(deltaE("#635bff", "#635bff")).toBe(0);
    expect(deltaE("#635bff", "#625afe")).toBeLessThan(0.01);
    expect(deltaE("#635bff", "#ff5b63")).toBeGreaterThan(0.2);
  });

  it("separates neutrals from colors and compares hues", () => {
    expect(chroma("#808080")).toBeLessThan(0.01);
    expect(chroma("#635bff")).toBeGreaterThan(0.15);
    expect(hueDistance("#635bff", "#7a73ff")).toBeLessThan(10);
    expect(hueDistance("#635bff", "#81b81a")).toBeGreaterThan(90);
  });

  it("flattens translucent colors onto their background", () => {
    expect(toHex(flatten({ r: 0, g: 0, b: 0 }, 0.5, { r: 255, g: 255, b: 255 }))).toBe("#808080");
  });
});
