import { useId, useMemo } from "react";
import { BaseEdge, EdgeLabelRenderer, useNodes, Position, type EdgeProps } from "@xyflow/react";
import { routeFlowLine, roundedFlowPath, smoothFlowConnection } from "@/lib/flowCanvas";

const offset = (x: number, y: number, position: Position, distance: number) => ({
  x: x + (position === Position.Right ? distance : position === Position.Left ? -distance : 0),
  y: y + (position === Position.Bottom ? distance : position === Position.Top ? -distance : 0),
});

export function RoutedEdge(props: EdgeProps) {
  const { id, source, target, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, label, markerEnd, style, selected } = props;
  const arrowId = `flow-arrow-${useId().replace(/:/g, "")}`;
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
  if (!route) return null;
  const edgePath = route.path, labelX = route.label.x, labelY = route.label.y;

  return (
    <>
      <defs>
        <marker id={arrowId} viewBox="0 0 12 12" refX={20} refY={6} markerWidth={12} markerHeight={12} markerUnits="userSpaceOnUse" orient="auto" overflow="visible">
          <path d="M 2 2 L 10 6 L 2 10" className="wa-flow-line-arrow" />
        </marker>
      </defs>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd || `url(#${arrowId})`} style={style} className="wa-flow-line" />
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
