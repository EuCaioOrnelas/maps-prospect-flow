import { useMemo } from "react";
import { BaseEdge, EdgeLabelRenderer, useNodes, Position, type EdgeProps } from "@xyflow/react";
import { routeFlowLine, roundedFlowPath } from "@/lib/flowCanvas";

const offset = (x: number, y: number, position: Position, distance: number) => ({
  x: x + (position === Position.Right ? distance : position === Position.Left ? -distance : 0),
  y: y + (position === Position.Bottom ? distance : position === Position.Top ? -distance : 0),
});

export function RoutedEdge(props: EdgeProps) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, label, markerEnd, style, selected } = props;
  // Reactive measurements include unrelated cards: moving any obstacle reroutes the connection.
  const nodes = useNodes();
  const route = useMemo(() => {
    const start = offset(sourceX, sourceY, sourcePosition, 28);
    const end = offset(targetX, targetY, targetPosition, 28);
    const cards = nodes.filter(n => !n.hidden).map(n => ({
      x: n.position.x, y: n.position.y,
      width: n.measured?.width ?? n.width ?? 280,
      height: n.measured?.height ?? n.height ?? 120,
    }));
    const middle = routeFlowLine(start, end, cards);
    // Overlapping cards can block an endpoint; retain a predictable orthogonal path.
    const fallback = [start, { x: start.x, y: Math.min(...cards.map(c => c.y), start.y, end.y) - 40 },
      { x: end.x, y: Math.min(...cards.map(c => c.y), start.y, end.y) - 40 }, end];
    return roundedFlowPath([{ x: sourceX, y: sourceY }, ...(middle ?? fallback), { x: targetX, y: targetY }], 24);
  }, [nodes, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition]);
  const edgePath = route.path, labelX = route.label.x, labelY = route.label.y;

  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} className="wa-flow-line" />
      <path d={edgePath} className="wa-flow-line-continuity" fill="none" aria-hidden="true" pointerEvents="none" />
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
