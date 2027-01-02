import {createCellEngine,installApps} from "../../src/apps";
import {MemoryFactLogStore} from "../../src/kernel/storage";
import type {ExperienceViewSpec,MountedCellSnapshot} from "../../src/kernel/mount-graph";
import {propose,evaluate} from "./model";
import {discover} from "./discover";
import {checkInteraction,type Interaction} from "./interaction";
export async function createLabSession(seed=false){
 const actor={id:"actor-1",alias:"@steward",role:"owner" as const};
 const cells=await Promise.all(["lab-a","lab-b"].map(async cellId=>{
 const engine=createCellEngine(cellId,new MemoryFactLogStore());
 await installApps(engine,["core","tour"],actor);
 if(seed){const north=cellId==="lab-a";await engine.dispatchIntent({intentId:"tour.createLeg",actor,effectiveDate:"2027-01-15",payload:{alias:north?"#northland":"#waikato",title:north?"Northland":"Waikato",island:"North Island",datesText:north?"Feb 1–10":"Feb 11–20",startDate:north?"2027-02-01":"2027-02-11",endDate:north?"2027-02-10":"2027-02-20"}});}
 return {cellId,engine};
 }));
 const spec:ExperienceViewSpec={id:"lab",title:"Disposable lab",mounts:cells.map(({cellId})=>({alias:cellId,cellId,required:true})),writeRoutes:cells.map(({cellId})=>({id:"create-"+cellId,actionLabel:"Create leg",targetMount:cellId,intentId:"tour.createLeg"}))};
 let writable=true,busy=false;
 const snapshots=():MountedCellSnapshot[]=>cells.map(({cellId,engine})=>({alias:cellId,cellId,status:"live",schema:engine.schema,projection:engine.computeProjection(),scopes:writable?["write"]:["read"]}));
 return {spec, snapshots, exportProofHistories:()=>Promise.all(cells.map(c=>c.engine.exportBundle())), generate:(objective:string)=>propose(spec,snapshots(),objective),inspect:(model:ReturnType<typeof propose>)=>evaluate(spec,snapshots(),model),actions:(objective:string)=>discover(spec,snapshots(),objective),revoke:()=>{writable=false},
 async execute(proposal:Interaction,payload:Record<string,unknown>){
 if(busy)throw Error("session busy");
 busy=true;
 try{const {plan}=checkInteraction(spec,snapshots(),proposal);
 if(!writable||!plan.ok||plan.mode!=="direct-intent")throw Error("denied");
 const target=cells.find(c=>c.cellId===plan.targetCellId);
 if(!target)throw Error("unknown target");
 return await target.engine.dispatchIntent({intentId:plan.intentId,effectiveDate:"2027-01-15",actor,payload});
 }finally{busy=false}
 }};
}
// Local disposable owner session only; no remote authentication or production authority.
