// Unit tests for the pure routing engine (graph, Dijkstra, A*, cost).
// Run with: bun test src/lib/routing/
//
// These exercise the algorithms on small synthetic networks — no DB, no
// framework, no network. They guard the invariants that matter for a
// pedestrian router: optimality, heuristic admissibility, bidirectionality,
// and the cost model's behaviour under customisation.

import { describe, test, expect } from "bun:test";
import { buildGraph, nearestNode, type RawNode, type RawEdge } from "./graph";
import { dijkstra } from "./dijkstra";
import { astar, astarBidirectional } from "./astar";
import {
  effectiveSpeed,
  makeCostFn,
  edgeDifficulty,
  predictedEdgeTime,
  customizationMultiplier,
} from "./cost";
import { DEFAULT_SPEED_MPS, type Graph, type GraphEdge } from "./types";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function node(slug: string, lat: number, lng: number): RawNode {
  return { slug, lat, lng, kind: "INTERSECTION" };
}

function edge(
  slug: string,
  from: string,
  to: string,
  distanceM: number,
  opts: Partial<RawEdge> = {},
): RawEdge {
  return {
    slug,
    from,
    to,
    distanceM,
    estTimeSec: distanceM / DEFAULT_SPEED_MPS.NORMAL,
    roadType: "PATH",
    walkable: true,
    ...opts,
  };
}

/** Narrow a fixture RawEdge to the coerced GraphEdge shape for direct cost-fn use. */
function asEdge(raw: RawEdge): GraphEdge {
  return {
    slug: raw.slug,
    from: raw.from,
    to: raw.to,
    distanceM: raw.distanceM,
    estTimeSec: raw.estTimeSec,
    roadType: raw.roadType,
    walkable: raw.walkable,
    lighting: (raw.lighting ?? undefined) as GraphEdge["lighting"],
    surfaceType: (raw.surfaceType ?? undefined) as GraphEdge["surfaceType"],
    slope: raw.slope ?? undefined,
    trafficLevel: (raw.trafficLevel ?? undefined) as GraphEdge["trafficLevel"],
    notes: raw.notes ?? undefined,
  };
}

/**
 * A line graph A --100m-- B --100m-- C, plus a bypass A --500m-- C.
 * Shortest path A→C should be A-B-C (200m), not the bypass.
 */
function lineGraph(): Graph {
  return buildGraph(
    [node("A", 23.21, 72.6), node("B", 23.211, 72.601), node("C", 23.212, 72.602)],
    [
      edge("eAB", "A", "B", 100),
      edge("eBC", "B", "C", 100),
      edge("eAC", "A", "C", 500),
    ],
  );
}

const distCost = (e: GraphEdge) => e.distanceM;

// ---------------------------------------------------------------------------
// buildGraph
// ---------------------------------------------------------------------------

describe("buildGraph", () => {
  test("creates bidirectional adjacency for walkable edges", () => {
    const g = lineGraph();
    expect(g.adj.get("A")!.map((x) => x.to)).toContain("B");
    expect(g.adj.get("B")!.map((x) => x.to)).toContain("A");
    expect(g.adj.get("C")!.map((x) => x.to)).toContain("B");
  });

  test("skips non-walkable edges", () => {
    const g = buildGraph(
      [node("A", 23.21, 72.6), node("B", 23.211, 72.601)],
      [edge("eAB", "A", "B", 100, { walkable: false })],
    );
    expect(g.adj.get("A")!.length).toBe(0);
    expect(g.adj.get("B")!.length).toBe(0);
  });

  test("skips edges referencing unknown nodes", () => {
    const g = buildGraph([node("A", 23.21, 72.6)], [edge("eAX", "A", "X", 100)]);
    expect(g.adj.get("A")!.length).toBe(0);
  });

  test("nearestNode finds the closest vertex", () => {
    const g = lineGraph();
    // B is at 23.211,72.601 — query slightly south-west of B (not the A/B midpoint)
    expect(nearestNode(g, 23.2109, 72.6009)).toBe("B");
    expect(nearestNode(g, 23.2125, 72.6025)).toBe("C");
    expect(nearestNode(g, 23.2095, 72.5995)).toBe("A");
  });
});

// ---------------------------------------------------------------------------
// Dijkstra
// ---------------------------------------------------------------------------

