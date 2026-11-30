import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { BaseEdge, EdgeLabelRenderer, useNodes, Position, type EdgeProps } from "@xyflow/react";
import { routeFlowLine, roundedFlowPath, smoothFlowConnection } from "@/lib/flowCanvas";

const offset = (x: number, y: number, position: Position, distance: number) => ({
  x: x + (position === Position.Right ? distance : position === Position.Left ? -distance : 0),
  y: y + (position === Position.Bottom ? distance : position === Position.Top ? -distance : 0),
});

export function RoutedEdge(props: EdgeProps) {
  const { id, source, target, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, label, markerEnd, style, selected } = props;
  const lineRef = useRef<SVGPathElement>(null);
  const [arrow, setArrow] = useState<{ x: number; y: number; angle: number } | null>(null);
  // Reactive measurements include unrelated cards: moving any obstacle reroutes the connection.
  const nodes = useNodes();
  const route = useMemo(() => {
    const start = offset(sourceX, sourceY, sourcePosition, 28);
    const end = offset(targetX, targetY, targetPosition, 28);
    // Unmeasured placeholder sizes can falsely engulf the next handle during startup.
    const measured = nodes.filter(n => !n.hidden && n.measured?.width && n.measured?.height);
    const cards = measured.map(n => ({
      x: n.position.x, y: n.position.y,
      width: n.measured?.width ?? 0,
      height: n.measured?.height ?? 0,
    }));
    const sourcePoint = { x: sourceX, y: sourceY }, targetPoint = { x: targetX, y: targetY };
    const direct = smoothFlowConnection(sourcePoint, targetPoint,
      offset(0, 0, sourcePosition, 1), offset(0, 0, targetPosition, 1),
      cards.filter((_card, i) => measured[i].id !== source && measured[i].id !== target));
    if (direct) return direct;
    const middle = routeFlowLine(start, end, cards);
    // If cards overlap, stay local rather than detouring above the entire graph.
    if (!middle) return smoothFlowConnection(sourcePoint, targetPoint,
      offset(0, 0, sourcePosition, 1), offset(0, 0, targetPosition, 1), []);
    return roundedFlowPath([sourcePoint, ...middle, targetPoint], 24);
  }, [nodes, source, target, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition]);
  const edgePath = route?.path ?? "";
  useLayoutEffect(() => {
    const line = lineRef.current;
    if (!line || !edgePath) { setArrow(null); return; }
    const length = line.getTotalLength();
    if (length < 28) { setArrow(null); return; }
    // Connected handles are 14px wide: meet their outer edge, not a floating gap.
    const endpoint = line.getPointAtLength(length);
    let low = Math.max(0, length - 28), high = length;
    for (let i = 0; i < 20; i++) {
      const middle = (low + high) / 2;
      const point = line.getPointAtLength(middle);
      if (Math.hypot(point.x-endpoint.x, point.y-endpoint.y) > 7) low = middle;
      else high = middle;
    }
    const distance = (low + high) / 2;
    const tip = line.getPointAtLength(distance);
    const before = line.getPointAtLength(distance - 2);
    const after = line.getPointAtLength(distance + 2);
    setArrow({ x: tip.x, y: tip.y, angle: Math.atan2(after.y-before.y, after.x-before.x)*180/Math.PI });
  }, [edgePath]);
  if (!route) return null;
  const labelX = route.label.x, labelY = route.label.y;

  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} className="wa-flow-line" />
      <path ref={lineRef} d={edgePath} className="wa-flow-line-continuity" fill="none" aria-hidden="true" pointerEvents="none" />
      {arrow && (
        <path d="M -9 -5 L 0 0 L -9 5" transform={`translate(${arrow.x} ${arrow.y}) rotate(${arrow.angle})`} className="wa-flow-line-arrow" aria-hidden="true" pointerEvents="none" />
      )}
      {label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: "all",
            }}
            className={`px-2.5 py-1 rounded-xs bg-card border text-[11px] font-medium text-foreground shadow-sm whitespace-nowrap ${
              selected ? "border-primary" : "border-border"
            }`}
          >
            {label as React.ReactNode}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
