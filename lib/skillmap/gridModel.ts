import { NODE_DEFINITIONS, type NodeId } from "@/lib/skillmap/nodes";

export function skillMapNodeHref(id: NodeId, index?: number): string {
  return `/dashboard/skillmap/${id}${index !== undefined ? `?index=${Math.max(0, Math.floor(index))}` : ""}`;
}

export function radarVertices(scores: Record<NodeId, number | null>): Array<[number, number]> {
  const center = 50;
  const maximumRadius = 35;
  return NODE_DEFINITIONS.map((node, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / NODE_DEFINITIONS.length;
    const score = scores[node.id];
    const radius = score === null ? 5 : (Math.max(0, Math.min(100, score)) / 100) * maximumRadius;
    return [center + Math.cos(angle) * radius, center + Math.sin(angle) * radius];
  });
}
