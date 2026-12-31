// A* path search using a great-circle heuristic. Equivalent to Dijkstra when
// heuristic=0; faster in practice when goal is well-localised (typical campus
// routes). Admissible heuristic = straight-line distance / max-walkable-speed.
//
// For large graphs (>= BIDIRECTIONAL_MIN_NODES) we run a bidirectional A*
// that searches from both endpoints simultaneously and meets in the middle,
// cutting the explored region roughly in half. The search is only used when
// the cost function is direction-independent (a pedestrian network with the
// same cost either way) — which is always true for the IITGN cost model.
// Below the threshold we keep the simple unidirectional search: on a ~100
// node campus graph the meet-in-the-middle bookkeeping costs more than it
// saves.

import type { Graph } from "./types";
import type { CostFn } from "./cost";
import type { WalkingMode } from "./types";
import { haversine } from "../geo/geo";
import { ROUTING_CONFIG } from "../config";

/** Graphs at or above this node count use bidirectional search. */
export const BIDIRECTIONAL_MIN_NODES = 400;

interface HeapItem {
  f: number;
  cost: number;
  node: string;
}

class MinHeap {
  private h: HeapItem[] = [];
  push(item: HeapItem) {
    this.h.push(item);
    this.bubbleUp(this.h.length - 1);
  }
  pop(): HeapItem | undefined {
    if (this.h.length === 0) return undefined;
    const top = this.h[0];
    const last = this.h.pop()!;
    if (this.h.length) {
      this.h[0] = last;
      this.sinkDown(0);
    }
    return top;
  }
  get size() {
    return this.h.length;
  }
  private bubbleUp(i: number) {
    const item = this.h[i];
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.h[parent].f <= item.f) break;
      this.h[i] = this.h[parent];
      i = parent;
    }
    this.h[i] = item;
  }
  private sinkDown(i: number) {
    const n = this.h.length;
    const item = this.h[i];
    while (true) {
      const l = 2 * i + 1;
      const r = 2 * i + 2;
      let smallest = i;
      if (l < n && this.h[l].f < this.h[smallest].f) smallest = l;
      if (r < n && this.h[r].f < this.h[smallest].f) smallest = r;
      if (smallest === i) break;
      this.h[i] = this.h[smallest];
      i = smallest;
    }
    this.h[i] = item;
  }
}

export interface AStarResult {
  cost: number;
  path: string[];
  edges: string[];
}

/** Unidirectional A* from `start` to `goal`. Returns null if no path. */
function astarUnidirectional(
  graph: Graph,
  start: string,
  goal: string,
  costFn: CostFn,
  mode: WalkingMode,
  speed: number,
): AStarResult | null {
  const goalNode = graph.nodes.get(goal)!;

  const gScore = new Map<string, number>();
  const prev = new Map<string, { node: string; edge: string }>();
  const visited = new Set<string>();
  const heap = new MinHeap();

  const heuristic = (slug: string) => {
    const n = graph.nodes.get(slug);
    if (!n) return 0;
    return haversine({ lat: n.lat, lng: n.lng }, { lat: goalNode.lat, lng: goalNode.lng }) / ROUTING_CONFIG.MAX_WALK_SPEED;
  };

  gScore.set(start, 0);
  heap.push({ f: heuristic(start), cost: 0, node: start });

  while (heap.size) {
    const cur = heap.pop()!;
    if (visited.has(cur.node)) continue;
    visited.add(cur.node);
    if (cur.node === goal) break;

    const neighbors = graph.adj.get(cur.node) ?? [];
    for (const { edge, to } of neighbors) {
      if (visited.has(to)) continue;
      const stepCost = costFn(edge, mode, speed);
      if (!isFinite(stepCost)) continue;
      const tentative = cur.cost + stepCost;
      if (tentative < (gScore.get(to) ?? Infinity)) {
        gScore.set(to, tentative);
        prev.set(to, { node: cur.node, edge: edge.slug });
        heap.push({ f: tentative + heuristic(to), cost: tentative, node: to });
      }
    }
  }

  const finalCost = gScore.get(goal);
  if (finalCost === undefined) return null;

  const path: string[] = [goal];
  const edges: string[] = [];
  let curNode = goal;
  while (curNode !== start) {
    const p = prev.get(curNode);
    if (!p) return null;
    path.unshift(p.node);
    edges.unshift(p.edge);
    curNode = p.node;
  }
  return { cost: finalCost, path, edges };
}

/**
 * Bidirectional A*. Explores simultaneously from start and goal; when the
 * frontier heaps overlap, a complete path is stitched from the meeting node.
 *
 * Requirements for correctness:
 *  - The edge cost must be direction-independent (cost(u,v) == cost(v,u)).
 *    True for every IITGN cost function (speed/slope/lighting are symmetric).
 *  - Heuristics must be consistent (haversine/max-speed is).
 *
 * Termination: we stop when minF_forward + minF_backward >= bestMeetingCost,
 * where f = g + h. At that point no unexplored path can beat the best
 * meeting path found so far, so the result is optimal.
 *
 * Exported for testing; `astar` picks between the two automatically.
 */
