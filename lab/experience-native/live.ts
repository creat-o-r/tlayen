import {composeScene,verifyScene} from "./semantic";
import {replayEvidence} from "./replay-evidence";
import {presentScene} from "./semantic-render";
import {buildNetwork,verifyNetwork,type Lens} from "./relational";
import {renderNetwork} from "./relational-render";
import type {ExperienceViewSpec,MountedCellSnapshot} from "../../src/kernel/mount-graph";
const $=(id:string)=>document.getElementById(id)!;
let generation=0;
let active=false;
let lastCheck=0;
let verifyHistory=false;
let relational=false;
let lens:Lens={format:"native-relations/v1",query:"",depth:1,categories:[]};
async function explore(){
 const ticket=++generation;
 active=true;
 $("journey").replaceChildren();$("historyStatus").textContent="";$("notice").textContent="Connecting to requested workspace…";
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
 let replayStatus="History not checked";
 if(verifyHistory){try{const bundles=await Promise.all(cells.map(async cellId=>{const res=await fetch(new URL("/api/cells/"+encodeURIComponent(cellId)+"/export",origin),{cache:"no-store",credentials:"omit"});if(!res.ok)throw Error("Export HTTP "+res.status);return res.json()}));const result=await replayEvidence(spec,snapshots,scene,bundles);replayStatus="History replay reproduced scene · "+result.heads.map(h=>h.cell+" "+h.head.slice(0,12)).join(" · ")}catch(e){replayStatus="History verification unavailable or rejected: "+String(e)}}
 if(ticket!==generation)return;
 $("historyStatus").textContent=replayStatus;
 let claims=0;
 if(relational){
 const network=await buildNetwork(spec,snapshots,lens);await verifyNetwork(spec,snapshots,network);
 if(ticket!==generation)return;
 renderNetwork($("journey"),network,next=>{lens=next;void explore()});
 $("networkStatus").textContent="Reference relationships reproduced · "+network.edges.length+" links · "+network.commitment.slice(0,12);
 }else{claims=presentScene($("journey"),scene);$("networkStatus").textContent=""}

 $("notice").textContent=(relational||scene.rows.length)? "Source snapshots checked locally · "+snapshots.map(s=>s.cellId+" revision "+s.projection?.lastSeq).join(" · ")+" · "+claims+(relational?" presentation not independently checked":" rendered text checks")+" · read-only, not independently authenticated":"No matching accessible records";
 }catch(e){if(ticket===generation){$("journey").replaceChildren();$("notice").textContent="Workspace unavailable: "+String(e)+" · No substitute data displayed."}}finally{if(ticket===generation)active=false}
}
$("explore").onclick=()=>{relational=false;void explore()};
$("relationships").onclick=()=>{relational=true;const q=($("goal") as HTMLInputElement).value;lens={format:"native-relations/v1",query:q==="all"?"":q,depth:1,categories:[]};void explore()};
$("exportLens").onclick=()=>{($("lensText") as HTMLTextAreaElement).value=JSON.stringify(lens,null,2)};
$("useLens").onclick=()=>{try{lens=JSON.parse(($("lensText") as HTMLTextAreaElement).value);relational=true;void explore()}catch(e){$("networkStatus").textContent=String(e)}};

$("checkHistory").onclick=()=>{verifyHistory=true;void explore()};
void explore();

setInterval(()=>{if(!active&&document.visibilityState==="visible"&&Date.now()-lastCheck>=30000)void explore()},30000);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&!active&&Date.now()-lastCheck>=30000)void explore()});
