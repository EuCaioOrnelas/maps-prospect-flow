export type Point = { x: number; y: number };
export type FlowObstacle = { x: number; y: number; width: number; height: number };

export function isCanvasTextTarget(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]');
}

const inside = (p: Point, r: FlowObstacle) => p.x > r.x && p.x < r.x + r.width && p.y > r.y && p.y < r.y + r.height;

/** Prefer one continuous curve when no intervening card blocks it. */
export function smoothFlowConnection(source: Point, target: Point, sourceDirection: Point, targetDirection: Point, cards: FlowObstacle[]) {
  const reach = Math.min(180, Math.max(24, Math.hypot(target.x-source.x, target.y-source.y) * 0.45));
  const a = { x: source.x + sourceDirection.x * reach, y: source.y + sourceDirection.y * reach };
  const b = { x: target.x + targetDirection.x * reach, y: target.y + targetDirection.y * reach };
  const sample = (t: number) => ({
    x: (1-t)**3*source.x + 3*(1-t)**2*t*a.x + 3*(1-t)*t*t*b.x + t**3*target.x,
    y: (1-t)**3*source.y + 3*(1-t)**2*t*a.y + 3*(1-t)*t*t*b.y + t**3*target.y,
  });
  const steps = Math.max(40, Math.ceil((Math.hypot(a.x-source.x,a.y-source.y)+Math.hypot(b.x-a.x,b.y-a.y)+Math.hypot(target.x-b.x,target.y-b.y))/4));
  for (let i=1; i<steps; i++) {
    if (cards.some(card => inside(sample(i/steps), { x: card.x-6, y: card.y-6, width: card.width+12, height: card.height+12 }))) return null;
  }
  return { path: `M ${source.x},${source.y} C ${a.x},${a.y} ${b.x},${b.y} ${target.x},${target.y}`, label: sample(0.5) };
}
export function segmentHitsObstacle(a: Point, b: Point, r: FlowObstacle): boolean {
  if (a.y === b.y) return a.y > r.y && a.y < r.y + r.height && Math.max(a.x, b.x) > r.x && Math.min(a.x, b.x) < r.x + r.width;
  return a.x > r.x && a.x < r.x + r.width && Math.max(a.y, b.y) > r.y && Math.min(a.y, b.y) < r.y + r.height;
}

/** Orthogonal visibility grid: routes around every measured card, with a bend penalty. */
export function routeFlowLine(start: Point, end: Point, cards: FlowObstacle[]): Point[] | null {
  const obstacles = cards.map(r => ({ x: r.x - 12, y: r.y - 12, width: r.width + 24, height: r.height + 24 }));
  if (obstacles.some(r => inside(start, r) || inside(end, r))) return null;
  const xs = [...new Set([start.x, end.x, ...obstacles.flatMap(r => [r.x, r.x + r.width])])].sort((a,b) => a-b);
  const ys = [...new Set([start.y, end.y, ...obstacles.flatMap(r => [r.y, r.y + r.height])])].sort((a,b) => a-b);
  const sx = xs.indexOf(start.x), sy = ys.indexOf(start.y), ex = xs.indexOf(end.x), ey = ys.indexOf(end.y);
  type Step = { x: number; y: number; dir: number; cost: number; score: number; previous?: Step };
  const queue: Step[] = [{ x: sx, y: sy, dir: -1, cost: 0, score: 0 }];
  const best = new Map<string, number>();
  while (queue.length) {
    queue.sort((a,b) => b.score - a.score);
    const current = queue.pop();
    if (!current) break;
    const key = `${current.x}:${current.y}:${current.dir}`;
    if (current.cost > (best.get(key) ?? Infinity)) continue;
    if (current.x === ex && current.y === ey) {
      const points: Point[] = [];
      let step: Step | undefined = current;
      while (step) { points.unshift({ x: xs[step.x], y: ys[step.y] }); step = step.previous; }
      return points.filter((p, i) => i === 0 || i === points.length - 1 || !((points[i-1].x === p.x && p.x === points[i+1].x) || (points[i-1].y === p.y && p.y === points[i+1].y)));
    }
    for (const [dx,dy,dir] of [[1,0,0],[-1,0,0],[0,1,1],[0,-1,1]]) {
      const x = current.x + dx, y = current.y + dy;
      if (x < 0 || y < 0 || x >= xs.length || y >= ys.length) continue;
      const a = { x: xs[current.x], y: ys[current.y] }, b = { x: xs[x], y: ys[y] };
      if (obstacles.some(r => inside(b,r) || segmentHitsObstacle(a,b,r))) continue;
      const cost = current.cost + Math.abs(a.x-b.x) + Math.abs(a.y-b.y) + (current.dir >= 0 && current.dir !== dir ? 24 : 0);
      const nextKey = `${x}:${y}:${dir}`;
      if (cost >= (best.get(nextKey) ?? Infinity)) continue;
      best.set(nextKey, cost);
      queue.push({ x, y, dir, cost, score: cost + Math.abs(b.x-end.x) + Math.abs(b.y-end.y), previous: current });
    }
  }
  return null;
}

export function roundedFlowPath(points: Point[], cornerRadius = 8): { path: string; label: Point } {
  // Redundant collinear stubs otherwise produce tiny staircase bends near handles.
  points = points.filter((p,i) => i === 0 || p.x !== points[i-1].x || p.y !== points[i-1].y);
  points = points.filter((p,i) => i === 0 || i === points.length-1 || !(
    ((points[i-1].x === p.x && p.x === points[i+1].x) || (points[i-1].y === p.y && p.y === points[i+1].y)) &&
    (p.x-points[i-1].x)*(points[i+1].x-p.x) + (p.y-points[i-1].y)*(points[i+1].y-p.y) >= 0
  ));
  const first = points[0];
  if (!first) return { path: "", label: { x: 0, y: 0 } };
  let path = `M ${first.x},${first.y}`;
  let longest = 0, label = first;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i-1], p = points[i], next = points[i+1];
    const length = Math.hypot(p.x-prev.x, p.y-prev.y);
    if (length > longest) { longest = length; label = { x: (prev.x+p.x)/2, y: (prev.y+p.y)/2 }; }
    if (!next || length === 0) { path += ` L ${p.x},${p.y}`; continue; }
    const nextLength = Math.hypot(next.x-p.x, next.y-p.y);
    const radius = Math.min(cornerRadius, length/2, nextLength/2);
    const before = { x: p.x + (prev.x-p.x)*radius/length, y: p.y + (prev.y-p.y)*radius/length };
    const after = nextLength ? { x: p.x + (next.x-p.x)*radius/nextLength, y: p.y + (next.y-p.y)*radius/nextLength } : p;
    path += ` L ${before.x},${before.y} Q ${p.x},${p.y} ${after.x},${after.y}`;
  }
  return { path, label };
}