describe("dijkstra", () => {
  test("finds the shortest path on a line graph", () => {
    const g = lineGraph();
    const res = dijkstra(g, "A", "C", distCost, "NORMAL", DEFAULT_SPEED_MPS.NORMAL);
    expect(res).not.toBeNull();
    expect(res!.path).toEqual(["A", "B", "C"]);
    expect(res!.cost).toBe(200);
  });

  test("start === goal returns zero-cost singleton path", () => {
    const g = lineGraph();
    const res = dijkstra(g, "A", "A", distCost, "NORMAL", 1);
    expect(res).toEqual({ cost: 0, path: ["A"], edges: [] });
  });

  test("returns null for unknown nodes", () => {
    const g = lineGraph();
    expect(dijkstra(g, "A", "ZZZ", distCost, "NORMAL", 1)).toBeNull();
    expect(dijkstra(g, "ZZZ", "A", distCost, "NORMAL", 1)).toBeNull();
  });

  test("returns null when the goal is unreachable", () => {
    const g = buildGraph(
      [node("A", 23.21, 72.6), node("B", 23.211, 72.601), node("C", 23.212, 72.602)],
      [edge("eAB", "A", "B", 100), edge("eCD", "C", "B", 100, { walkable: false })],
    );
    // C only connects via a non-walkable edge
    expect(dijkstra(g, "A", "C", distCost, "NORMAL", 1)).toBeNull();
  });

  test("path reconstruction lists edges in traversal order", () => {
    const g = lineGraph();
    const res = dijkstra(g, "C", "A", distCost, "NORMAL", 1);
    expect(res!.path).toEqual(["C", "B", "A"]);
    expect(res!.edges).toEqual(["eBC", "eAB"]);
  });
});

// ---------------------------------------------------------------------------
// A* — must agree with Dijkstra (admissible heuristic => same optimum)
// ---------------------------------------------------------------------------