export function astarBidirectional(
  graph: Graph,
  start: string,
  goal: string,
  costFn: CostFn,
  mode: WalkingMode,
  speed: number,
): AStarResult | null {
  if (!graph.nodes.has(start) || !graph.nodes.has(goal)) return null;
  if (start === goal) return { cost: 0, path: [start], edges: [] };

  const startNode = graph.nodes.get(start)!;
  const goalNode = graph.nodes.get(goal)!;
  const hStart = (slug: string) => {
    const n = graph.nodes.get(slug);
    if (!n) return 0;
    return haversine({ lat: n.lat, lng: n.lng }, { lat: goalNode.lat, lng: goalNode.lng }) / ROUTING_CONFIG.MAX_WALK_SPEED;
  };
  const hGoal = (slug: string) => {
    const n = graph.nodes.get(slug);
    if (!n) return 0;
    return haversine({ lat: n.lat, lng: n.lng }, { lat: startNode.lat, lng: startNode.lng }) / ROUTING_CONFIG.MAX_WALK_SPEED;
  };

  // Forward search (start → out) and backward search (goal → out).
  const gF = new Map<string, number>();
  const prevF = new Map<string, { node: string; edge: string }>();
  const gB = new Map<string, number>();
  const prevB = new Map<string, { node: string; edge: string }>();
  const closedF = new Set<string>();
  const closedB = new Set<string>();
  const heapF = new MinHeap();
  const heapB = new MinHeap();

  gF.set(start, 0);
  gB.set(goal, 0);
  heapF.push({ f: hStart(start), cost: 0, node: start });
  heapB.push({ f: hGoal(goal), cost: 0, node: goal });

  let bestCost = Infinity;
  let meetNode: string | undefined;

  while (heapF.size && heapB.size) {
    const topF = heapF.h[0];
    const topB = heapB.h[0];
    // Optimality check: every unfinished path costs at least topF.f + topB.f.
    if (topF.f + topB.f >= bestCost) break;

    // Expand whichever side has the smaller frontier key (balanced meet).
    if (topF.f <= topB.f) {
      const cur = heapF.pop()!;
      if (closedF.has(cur.node)) continue;
      closedF.add(cur.node);
      if (closedB.has(cur.node)) {
        const total = cur.cost + (gB.get(cur.node) ?? Infinity);
        if (total < bestCost) {
          bestCost = total;
          meetNode = cur.node;
        }
        continue;
      }
      for (const { edge, to } of graph.adj.get(cur.node) ?? []) {
        if (closedF.has(to)) continue;
        const step = costFn(edge, mode, speed);
        if (!isFinite(step)) continue;
        const tentative = cur.cost + step;
        if (tentative < (gF.get(to) ?? Infinity)) {
          gF.set(to, tentative);
          prevF.set(to, { node: cur.node, edge: edge.slug });
          heapF.push({ f: tentative + hStart(to), cost: tentative, node: to });
          if (closedB.has(to)) {
            const total = tentative + (gB.get(to) ?? Infinity);
            if (total < bestCost) {
              bestCost = total;
              meetNode = to;
            }
          }
        }
      }
    } else {
      const cur = heapB.pop()!;
      if (closedB.has(cur.node)) continue;
      closedB.add(cur.node);
      if (closedF.has(cur.node)) {
        const total = cur.cost + (gF.get(cur.node) ?? Infinity);
        if (total < bestCost) {
          bestCost = total;
          meetNode = cur.node;
        }
        continue;
      }
      for (const { edge, to } of graph.adj.get(cur.node) ?? []) {
        if (closedB.has(to)) continue;
        const step = costFn(edge, mode, speed);
        if (!isFinite(step)) continue;
        const tentative = cur.cost + step;
        if (tentative < (gB.get(to) ?? Infinity)) {
          gB.set(to, tentative);
          prevB.set(to, { node: cur.node, edge: edge.slug });
          heapB.push({ f: tentative + hGoal(to), cost: tentative, node: to });
          if (closedF.has(to)) {
            const total = tentative + (gF.get(to) ?? Infinity);
            if (total < bestCost) {
              bestCost = total;
              meetNode = to;
            }
          }
        }
      }
    }
  }

  if (!meetNode || !isFinite(bestCost)) return null;

  // Stitch: forward path start→meet (prevF), backward path meet→goal
  // (prevB stores {node: predecessor-toward-goal, edge}).
  const path: string[] = [meetNode];
  const edges: string[] = [];
  let cur = meetNode;
  while (cur !== start) {
    const p = prevF.get(cur);
    if (!p) return null;
    path.unshift(p.node);
    edges.unshift(p.edge);
    cur = p.node;
  }
  cur = meetNode;
  while (cur !== goal) {
    const p = prevB.get(cur);
    if (!p) return null;
    edges.push(p.edge);
    path.push(p.node);
    cur = p.node;
  }
  return { cost: bestCost, path, edges };
}

/**
 * A* from `start` to `goal`. Returns null if no path.
 *
 * Automatically selects bidirectional search for large graphs (see
 * BIDIRECTIONAL_MIN_NODES); small campus graphs use the simpler
 * unidirectional search where bidirectional bookkeeping isn't worth it.
 */
export function astar(
  graph: Graph,
  start: string,
  goal: string,
  costFn: CostFn,
  mode: WalkingMode,
  speed: number,
): AStarResult | null {
  if (!graph.nodes.has(start) || !graph.nodes.has(goal)) return null;
  if (start === goal) return { cost: 0, path: [start], edges: [] };

  if (graph.nodes.size >= BIDIRECTIONAL_MIN_NODES) {
    return astarBidirectional(graph, start, goal, costFn, mode, speed);
  }
  return astarUnidirectional(graph, start, goal, costFn, mode, speed);
}
