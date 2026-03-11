"use client";

import { useEffect, useMemo, useRef, useCallback, useState } from "react";
import {
  ReactFlow,
  Background,
  type Node,
  type Edge,
  useNodesState,
  useEdgesState,
  type NodeProps,
  Handle,
  Position,
} from "@xyflow/react";
// NOTE: We do NOT import @xyflow/react/dist/style.css — it breaks dark theme.
import {
  forceSimulation,
  forceLink,
  forceManyBody,
  forceCenter,
  forceCollide,
  forceX,
  forceY,
  type SimulationNodeDatum,
  type SimulationLinkDatum,
} from "d3-force";

/* ── Types ─────────────────────────────── */

interface GraphNode {
  id: string;
  label: string;
  type: "primary" | "influence" | "shared_influence" | "descendant" | "scene";
  color: string;
  slot: number; // 0=A, 1=B, -1=shared
  metadata?: { scene?: string; era?: string; genres?: string[]; source?: string };
}

interface GraphEdge {
  source: string;
  target: string;
  type: "influenced_by" | "descendant_of" | "collaborated_with" | "same_scene" | "shared_dna";
  weight: number;
  label?: string;
}

interface SimNode extends GraphNode, SimulationNodeDatum {}
interface SimLink extends SimulationLinkDatum<SimNode> {
  weight: number;
  edgeType: string;
}

interface Props {
  artists: string[];
  apiData?: any;
}

const SLOT_COLORS = ["#8b5cf6", "#3b82f6", "#10b981", "#f59e0b"];
const SHARED_COLOR = "#22d3ee";

/* ── Parse graph data from API response ─────────── */

function extractGraphData(artists: string[], apiData: any): { nodes: GraphNode[]; edges: GraphEdge[] } {
  // Try structured graph data from backend
  const graph = apiData?.graph;
  if (graph?.nodes?.length && graph?.edges?.length) {
    return { nodes: graph.nodes, edges: graph.edges };
  }

  // Fallback: build from legacy data
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const nodeIds = new Set<string>();

  const addNode = (n: GraphNode) => { if (!nodeIds.has(n.id)) { nodeIds.add(n.id); nodes.push(n); } };

  artists.forEach((a, i) => {
    addNode({ id: `primary_${i === 0 ? "a" : "b"}`, label: a, type: "primary", color: SLOT_COLORS[i], slot: i, metadata: {} });
  });

  const data = apiData?.data || apiData;
  const lineageA = data?.lineage_a || data?.a?.lineage || data?.a?.influences || [];
  const lineageB = data?.lineage_b || data?.b?.lineage || data?.b?.influences || [];
  const shared = data?.shared_influences || data?.shared || data?.common_influences || [];

  if (Array.isArray(shared)) {
    shared.forEach((name: string, i: number) => {
      const id = `shared_${i}`;
      addNode({ id, label: name, type: "shared_influence", color: SHARED_COLOR, slot: -1, metadata: {} });
      edges.push({ source: id, target: "primary_a", type: "shared_dna", weight: 3 });
      edges.push({ source: id, target: "primary_b", type: "shared_dna", weight: 3 });
    });
  }

  [lineageA, lineageB].forEach((chain, slotIdx) => {
    if (!Array.isArray(chain)) return;
    const primaryId = slotIdx === 0 ? "primary_a" : "primary_b";
    chain.forEach((name: string, i: number) => {
      const id = `inf_${slotIdx}_${i}`;
      addNode({ id, label: name, type: "influence", color: SLOT_COLORS[slotIdx], slot: slotIdx, metadata: {} });
      edges.push({ source: id, target: primaryId, type: "influenced_by", weight: 3 });
    });
  });

  if (nodes.length <= 2) {
    addNode({ id: "bridge", label: "Shared Roots", type: "shared_influence", color: SHARED_COLOR, slot: -1, metadata: {} });
    edges.push({ source: "bridge", target: "primary_a", type: "shared_dna", weight: 2 });
    edges.push({ source: "bridge", target: "primary_b", type: "shared_dna", weight: 2 });
  }

  return { nodes, edges };
}

