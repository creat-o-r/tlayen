import {createLabSession} from "./session";
import {formRenderer,evidenceRenderer} from "./render";
async function main(){
 const session=await createLabSession();
 const el=(id:string)=>document.getElementById(id)!;
 const objective=el("objective") as HTMLInputElement;
 const status=el("status"),surface=el("surface");
 let actions=session.actions("all");
 function refresh(){
 actions=session.actions(objective.value||"all");
 const renderer=(el("mode") as HTMLSelectElement).value==="evidence"?evidenceRenderer:formRenderer;
 renderer(surface,actions,async(action,payload)=>{
 try{await session.execute(action.proposal,payload);status.textContent="Native intent submitted";refresh()}catch(e){status.textContent=String(e)}
 });
 el("state").textContent=JSON.stringify(session.snapshots().map(s=>({cell:s.cellId,revision:s.projection?.lastSeq,entities:s.projection?.entities})),null,2);
 }
 el("generate").onclick=refresh;
 el("mode").onchange=refresh;
 el("revoke").onclick=()=>{session.revoke();refresh();status.textContent="Local session write permission revoked"};
 el("inspect").onclick=async()=>{try{const model=session.generate(objective.value||"all");el("state").textContent=JSON.stringify(await session.inspect(model),null,2)}catch(e){status.textContent=String(e)}};
 refresh();status.textContent="Two disposable native Cells ready";
}
main().catch(e=>{document.getElementById("status")!.textContent=String(e)});
