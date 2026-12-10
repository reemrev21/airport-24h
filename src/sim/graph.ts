/** Directed taxi graph with A* routing. */

export interface GraphNode {
  id: string;
  x: number;
  y: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  length: number;
}

export class TaxiGraph {
  readonly nodes = new Map<string, GraphNode>();
  private readonly out = new Map<string, GraphEdge[]>();

  addNode(id: string, x: number, y: number): this {
    if (this.nodes.has(id)) throw new Error(`Duplicate node ${id}`);
    this.nodes.set(id, { id, x, y });
    this.out.set(id, []);
    return this;
  }

  /** Adds a one-way edge from → to. */
  addEdge(from: string, to: string): this {
    const a = this.node(from);
    const b = this.node(to);
    this.out.get(from)!.push({ from, to, length: Math.hypot(b.x - a.x, b.y - a.y) });
    return this;
  }

  /** Adds a chain of one-way edges a → b → c … */
  chain(...ids: string[]): this {
    for (let i = 0; i < ids.length - 1; i++) this.addEdge(ids[i]!, ids[i + 1]!);
    return this;
  }

  node(id: string): GraphNode {
    const n = this.nodes.get(id);
    if (!n) throw new Error(`Unknown node ${id}`);
    return n;
  }

  edgesFrom(id: string): readonly GraphEdge[] {
    return this.out.get(id) ?? [];
  }

  allEdges(): GraphEdge[] {
    return [...this.out.values()].flat();
  }

  /**
   * A* shortest path. Returns the node id list including start and goal,
   * or null when unreachable.
   */
  findPath(start: string, goal: string): string[] | null {
    if (start === goal) return [start];
    const goalNode = this.node(goal);
    const h = (id: string) => {
      const n = this.node(id);
      return Math.hypot(n.x - goalNode.x, n.y - goalNode.y);
    };

    const open = new Set<string>([start]);
    const cameFrom = new Map<string, string>();
    const g = new Map<string, number>([[start, 0]]);
    const f = new Map<string, number>([[start, h(start)]]);

    while (open.size > 0) {
      let current = "";
      let best = Infinity;
      for (const id of open) {
        const score = f.get(id) ?? Infinity;
        if (score < best) {
          best = score;
          current = id;
        }
      }
      if (current === goal) {
        const path = [current];
        while (cameFrom.has(current)) {
          current = cameFrom.get(current)!;
          path.unshift(current);
        }
        return path;
      }
      open.delete(current);
      for (const edge of this.edgesFrom(current)) {
        const tentative = (g.get(current) ?? Infinity) + edge.length;
        if (tentative < (g.get(edge.to) ?? Infinity)) {
          cameFrom.set(edge.to, current);
          g.set(edge.to, tentative);
          f.set(edge.to, tentative + h(edge.to));
          open.add(edge.to);
        }
      }
    }
    return null;
  }
}