/* ── d3-force layout ─────────────────────────────── */

function computeLayout(rawNodes: GraphNode[], rawEdges: GraphEdge[], width: number, height: number) {
  const simNodes: SimNode[] = rawNodes.map(n => ({ ...n }));
  const simLinks: SimLink[] = rawEdges.map(e => ({
    source: e.source,
    target: e.target,
    weight: e.weight,
    edgeType: e.type,
  }));

  const linkDistances: Record<string, number> = {
    influenced_by: 150,
    shared_dna: 140,
    collaborated_with: 120,
    descendant_of: 140,
    same_scene: 100,
  };

  const simulation = forceSimulation(simNodes)
    .force("link", forceLink<SimNode, SimLink>(simLinks)
      .id((d: any) => d.id)
      .distance((l: any) => linkDistances[l.edgeType] || 130)
      .strength(0.5))
    .force("charge", forceManyBody().strength(-400))
    .force("center", forceCenter(width / 2, height / 2))
    .force("collide", forceCollide().radius(70))
    .force("x", forceX<SimNode>()
      .x((d: any) => d.slot === 0 ? width * 0.3 : d.slot === 1 ? width * 0.7 : width * 0.5)
      .strength((d: any) => d.type === "primary" ? 0.15 : 0.05))
    .force("y", forceY<SimNode>()
      .y((d: any) => d.type === "descendant" ? height * 0.8 : d.type === "scene" ? height * 0.85 : height * 0.4)
      .strength((d: any) => d.type === "descendant" || d.type === "scene" ? 0.08 : 0.02))
    .stop();

  for (let i = 0; i < 300; i++) simulation.tick();

  const nodeTypeMap: Record<string, string> = {
    primary: "lineage_primary",
    influence: "lineage_influence",
    shared_influence: "lineage_shared",
    descendant: "lineage_descendant",
    scene: "lineage_scene",
  };

  const rfNodes: Node[] = simNodes.map(n => ({
    id: n.id,
    type: nodeTypeMap[n.type] || "lineage_influence",
    position: { x: n.x ?? 0, y: n.y ?? 0 },
    data: { label: n.label, color: n.color, nodeType: n.type, slot: n.slot, metadata: n.metadata },
    draggable: true,
  }));

  const edgeStyleMap: Record<string, Partial<Edge>> = {
    influenced_by: { animated: true, className: "lineage-edge-influence" },
    shared_dna: { animated: true, className: "lineage-edge-shared" },
    collaborated_with: { animated: false, className: "lineage-edge-collab" },
    descendant_of: { animated: true, className: "lineage-edge-descendant" },
    same_scene: { animated: false, className: "lineage-edge-scene" },
  };

  const rfEdges: Edge[] = simLinks.map((l, i) => {
    const src = typeof l.source === "string" ? l.source : (l.source as any).id;
    const tgt = typeof l.target === "string" ? l.target : (l.target as any).id;
    const styles = edgeStyleMap[l.edgeType] || {};
    return {
      id: `e_${i}`,
      source: src,
      target: tgt,
      style: { strokeWidth: l.weight * 1.5 },
      ...styles,
    };
  });

  return { rfNodes, rfEdges };
}

/* ── Custom Node Components ─────────────────────────── */

function PrimaryNode({ data }: NodeProps) {
  return (
    <div className="lineage-node lineage-node-primary" style={{ "--node-color": data.color as string } as React.CSSProperties}>
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />
      <div className="primary-circle">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
        </svg>
      </div>
      <span className="primary-label">{data.label as string}</span>
    </div>
  );
}

function InfluenceNode({ data }: NodeProps) {
  return (
    <div className="lineage-node lineage-node-inf" style={{ "--node-color": data.color as string } as React.CSSProperties}>
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />
      <div className="inf-circle">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 7.2H22l-6 4.8 2.4 7.2L12 16l-6.4 5.2 2.4-7.2-6-4.8h7.6z"/></svg>
      </div>
      <span className="inf-label">{data.label as string}</span>
    </div>
  );
}

