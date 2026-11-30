import { describe, expect, it } from "vitest";
import { isCanvasTextTarget, routeFlowLine, segmentHitsObstacle, smoothFlowConnection, roundedFlowPath } from "./flowCanvas";

describe("continuous connections", () => {
  it("connects nearby handles with one curve rather than a staircase", () => {
    const line = smoothFlowConnection({x:104,y:169},{x:218,y:176},{x:1,y:0},{x:-1,y:0},[]);
    expect(line?.path).toContain(" C ");
    expect(line?.path).not.toContain(" L ");
    expect(line?.label.y).toBeCloseTo(172.5);
  });
  it("rejects a direct curve blocked by another card", () => {
    expect(smoothFlowConnection({x:0,y:50},{x:500,y:50},{x:1,y:0},{x:-1,y:0},[{x:200,y:0,width:100,height:100}])).toBeNull();
  });
  it("does not detour above distant cards when endpoints are close", () => {
    const line = smoothFlowConnection({x:0,y:100},{x:90,y:120},{x:1,y:0},{x:-1,y:0},[{x:2000,y:-10000,width:200,height:100}]);
    expect(line?.label.y).toBeCloseTo(110);
    expect(line?.path).not.toContain("-10000");
  });
  it("removes redundant stubs before rounding obstacle paths", () => {
    const line=roundedFlowPath([{x:0,y:0},{x:28,y:0},{x:100,y:0},{x:100,y:100}],24);
    expect(line.path).toBe("M 0,0 L 76,0 Q 100,0 100,24 L 100,100");
  });
});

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