describe("astar", () => {
  test("matches Dijkstra's optimal cost on a line graph", () => {
    const g = lineGraph();
    const d = dijkstra(g, "A", "C", distCost, "NORMAL", DEFAULT_SPEED_MPS.NORMAL);
    const a = astar(g, "A", "C", distCost, "NORMAL", DEFAULT_SPEED_MPS.NORMAL);
    expect(a).not.toBeNull();
    expect(a!.cost).toBe(d!.cost);
    expect(a!.path).toEqual(d!.path);
  });

  test("start === goal returns zero-cost singleton path", () => {
    const g = lineGraph();
    expect(astar(g, "B", "B", distCost, "NORMAL", 1)).toEqual({
      cost: 0,
      path: ["B"],
      edges: [],
    });
  });

  test("returns null for unknown or unreachable targets", () => {
    const g = lineGraph();
    expect(astar(g, "A", "NOPE", distCost, "NORMAL", 1)).toBeNull();
  });

  test("agrees with Dijkstra on a randomised grid", () => {
    // 5x5 grid, 100m spacing, all walkable. Compare costs on many pairs.
    const nodes: RawNode[] = [];
    const edges: RawEdge[] = [];
    const size = 5;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        nodes.push(node(`n${r}${c}`, 23.21 + r * 0.0009, 72.6 + c * 0.0009));
        if (c + 1 < size) edges.push(edge(`h${r}${c}`, `n${r}${c}`, `n${r}${c + 1}`, 100));
        if (r + 1 < size) edges.push(edge(`v${r}${c}`, `n${r}${c}`, `n${r + 1}${c}`, 100));
      }
    }
    const g = buildGraph(nodes, edges);
    // deterministic pseudo-random pairs
    let seed = 42;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let i = 0; i < 30; i++) {
      const s = `n${Math.floor(rand() * size)}${Math.floor(rand() * size)}`;
      const t = `n${Math.floor(rand() * size)}${Math.floor(rand() * size)}`;
      const d = dijkstra(g, s, t, distCost, "NORMAL", 1);
      const a = astar(g, s, t, distCost, "NORMAL", 1);
      if (d === null) {
        expect(a).toBeNull();
      } else {
        expect(a).not.toBeNull();
        expect(a!.cost).toBe(d!.cost);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Cost model
// ---------------------------------------------------------------------------

describe("effectiveSpeed", () => {
  test("uses default speeds per mode when nothing is learned", () => {
    expect(effectiveSpeed("RELAXED")).toBe(DEFAULT_SPEED_MPS.RELAXED);
    expect(effectiveSpeed("NORMAL")).toBe(DEFAULT_SPEED_MPS.NORMAL);
    expect(effectiveSpeed("HURRY")).toBe(DEFAULT_SPEED_MPS.HURRY);
  });

  test("learned speeds override defaults", () => {
    expect(effectiveSpeed("NORMAL", { NORMAL: 1.5 })).toBe(1.5);
  });

  test("weather impact clamps to [0.3, 1.5]", () => {
    const base = DEFAULT_SPEED_MPS.NORMAL;
    expect(effectiveSpeed("NORMAL", undefined, 0.1)).toBeCloseTo(base * 0.3);
    expect(effectiveSpeed("NORMAL", undefined, 5)).toBeCloseTo(base * 1.5);
    expect(effectiveSpeed("NORMAL", undefined, 0.85)).toBeCloseTo(base * 0.85);
  });
});

describe("predictedEdgeTime", () => {
  test("time = distance / (mode speed * road-type factor)", () => {
    // fixture edges use roadType PATH, whose speed factor is 1.05
    const g = buildGraph([node("A", 23.21, 72.6), node("B", 23.211, 72.601)], [
      edge("e1", "A", "B", 100),
    ]);
    const e = g.edges[0];
    const t = predictedEdgeTime(e, "NORMAL", DEFAULT_SPEED_MPS.NORMAL);
    expect(t).toBeCloseTo(100 / (DEFAULT_SPEED_MPS.NORMAL * 1.05));
  });

  test("STEPS slow you down vs PATH", () => {
    const path = asEdge(edge("e1", "A", "B", 100, { roadType: "PATH" }));
    const steps = asEdge(edge("e2", "A", "B", 100, { roadType: "STEPS" }));
    const speed = DEFAULT_SPEED_MPS.NORMAL;
    expect(predictedEdgeTime(steps, "NORMAL", speed)).toBeGreaterThan(
      predictedEdgeTime(path, "NORMAL", speed),
    );
  });
});

describe("edgeDifficulty", () => {
  test("a plain concrete path is easy (low difficulty)", () => {
    const e = asEdge(edge("e1", "A", "B", 100, {
      roadType: "PATH",
      lighting: "GOOD",
      surfaceType: "CONCRETE",
      slope: 0,
      trafficLevel: "LOW",
    }));
    expect(edgeDifficulty(e)).toBeLessThan(10);
  });

  test("dark steep steps are hard (high difficulty)", () => {
    const e = asEdge(edge("e1", "A", "B", 100, {
      roadType: "STEPS",
      lighting: "NONE",
      surfaceType: "DIRT",
      slope: 0.4,
      trafficLevel: "HIGH",
    }));
    expect(edgeDifficulty(e)).toBeGreaterThan(40);
  });
});

describe("makeCostFn", () => {
  test("SHORTEST costs in metres", () => {
    const cost = makeCostFn("SHORTEST");
    const e = asEdge(edge("e1", "A", "B", 250));
    expect(cost(e, "NORMAL", DEFAULT_SPEED_MPS.NORMAL)).toBe(250);
  });

  test("FASTEST costs in seconds and scales with mode speed", () => {
    const cost = makeCostFn("FASTEST");
    const e = asEdge(edge("e1", "A", "B", 100, { roadType: "ROAD" }));
    const relaxed = cost(e, "RELAXED", DEFAULT_SPEED_MPS.RELAXED);
    const hurry = cost(e, "HURRY", DEFAULT_SPEED_MPS.HURRY);
    expect(hurry).toBeLessThan(relaxed);
  });

  test("EASIEST penalises hard edges more than easy ones", () => {
    const cost = makeCostFn("EASIEST");
    const easy = asEdge(edge("easy", "A", "B", 120, {
      roadType: "PATH",
      lighting: "GOOD",
      surfaceType: "CONCRETE",
      slope: 0,
    }));
    const hard = asEdge(edge("hard", "A", "B", 100, {
      roadType: "STEPS",
      lighting: "NONE",
      slope: 0.5,
    }));
    // hard edge is shorter in distance but should cost more under EASIEST
    expect(cost(hard, "NORMAL", DEFAULT_SPEED_MPS.NORMAL)).toBeGreaterThan(
      cost(easy, "NORMAL", DEFAULT_SPEED_MPS.NORMAL),
    );
  });

  test("penaltyEdges multiply cost (used for alternatives)", () => {
    const e = asEdge(edge("e1", "A", "B", 100));
    const base = makeCostFn("SHORTEST")(e, "NORMAL", 1);
    const penalised = makeCostFn("SHORTEST", new Set(["e1"]), 3)(e, "NORMAL", 1);
    expect(penalised).toBe(base * 3);
  });

  test("avoidShaded customisation raises cost of poorly lit edges", () => {
    const dark = asEdge(edge("dark", "A", "B", 100, { lighting: "NONE" }));
    const lit = asEdge(edge("lit", "A", "B", 100, { lighting: "GOOD" }));
    const costNone = makeCostFn("SHORTEST")(dark, "NORMAL", 1);
    const costAvoid = makeCostFn("SHORTEST", new Set(), 1, { avoidShaded: true })(
      dark,
      "NORMAL",
      1,
    );
    expect(costAvoid).toBeGreaterThan(costNone);
    // a well-lit edge should be untouched by avoidShaded
    expect(
      customizationMultiplier(lit, { avoidShaded: true }),
    ).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Bidirectional A* (large-graph path)
// ---------------------------------------------------------------------------

describe("astarBidirectional", () => {
  /**
   * Build a grid graph n×n with unit-weight edges between neighbours.
   * Grids are the classic stress test for bidirectional search: many
   * equal-cost shortest paths, dense expansion, easy to verify optimality.
   */
  function gridGraph(n: number): Graph {
    const nodes: RawNode[] = [];
    const edges: RawEdge[] = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        nodes.push(node(`n${r}_${c}`, 23.0 + r * 0.001, 72.0 + c * 0.001));
        if (c + 1 < n) edges.push(edge(`h${r}_${c}`, `n${r}_${c}`, `n${r}_${c + 1}`, 100));
        if (r + 1 < n) edges.push(edge(`v${r}_${c}`, `n${r}_${c}`, `n${r + 1}_${c}`, 100));
      }
    }
    return buildGraph(nodes, edges);
  }

  const unitCost = (e: GraphEdge) => e.distanceM; // direction-independent

  test("finds optimal cost on a 30x30 grid (matches Dijkstra)", () => {
    const g = gridGraph(30);
    const start = "n0_0";
    const goal = "n29_29";
    const dijk = dijkstra(g, start, goal, unitCost);
    const bi = astarBidirectional(g, start, goal, unitCost, "NORMAL", 1.25);
    expect(bi).not.toBeNull();
    expect(bi!.cost).toBeCloseTo(dijk!.cost, 6);
  });

  test("returns a valid contiguous path with matching edges", () => {
    const g = gridGraph(20);
    const start = "n0_0";
    const goal = "n19_19";
    const res = astarBidirectional(g, start, goal, unitCost, "NORMAL", 1.25);
    expect(res).not.toBeNull();
    expect(res!.path[0]).toBe(start);
    expect(res!.path[res!.path.length - 1]).toBe(goal);
    expect(res!.path.length).toBe(res!.edges.length + 1);
    // Every edge connects consecutive path nodes (in some direction).
    const bySlug = new Map(g.edges.map((e) => [e.slug, e]));
    for (let i = 0; i < res!.edges.length; i++) {
      const e = bySlug.get(res!.edges[i])!;
      const a = res!.path[i];
      const b = res!.path[i + 1];
      const connects =
        (e.from === a && e.to === b) || (e.from === b && e.to === a);
      expect(connects).toBe(true);
    }
  });

  test("start==goal and missing-node edge cases", () => {
    const g = gridGraph(5);
    const same = astarBidirectional(g, "n0_0", "n0_0", unitCost, "NORMAL", 1.25);
    expect(same).toEqual({ cost: 0, path: ["n0_0"], edges: [] });
    const missing = astarBidirectional(g, "n0_0", "nope", unitCost, "NORMAL", 1.25);
    expect(missing).toBeNull();
  });

  test("disconnected graph returns null", () => {
    const g = buildGraph(
      [node("A", 23.0, 72.0), node("B", 23.001, 72.001), node("C", 23.002, 72.002)],
      [edge("eAB", "A", "B", 100)], // C isolated
    );
    const res = astarBidirectional(g, "A", "C", unitCost, "NORMAL", 1.25);
    expect(res).toBeNull();
  });

  test("astar() dispatches to bidirectional on large graphs", () => {
    // 25x25 = 625 nodes >= BIDIRECTIONAL_MIN_NODES (400)
    const g = gridGraph(25);
    const res = astar(g, "n0_0", "n24_24", unitCost, "NORMAL", 1.25);
    expect(res).not.toBeNull();
    expect(res!.cost).toBeCloseTo(100 * 48, 6); // 24+24 steps of 100m
  });
});