function SharedInfluenceNode({ data }: NodeProps) {
  return (
    <div className="lineage-node lineage-node-shared" style={{ "--node-color": "#22d3ee" } as React.CSSProperties}>
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />
      <div className="shared-circle">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M8 12h8M12 8v8" />
        </svg>
      </div>
      <span className="shared-label">{data.label as string}</span>
    </div>
  );
}

function DescendantNode({ data }: NodeProps) {
  return (
    <div className="lineage-node lineage-node-desc" style={{ "--node-color": data.color as string } as React.CSSProperties}>
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />
      <div className="desc-circle">
        <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><path d="M12 16l-6-6h12z"/></svg>
      </div>
      <span className="desc-label">{data.label as string}</span>
    </div>
  );
}

function SceneNode({ data }: NodeProps) {
  return (
    <div className="lineage-node lineage-node-scene">
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />
      <div className="scene-pill">{data.label as string}</div>
    </div>
  );
}

const nodeTypes = {
  lineage_primary: PrimaryNode,
  lineage_influence: InfluenceNode,
  lineage_shared: SharedInfluenceNode,
  lineage_descendant: DescendantNode,
  lineage_scene: SceneNode,
};

/* ── Tooltip ─────────────────────────── */

function NodeTooltip({ node, onClose }: { node: Node | null; onClose: () => void }) {
  if (!node) return null;
  const d = node.data as any;
  const meta = d.metadata || {};
  return (
    <div className="lineage-tooltip" onClick={onClose}>
      <p className="tooltip-title">{d.label}</p>
      <p className="tooltip-type">{String(d.nodeType).replace("_", " ")}</p>
      {meta.scene && <p className="tooltip-detail">Scene: {meta.scene}</p>}
      {meta.era && <p className="tooltip-detail">Era: {meta.era}</p>}
      {meta.genres?.length > 0 && <p className="tooltip-detail">Genres: {meta.genres.join(", ")}</p>}
    </div>
  );
}

/* ── Legend ─────────────────────────── */

function Legend({ artistA, artistB }: { artistA: string; artistB: string }) {
  const items = [
    { color: SLOT_COLORS[0], label: artistA || "Artist A", shape: "circle-lg" },
    { color: SLOT_COLORS[1], label: artistB || "Artist B", shape: "circle-lg" },
    { color: SHARED_COLOR, label: "Shared DNA", shape: "circle-ring" },
    { color: "#94a3b8", label: "Scene", shape: "pill" },
  ];
  return (
    <div className="lineage-legend">
      {items.map((it, i) => (
        <div key={i} className="legend-item">
          {it.shape === "pill" ? (
            <span className="legend-pill" style={{ background: `${it.color}30`, border: `1px solid ${it.color}50` }} />
          ) : (
            <span className="legend-dot" style={{
              background: it.shape === "circle-ring" ? "transparent" : it.color,
              border: it.shape === "circle-ring" ? `2px solid ${it.color}` : "none",
              boxShadow: `0 0 6px ${it.color}60`,
            }} />
          )}
          <span className="legend-text sound-lineage-legend">{it.label}</span>
        </div>
      ))}
    </div>
  );
}

/* ── Main Component ─────────────────────────── */

