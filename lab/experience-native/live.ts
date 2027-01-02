import {composeScene,verifyScene} from "./semantic";
import {presentScene} from "./semantic-render";
import type {ExperienceViewSpec,MountedCellSnapshot} from "../../src/kernel/mount-graph";
const $=(id:string)=>document.getElementById(id)!;
let generation=0;
let active=false;
let lastCheck=0;
async function explore(){
 const ticket=++generation;
 active=true;
 $("journey").replaceChildren();$("notice").textContent="Connecting to requested workspace…";
 try{
 const origin=new URL(($("origin") as HTMLInputElement).value);
 if(origin.protocol!=="https:")throw Error("HTTPS required");
 const cells=($("cells") as HTMLInputElement).value.split(",").map(s=>s.trim()).filter(Boolean);
 if(!cells.length||new Set(cells).size!==cells.length)throw Error("Specify distinct workspace handles");
 const snapshots:MountedCellSnapshot[]=await Promise.all(cells.map(async cellId=>{
 const response=await fetch(new URL("/api/cells/"+encodeURIComponent(cellId)+"/state",origin),{cache:"no-store",credentials:"omit"});
 if(!response.ok)throw Error(cellId+": HTTP "+response.status);
 const data=await response.json();
 if(!data.schema||!data.projection||!Number.isSafeInteger(data.projection.lastSeq))throw Error("Missing native state or revision");
 return {alias:cellId,cellId,status:"live",schema:data.schema,projection:data.projection,scopes:["read"]};
 }));
 const spec:ExperienceViewSpec={id:"live-exploration",title:"Workspace exploration",mounts:cells.map(cellId=>({alias:cellId,cellId,required:true}))};
 const scene=await composeScene(spec,snapshots,($("goal") as HTMLInputElement).value);
 await verifyScene(spec,snapshots,scene);
 if(ticket!==generation)return;
 lastCheck=Date.now();
 const claims=presentScene($("journey"),scene);
 $("notice").textContent=scene.rows.length? "Source snapshots checked locally · "+snapshots.map(s=>s.cellId+" revision "+s.projection?.lastSeq).join(" · ")+" · "+claims+" rendered text checks · read-only, not independently authenticated":"No matching accessible records";
 }catch(e){if(ticket===generation){$("journey").replaceChildren();$("notice").textContent="Workspace unavailable: "+String(e)+" · No substitute data displayed."}}finally{if(ticket===generation)active=false}
}
$("explore").onclick=()=>void explore();
void explore();

setInterval(()=>{if(!active&&document.visibilityState==="visible"&&Date.now()-lastCheck>=30000)void explore()},30000);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&!active&&Date.now()-lastCheck>=30000)void explore()});
