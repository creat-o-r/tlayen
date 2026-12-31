import {composeMountedView} from "../../src/kernel/view-kernel";
import type {ExperienceViewSpec,MountedCellSnapshot} from "../../src/kernel/mount-graph";
import {checkInteraction} from "./interaction";
export function discover(spec:ExperienceViewSpec,snapshots:readonly MountedCellSnapshot[],objective:string){
 const result=[];
 for(const route of spec.writeRoutes??[]){
 const s=snapshots.find(s=>s.alias===route.targetMount);
 if(!s?.projection)continue;
 const proposal={routeId:route.id,cellId:s.cellId,revision:s.projection.lastSeq};
 try{checkInteraction(spec,snapshots,proposal)}catch{continue}
 const mount=spec.mounts.find(m=>m.alias===route.targetMount)!;
 const view=composeMountedView({...spec,mounts:[mount],joins:[],rollups:[]},[s]);
 const intent=view.schema.intents[route.intentId];
 if(!intent)continue;
 if(objective!=="all"&&!([intent.id,intent.label,intent.description].join(" ").toLowerCase().includes(objective.toLowerCase())))continue;
 result.push({proposal,label:intent.label,fields:structuredClone(intent.fields),status:"proposal-only" as const});
 }
 return result;
}
