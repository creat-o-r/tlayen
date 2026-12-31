import {resolveWriteRoute} from "../../src/kernel/view-kernel";
import type {ExperienceViewSpec,MountedCellSnapshot} from "../../src/kernel/mount-graph";
export type Interaction={routeId:string;cellId:string;revision:number};
export function checkInteraction(spec:ExperienceViewSpec,snapshots:readonly MountedCellSnapshot[],proposal:Interaction){
 const route=spec.writeRoutes?.find(r=>r.id===proposal.routeId);
 const mount=spec.mounts.find(m=>m.alias===route?.targetMount);
 const candidates=snapshots.filter(s=>s.alias===mount?.alias);
 const s=candidates[0];
 if(!route||!mount||candidates.length!==1||!s||s.cellId!==mount.cellId||s.cellId!==proposal.cellId||s.status!=="live"||!s.projection||!s.schema||s.projection.lastSeq!==proposal.revision)throw Error("invalid or stale target");
 const plan=resolveWriteRoute(spec,proposal.routeId,snapshots);
 if(!plan.ok||plan.mode!=="direct-intent")throw Error("no direct route");
 return {status:"proposal-only" as const,plan,expectedRevision:proposal.revision};
}
// This is a preflight, never authorization or dispatch. The target must atomically recheck authority and state.
