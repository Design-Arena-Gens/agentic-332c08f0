"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import type {
  PointerEvent as ReactPointerEvent,
  WheelEvent as ReactWheelEvent,
} from "react";
import type { AVLNode } from "@/lib/avl";
import { ZOOM_LIMITS } from "@/lib/avl";

interface TreeCanvasProps {
  root: AVLNode | null;
  scale: number;
  offset: { x: number; y: number };
  onChangeScale: (scale: number) => void;
  onChangeOffset: (offset: { x: number; y: number }) => void;
  highlightedKeys: Set<number>;
}

interface PositionedNode {
  key: number;
  x: number;
  y: number;
  depth: number;
  parentKey: number | null;
}

const H_SPACING = 120;
const V_SPACING = 110;
const NODE_RADIUS = 26;

const computeLayout = (root: AVLNode | null) => {
  if (!root) return { nodes: [] as PositionedNode[], width: 600, height: 300 };

  const positions = new Map<
    AVLNode,
    { index: number; depth: number; parent: AVLNode | null }
  >();
  let index = 0;
  const dfs = (node: AVLNode | null, depth: number, parent: AVLNode | null) => {
    if (!node) return;
    dfs(node.left, depth + 1, node);
    positions.set(node, { index, depth, parent });
    index += 1;
    dfs(node.right, depth + 1, node);
  };
  dfs(root, 0, null);

  const nodes: PositionedNode[] = [];
  let maxDepth = 0;
  positions.forEach((value, node) => {
    const x = value.index * H_SPACING + H_SPACING / 2;
    const y = value.depth * V_SPACING;
    maxDepth = Math.max(maxDepth, value.depth);
    nodes.push({
      key: node.key,
      x,
      y,
      depth: value.depth,
      parentKey: value.parent ? value.parent.key : null,
    });
  });

  const width = Math.max(600, (positions.size + 1) * H_SPACING);
  const height = Math.max(320, (maxDepth + 2) * V_SPACING);

  return { nodes, width, height };
};

export default function TreeCanvas({
  root,
  scale,
  offset,
  onChangeScale,
  onChangeOffset,
  highlightedKeys,
}: TreeCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const offsetOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const { nodes, width, height } = useMemo(
    () => computeLayout(root),
    [root],
  );

  const nodeMap = useMemo(() => {
    const map = new Map<number, PositionedNode>();
    nodes.forEach((node) => map.set(node.key, node));
    return map;
  }, [nodes]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    setIsDragging(true);
    dragOrigin.current = { x: event.clientX, y: event.clientY };
    offsetOrigin.current = { ...offset };
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const deltaX = event.clientX - dragOrigin.current.x;
    const deltaY = event.clientY - dragOrigin.current.y;
    onChangeOffset({
      x: offsetOrigin.current.x + deltaX,
      y: offsetOrigin.current.y + deltaY,
    });
  };

  const endDrag = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      setIsDragging(false);
      const target = event.target as HTMLElement;
      if (target.hasPointerCapture(event.pointerId)) {
        target.releasePointerCapture(event.pointerId);
      }
    },
    [],
  );

  const clampScale = (value: number) =>
    Math.min(ZOOM_LIMITS.max, Math.max(ZOOM_LIMITS.min, value));

  const zoomAt = useCallback(
    (nextScale: number, point: { x: number; y: number }) => {
      if (!containerRef.current) {
        onChangeScale(nextScale);
        return;
      }
      const rect = containerRef.current.getBoundingClientRect();
      const localX = point.x - rect.left - offset.x;
      const localY = point.y - rect.top - offset.y;
      const scaleRatio = nextScale / scale;

      const newOffset = {
        x: offset.x - (localX * scaleRatio - localX),
        y: offset.y - (localY * scaleRatio - localY),
      };

      onChangeScale(nextScale);
      onChangeOffset(newOffset);
    },
    [offset, onChangeOffset, onChangeScale, scale],
  );

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    const direction = event.deltaY > 0 ? 0.9 : 1.1;
    const tentativeScale = clampScale(scale * direction);
    zoomAt(tentativeScale, { x: event.clientX, y: event.clientY });
  };

  return (
    <div
      ref={containerRef}
      className="relative h-[520px] w-full overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-slate-900 via-slate-950 to-black shadow-2xl"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
      onWheel={handleWheel}
      role="presentation"
      style={{
        touchAction: "none",
        cursor: isDragging ? "grabbing" : "grab",
      }}
    >
      <div
        className="absolute inset-0"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      >
        <div
          style={{
            transform: `scale(${scale})`,
            transformOrigin: "0 0",
            width,
            height,
          }}
        >
          <svg width={width} height={height} className="text-slate-100">
            <defs>
              <radialGradient id="nodeGlow" cx="50%" cy="50%" r="75%">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.1" />
              </radialGradient>
              <filter id="shadow">
                <feDropShadow
                  dx="0"
                  dy="4"
                  stdDeviation="6"
                  floodColor="#0ea5e9"
                  floodOpacity="0.35"
                />
              </filter>
            </defs>
            {nodes.map((node) => {
              if (node.parentKey === null) return null;
              const parent = nodeMap.get(node.parentKey);
              if (!parent) return null;
              return (
                <line
                  key={`edge-${parent.key}-${node.key}`}
                  x1={parent.x}
                  y1={parent.y}
                  x2={node.x}
                  y2={node.y}
                  stroke="url(#nodeGlow)"
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              );
            })}
            {nodes.map((node) => {
              const isActive = highlightedKeys.has(node.key);
              return (
                <g key={node.key} transform={`translate(${node.x},${node.y})`}>
                  <circle
                    r={NODE_RADIUS}
                    fill={isActive ? "url(#nodeGlow)" : "#1e293b"}
                    stroke={isActive ? "#38bdf8" : "#64748b"}
                    strokeWidth={isActive ? 3 : 2}
                    filter={isActive ? "url(#shadow)" : undefined}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontWeight={600}
                    fontSize={16}
                    fill="#e2e8f0"
                  >
                    {node.key}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
