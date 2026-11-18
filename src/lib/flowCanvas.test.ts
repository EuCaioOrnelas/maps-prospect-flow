import { describe, expect, it } from "vitest";
import { isCanvasTextTarget, routeFlowLine, segmentHitsObstacle } from "./flowCanvas";

describe("flow canvas routing", () => {
  it("keeps a straight connection when its path is clear", () => {
    expect(routeFlowLine({ x: 300, y: 60 }, { x: 600, y: 60 }, [])).toEqual([{ x: 300, y: 60 }, { x: 600, y: 60 }]);
  });
  it("avoids intervening cards, not just the source", () => {
    const cards = [{ x: 350, y: 0, width: 160, height: 140 }, { x: 560, y: -100, width: 120, height: 190 }];
    const route = routeFlowLine({ x: 300, y: 60 }, { x: 750, y: 60 }, cards);
    expect(route).not.toBeNull();
    expect(route?.length).toBeGreaterThan(2);
    for (let i = 1; route && i < route.length; i++) {
      for (const card of cards) expect(segmentHitsObstacle(route[i-1], route[i], card)).toBe(false);
    }
  });
  it("routes backward outside both endpoint cards", () => {
    const cards = [{ x: 400, y: 0, width: 200, height: 140 }, { x: 0, y: 0, width: 200, height: 140 }];
    const route = routeFlowLine({ x: 628, y: 60 }, { x: -28, y: 60 }, cards);
    expect(route).not.toBeNull();
    for (let i = 1; route && i < route.length; i++) {
      for (const card of cards) expect(segmentHitsObstacle(route[i-1], route[i], card)).toBe(false);
    }
  });
});

describe("keyboard focus", () => {
  it.each(["input", "textarea", "select"])("keeps commands inside %s", tag => {
    expect(isCanvasTextTarget(document.createElement(tag))).toBe(true);
  });
  it("keeps commands in children of a rich text editor", () => {
    const editor = document.createElement("div"); editor.contentEditable = "true";
    editor.setAttribute("contenteditable", "true");
    const child = document.createElement("span"); editor.append(child);
    expect(isCanvasTextTarget(child)).toBe(true);
  });
  it("allows canvas shortcuts after leaving the input", () => {
    expect(isCanvasTextTarget(document.createElement("div"))).toBe(false);
  });
});