export default function SoundLineageGraph({ artists, apiData }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 700, height: 450 });
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(entries => {
      const { width } = entries[0].contentRect;
      setDimensions({ width, height: Math.max(400, Math.min(550, width * 0.6)) });
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const { rfNodes, rfEdges, connectedMap } = useMemo(() => {
    const { nodes: rawNodes, edges: rawEdges } = extractGraphData(artists, apiData);
    const layout = computeLayout(rawNodes, rawEdges, dimensions.width, dimensions.height);

    // Build connectivity map for hover highlighting
    const cMap: Record<string, Set<string>> = {};
    layout.rfEdges.forEach(e => {
      if (!cMap[e.source]) cMap[e.source] = new Set();
      if (!cMap[e.target]) cMap[e.target] = new Set();
      cMap[e.source].add(e.target);
      cMap[e.target].add(e.source);
    });
    return { ...layout, connectedMap: cMap };
  }, [artists, apiData, dimensions.width, dimensions.height]);

  // Apply hover dimming
  const displayNodes = useMemo(() => {
    if (!hoveredNode) return rfNodes;
    const connected = connectedMap[hoveredNode] || new Set();
    return rfNodes.map(n => ({
      ...n,
      style: {
        ...n.style,
        opacity: n.id === hoveredNode || connected.has(n.id) ? 1 : 0.2,
        transition: "opacity 0.2s ease",
      },
    }));
  }, [rfNodes, hoveredNode, connectedMap]);

  const displayEdges = useMemo(() => {
    if (!hoveredNode) return rfEdges;
    const connected = connectedMap[hoveredNode] || new Set();
    return rfEdges.map(e => ({
      ...e,
      style: {
        ...e.style,
        opacity: (e.source === hoveredNode || e.target === hoveredNode) ? 1 : 0.15,
        transition: "opacity 0.2s ease",
      },
    }));
  }, [rfEdges, hoveredNode, connectedMap]);

  const [nodes, setNodes, onNodesChange] = useNodesState(displayNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(displayEdges);

  useEffect(() => { setNodes(displayNodes); setEdges(displayEdges); }, [displayNodes, displayEdges, setNodes, setEdges]);

  const onNodeMouseEnter = useCallback((_: any, node: Node) => setHoveredNode(node.id), []);
  const onNodeMouseLeave = useCallback(() => setHoveredNode(null), []);
  const onNodeClick = useCallback((_: any, node: Node) => setSelectedNode(prev => prev?.id === node.id ? null : node), []);

  return (
    <div ref={containerRef} className="lineage-container sound-lineage-container" style={{ width: "100%", height: dimensions.height, position: "relative" }}>
      <style>{LINEAGE_STYLES}</style>
      <svg style={{ position: "absolute", width: 0, height: 0 }}>
        <defs>
          <filter id="glow-primary">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <filter id="glow-shared">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <linearGradient id="shared-dna-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.6" />
            <stop offset="50%" stopColor="#22d3ee" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.6" />
          </linearGradient>
        </defs>
      </svg>

      {/* Floating particles background */}
      <div className="lineage-particles" aria-hidden="true">
        {Array.from({ length: 12 }).map((_, i) => (
          <span key={i} className="particle" style={{
            left: `${8 + (i * 7.5) % 90}%`,
            top: `${10 + (i * 13) % 80}%`,
            animationDelay: `${i * 0.8}s`,
            animationDuration: `${6 + (i % 4) * 2}s`,
          }} />
        ))}
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        onNodeMouseEnter={onNodeMouseEnter}
        onNodeMouseLeave={onNodeMouseLeave}
        onNodeClick={onNodeClick}
        fitView
        fitViewOptions={{ padding: 0.25 }}
        minZoom={0.3}
        maxZoom={1.8}
        proOptions={{ hideAttribution: true }}
        style={{ background: "transparent" }}
      >
        <Background color="rgba(148,163,184,0.04)" gap={24} />
      </ReactFlow>

      <NodeTooltip node={selectedNode} onClose={() => setSelectedNode(null)} />
      <Legend artistA={artists[0] || ""} artistB={artists[1] || ""} />
    </div>
  );
}

/* ── Scoped Styles ────────────────────────────────── */

const LINEAGE_STYLES = `
/* React Flow base (scoped, no global import) */
.react-flow { width: 100%; height: 100%; position: relative; overflow: hidden; }
.react-flow__renderer { z-index: 4; }
.react-flow__zoompane { width: 100%; height: 100%; }
.react-flow__pane { cursor: grab; }
.react-flow__pane.dragging { cursor: grabbing; }
.react-flow__viewport { transform-origin: 0 0; pointer-events: none; }
.react-flow__node { position: absolute; pointer-events: all; }
.react-flow__edge { pointer-events: visibleStroke; }
.react-flow__edge path { fill: none; }
.react-flow__edges { position: absolute; top: 0; left: 0; pointer-events: none; z-index: 2; }
.react-flow__background { position: absolute; top: 0; left: 0; width: 100%; height: 100%; z-index: 1; }
.react-flow__container { position: absolute; width: 100%; height: 100%; top: 0; left: 0; }
.react-flow__attribution { display: none !important; }

/* Container */
.lineage-container { border-radius: 12px; overflow: hidden; }

/* ── Particles ── */
.lineage-particles {
  position: absolute; inset: 0; z-index: 0; pointer-events: none; overflow: hidden;
}
.particle {
  position: absolute; width: 3px; height: 3px; border-radius: 50%;
  background: rgba(148,163,184,0.15);
  animation: particle-float linear infinite;
}
@keyframes particle-float {
  0%, 100% { transform: translateY(0) scale(1); opacity: 0; }
  10% { opacity: 1; }
  50% { transform: translateY(-30px) scale(1.5); opacity: 0.6; }
  90% { opacity: 0; }
}

/* ── Nodes (shared) ── */
.lineage-node {
  display: flex; flex-direction: column; align-items: center; gap: 5px;
  cursor: grab; user-select: none; transition: opacity 0.2s ease;
}

/* ── Primary Node ── */
.primary-circle {
  width: 56px; height: 56px; border-radius: 50%;
  background: var(--node-color);
  display: flex; align-items: center; justify-content: center;
  color: #fff;
  box-shadow: 0 0 24px color-mix(in srgb, var(--node-color) 55%, transparent),
              0 0 48px color-mix(in srgb, var(--node-color) 28%, transparent);
  filter: url(#glow-primary);
  transition: transform 0.2s, box-shadow 0.2s;
}
.lineage-node-primary:hover .primary-circle {
  transform: scale(1.12);
  box-shadow: 0 0 32px color-mix(in srgb, var(--node-color) 70%, transparent),
              0 0 64px color-mix(in srgb, var(--node-color) 40%, transparent);
}
.primary-label {
  font-size: 11px; font-weight: 700; color: var(--text-primary, #fff);
  text-align: center; max-width: 100px; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis;
  text-shadow: 0 1px 4px rgba(0,0,0,0.5);
}

/* ── Influence Node ── */
.inf-circle {
  width: 36px; height: 36px; border-radius: 50%;
  background: color-mix(in srgb, var(--node-color) 80%, #000);
  display: flex; align-items: center; justify-content: center;
  color: rgba(255,255,255,0.8);
  box-shadow: 0 0 14px color-mix(in srgb, var(--node-color) 40%, transparent);
  transition: transform 0.2s, box-shadow 0.2s;
}
.lineage-node-inf:hover .inf-circle {
  transform: scale(1.15);
  box-shadow: 0 0 20px color-mix(in srgb, var(--node-color) 60%, transparent);
}
.inf-label {
  font-size: 10px; font-weight: 600; color: var(--text-secondary, #94a3b8);
  text-align: center; max-width: 85px; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis;
}
.lineage-node-inf:hover .inf-label { color: var(--text-primary, #fff); }

/* ── Shared Influence Node ── */
.shared-circle {
  width: 40px; height: 40px; border-radius: 50%;
  background: rgba(34,211,238,0.15);
  border: 2px solid #22d3ee;
  display: flex; align-items: center; justify-content: center;
  color: #22d3ee;
  box-shadow: 0 0 16px rgba(34,211,238,0.35), inset 0 0 8px rgba(34,211,238,0.1);
  filter: url(#glow-shared);
  transition: transform 0.2s, box-shadow 0.2s;
}
.lineage-node-shared:hover .shared-circle {
  transform: scale(1.18);
  box-shadow: 0 0 24px rgba(34,211,238,0.55), inset 0 0 12px rgba(34,211,238,0.2);
}
.shared-label {
  font-size: 10px; font-weight: 700; color: #22d3ee;
  text-align: center; max-width: 90px; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis;
}

/* ── Descendant Node ── */
.desc-circle {
  width: 30px; height: 30px; border-radius: 50%;
  background: color-mix(in srgb, var(--node-color) 50%, #000);
  display: flex; align-items: center; justify-content: center;
  color: rgba(255,255,255,0.6);
  box-shadow: 0 0 10px color-mix(in srgb, var(--node-color) 25%, transparent);
  transition: transform 0.2s;
}
.lineage-node-desc:hover .desc-circle {
  transform: scale(1.15);
}
.desc-label {
  font-size: 9px; font-weight: 600; color: var(--text-dim, #64748b);
  text-align: center; max-width: 80px; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis;
}
.lineage-node-desc:hover .desc-label { color: var(--text-secondary, #94a3b8); }

/* ── Scene Node ── */
.scene-pill {
  padding: 4px 12px; border-radius: 20px;
  background: rgba(148,163,184,0.08);
  border: 1px solid rgba(148,163,184,0.2);
  font-size: 9px; font-weight: 600; letter-spacing: 0.5px;
  color: var(--text-dim, #64748b);
  text-transform: uppercase;
  transition: background 0.2s;
}
.lineage-node-scene:hover .scene-pill {
  background: rgba(148,163,184,0.15);
  color: var(--text-secondary, #94a3b8);
}

/* ── Edge styles ── */
.react-flow__edge.lineage-edge-influence path {
  stroke: rgba(148,163,184,0.4);
  stroke-dasharray: 6 3;
  animation: lineage-flow 1.5s linear infinite;
}
.react-flow__edge.lineage-edge-shared path {
  stroke: rgba(34,211,238,0.5);
  stroke-dasharray: 8 4;
  animation: lineage-flow-shared 2s linear infinite;
}
.react-flow__edge.lineage-edge-collab path {
  stroke: rgba(255,255,255,0.2);
  stroke-dasharray: 4 6;
}
.react-flow__edge.lineage-edge-descendant path {
  stroke: rgba(148,163,184,0.3);
  stroke-dasharray: 5 3;
  animation: lineage-flow 2s linear infinite;
}
.react-flow__edge.lineage-edge-scene path {
  stroke: rgba(148,163,184,0.15);
  stroke-dasharray: 2 4;
}
.react-flow__edge.animated path {
  animation: lineage-flow 1.5s linear infinite;
}

@keyframes lineage-flow {
  to { stroke-dashoffset: -18; }
}
@keyframes lineage-flow-shared {
  to { stroke-dashoffset: -24; }
}

/* ── Tooltip ── */
.lineage-tooltip {
  position: absolute; top: 12px; right: 12px; z-index: 20;
  background: rgba(15,23,42,0.92); backdrop-filter: blur(12px);
  border: 1px solid rgba(148,163,184,0.15);
  border-radius: 10px; padding: 10px 14px;
  max-width: 200px; cursor: pointer;
}
.tooltip-title { font-size: 12px; font-weight: 700; color: #fff; margin: 0 0 2px; }
.tooltip-type { font-size: 10px; color: #22d3ee; text-transform: capitalize; margin: 0 0 6px; }
.tooltip-detail { font-size: 10px; color: #94a3b8; margin: 2px 0 0; }

/* ── Legend ── */
.lineage-legend {
  position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%);
  display: flex; gap: 14px; z-index: 10;
  background: rgba(15,23,42,0.75); backdrop-filter: blur(8px);
  border: 1px solid rgba(148,163,184,0.1);
  border-radius: 20px; padding: 5px 16px;
}
.legend-item { display: flex; align-items: center; gap: 5px; }
.legend-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.legend-pill { width: 18px; height: 10px; border-radius: 5px; flex-shrink: 0; }
.legend-text { font-size: 9px; font-weight: 600; color: var(--text-dim, #64748b); white-space: nowrap; }

/* ── Mobile tweaks ── */
@media (max-width: 640px) {
  .primary-circle { width: 44px; height: 44px; }
  .inf-circle { width: 28px; height: 28px; }
  .shared-circle { width: 32px; height: 32px; }
  .desc-circle { width: 24px; height: 24px; }
  .lineage-legend { gap: 8px; padding: 4px 10px; }
  .legend-text { font-size: 8px; }
}
`;
