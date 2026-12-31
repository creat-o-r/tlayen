import {it,expect} from "vitest";
import {createCellEngine,installApps} from "../src/apps";
import {MemoryFactLogStore} from "../src/kernel/storage";
import type {ExperienceViewSpec,MountedCellSnapshot} from "../src/kernel/mount-graph";
import {propose,evaluate} from "../lab/experience-native/model";
it("binds across real disposable Cells and rejects changed scope and revision",async()=>{
 const actor={id:"actor-1",alias:"@steward",role:"owner" as const};
 const engines=await Promise.all(["lab-a","lab-b"].map(async cellId=>{
 const engine=createCellEngine(cellId,new MemoryFactLogStore());
 await installApps(engine,["core","tour"],actor);
 await engine.dispatchIntent({intentId:"tour.createLeg",effectiveDate:"2027-01-15",actor,payload:{__eventId:"leg-1",alias:"#leg",title:cellId,island:"North Island",datesText:"Feb 1–10",startDate:"2027-02-01",endDate:"2027-02-10"}});
 return {cellId,engine};
 }));
 const spec:ExperienceViewSpec={id:"lab",title:"Lab",mounts:engines.map(({cellId})=>({alias:cellId,cellId,required:true}))};
 const snapshots:MountedCellSnapshot[]=engines.map(({cellId,engine})=>({alias:cellId,cellId,status:"live",schema:engine.schema,projection:engine.computeProjection()}));
 const model=propose(spec,snapshots,"title");
 expect(model.bindings.filter(b=>b.entity==="tour.leg")).toHaveLength(2);
 expect((await evaluate(spec,snapshots,model)).evidence.length).toBe(model.bindings.length);
 const restricted=snapshots.map(s=>({...s,effectiveLens:{entities:["tour.leg"],fields:{"tour.leg":["alias"]}}}));
 await expect(evaluate(spec,restricted,model)).rejects.toThrow();
 const stale=snapshots.map(s=>({...s,projection:{...s.projection!,lastSeq:s.projection!.lastSeq+1}}));
 await expect(evaluate(spec,stale,model)).rejects.toThrow("stale");
});
