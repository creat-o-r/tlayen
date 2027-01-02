import {createCellEngine} from "../../src/apps";
import {MemoryFactLogStore} from "../../src/kernel/storage";
import {canonicalJson} from "../../src/kernel/identity";
import type {ExperienceViewSpec,MountedCellSnapshot} from "../../src/kernel/mount-graph";
import {verifyScene,type Scene} from "./semantic";
type Bundle=Parameters<ReturnType<typeof createCellEngine>["importBundle"]>[0];
export async function replayEvidence(spec:ExperienceViewSpec,snapshots:MountedCellSnapshot[],scene:Scene,bundles:Bundle[]){
 if(bundles.length!==snapshots.length)throw Error("Missing history");
 const reconstructed:MountedCellSnapshot[]=[];
 const heads:{cell:string;revision:number;head:string}[]=[];
 for(const s of snapshots){
 const matches=bundles.filter(b=>b.cellId===s.cellId);
 if(matches.length!==1)throw Error("Ambiguous history identity");
 const b=matches[0];
 if(!s.projection||!s.schema||!b.headHash||b.events.some(e=>e.cellId!==s.cellId)||b.events.length!==b.eventCount)throw Error("Incomplete or mismatched history");
 const engine=createCellEngine(s.cellId,new MemoryFactLogStore());
 const result=await engine.importBundle(b);
 if(!result.ok)throw Error(result.error??"History rejected");
 const projection=engine.computeProjection();
 if(projection.lastSeq!==s.projection.lastSeq||result.lastSeq!==s.projection.lastSeq)throw Error("Source advanced or incomplete history; refresh");
 // Require identical accessible state, not a superset inferred from raw history.
 if(canonicalJson(projection.entities)!==canonicalJson(s.projection.entities))throw Error("Replayed entity state differs from supplied state");
 if(canonicalJson(engine.schema.entities)!==canonicalJson(s.schema.entities))throw Error("Replayed entity semantics differ from supplied schema");
 reconstructed.push({...s,schema:engine.schema,projection});
 heads.push({cell:s.cellId,revision:projection.lastSeq,head:result.headHash});
 }
 await verifyScene(spec,reconstructed,scene);
 return {status:"history-replayed-scene-reproduced",heads,modelHash:scene.evidenceHash};
}
