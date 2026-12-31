import { composeMountedView } from "../../src/kernel/view-kernel";
import type { ExperienceViewSpec, MountedCellSnapshot } from "../../src/kernel/mount-graph";
import { canonicalJson, sha256Hex } from "../../src/kernel/identity";

export type Binding = { mount: string; cell: string; revision: number; entity: string; record: string; field: string };
export type Model = { objective: string; bindings: Binding[] };

function compose(spec: ExperienceViewSpec, snapshots: readonly MountedCellSnapshot[]) {
  const aliases = new Set<string>();
  for (const s of snapshots) {
    if (aliases.has(s.alias)) throw Error("duplicate snapshot alias");
    aliases.add(s.alias);
    const m = spec.mounts.find(m => m.alias === s.alias);
    if (!m || m.cellId !== s.cellId) throw Error("mount identity mismatch");
  }
  return composeMountedView(spec, snapshots);
}

export function propose(spec: ExperienceViewSpec, snapshots: readonly MountedCellSnapshot[], objective: string): Model {
  const view = compose(spec, snapshots);
  const bindings: Binding[] = [];
  for (const s of snapshots) {
    if (s.status !== "live" || !s.projection) continue;
    for (const [entity, records] of Object.entries(view.byMount[s.alias] ?? {}))
      for (const [record, row] of Object.entries(records))
        for (const field of Object.keys(row.data ?? {}))
          if (objective === "all" || objective === field)
            bindings.push({mount:s.alias,cell:s.cellId,revision:s.projection.lastSeq,entity,record,field});
  }
  return {objective,bindings};
}

export async function evaluate(spec: ExperienceViewSpec, snapshots: readonly MountedCellSnapshot[], model: Model) {
  const view = compose(spec,snapshots);
  const evidence = [];
  for (const b of model.bindings) {
    const s = snapshots.find(s => s.alias === b.mount);
    if (!s || s.cellId !== b.cell || s.status !== "live" || s.projection?.lastSeq !== b.revision)
      throw Error("unavailable or stale binding");
    const row = view.byMount[b.mount]?.[b.entity]?.[b.record];
    if (!row || !Object.prototype.hasOwnProperty.call(row.data,b.field)) throw Error("missing or masked field");
    const value = row.data[b.field];
    evidence.push({binding:b,value,commitment:await sha256Hex(canonicalJson({binding:b,value}))});
  }
  return {status:"local-projection-checked",modelHash:await sha256Hex(canonicalJson(model)),partial:view.partial,evidence};
}
