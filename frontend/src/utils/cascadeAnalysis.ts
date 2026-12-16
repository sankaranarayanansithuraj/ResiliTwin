import type { CascadeEvent } from '../types/contracts'

/** A backend evaluation step, independent of playback speed or elapsed time. */
export interface CascadeStep {
  readonly step: number
  readonly events: readonly CascadeEvent[]
}

export interface CascadeNode {
  readonly id: string
  /** Empty for a referenced cause with no failure event of its own. */
  readonly events: readonly CascadeEvent[]
  readonly causeIds: ReadonlySet<string>
  readonly dependentIds: ReadonlySet<string>
}

export interface CascadeAnalysis {
  readonly steps: readonly CascadeStep[]
  readonly nodes: ReadonlyMap<string, CascadeNode>
}

export function buildCascadeAnalysis(events: readonly CascadeEvent[]): CascadeAnalysis {
  const groups = new Map<number, CascadeEvent[]>()
  const nodes = new Map<string, {
    id: string
    events: CascadeEvent[]
    causeIds: Set<string>
    dependentIds: Set<string>
  }>()

  function nodeFor(id: string) {
    let node = nodes.get(id)
    if (!node) {
      node = { id, events: [], causeIds: new Set<string>(), dependentIds: new Set<string>() }
      nodes.set(id, node)
    }
    return node
  }

  for (const event of events) {
    const group = groups.get(event.step)
    if (group) group.push(event)
    else groups.set(event.step, [event])

    const target = nodeFor(event.asset_id)
    target.events.push(event)
    for (const cause of event.cause_ids) {
      target.causeIds.add(cause)
      nodeFor(cause).dependentIds.add(event.asset_id)
    }
  }

  const steps = Array.from(groups, ([step, events]) => ({ step, events }))
  steps.sort((a, b) => a.step - b.step)
  return { steps, nodes }
}

/** Breadth-first reachability across the supplied events, excluding the start.
 * Results are unique nodes, not a single causal path or a chronology.
 */
function trace(graph: CascadeAnalysis, id: string, direction: 'causeIds' | 'dependentIds') {
  const start = graph.nodes.get(id)
  if (!start) return []
  const seen = new Set([id])
  const queue = [start]
  for (let i = 0; i < queue.length; i++) {
    for (const next of queue[i][direction]) {
      if (seen.has(next)) continue
      seen.add(next)
      const node = graph.nodes.get(next)
      if (node) queue.push(node)
    }
  }
  return queue.slice(1)
}

export function traceUpstream(graph: CascadeAnalysis, id: string): CascadeNode[] {
  return trace(graph, id, 'causeIds')
}

export function traceDownstream(graph: CascadeAnalysis, id: string): CascadeNode[] {
  return trace(graph, id, 'dependentIds')
}

/** Use the individual event, never the union of causes across repeated events. */
export function explainFailure(event: CascadeEvent): string {
  const causes = [...new Set(event.cause_ids)]
  const reason = event.reason.trim() ? event.reason : 'No reason supplied.'
  const source = causes.length ? `Reported causes: ${causes.join(', ')}` : 'No causes listed.'
  return `Step ${event.step} · ${event.asset_id} — ${reason} ${source}`
}
