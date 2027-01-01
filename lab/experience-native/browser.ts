import {synthesize,inspectExperience,renderers,type Experience} from "./experience";
import {createLabSession} from "./session";
import {formRenderer,evidenceRenderer} from "./render";
async function main(){
 const session=await createLabSession();
 const el=(id:string)=>document.getElementById(id)!;
 const objective=el("objective") as HTMLInputElement;
 const status=el("status"),surface=el("surface");
 let actions=session.actions("all");
 let saved:Experience|undefined;
 const generated=el("generated");
 async function show(regenerate:boolean){
 try{
 if(regenerate||!saved)saved=synthesize(session.spec,session.snapshots(),(el("goal") as HTMLInputElement).value);
 const e=await inspectExperience(session.spec,session.snapshots(),saved);
 generated.replaceChildren();
 renderers[saved.layout](generated,e);
 el("certificate").textContent=JSON.stringify({status:e.status,partial:e.partial,modelHash:e.modelHash,bindings:e.evidence.length},null,2);
 }catch(e){generated.replaceChildren();el("certificate").textContent=String(e)}
 }
 el("synthesize").onclick=()=>void show(true);
 el("verify").onclick=()=>void show(false);
 el("fixed").onclick=()=>{(el("goal") as HTMLInputElement).value="timeline dates";void show(true)};
 el("export").onclick=()=>{if(saved)(el("portable") as HTMLTextAreaElement).value=JSON.stringify(saved,null,2)};
 el("import").onclick=()=>{try{saved=JSON.parse((el("portable") as HTMLTextAreaElement).value);void show(false)}catch(e){el("certificate").textContent=String(e)}};

 function refresh(){
 actions=session.actions(objective.value||"all");
 const renderer=(el("mode") as HTMLSelectElement).value==="evidence"?evidenceRenderer:formRenderer;
 renderer(surface,actions,async(action,payload)=>{
 try{await session.execute(action.proposal,payload);status.textContent="Native intent submitted";refresh();void show(false)}catch(e){status.textContent=String(e)}
 });
 el("state").textContent=JSON.stringify(session.snapshots().map(s=>({cell:s.cellId,revision:s.projection?.lastSeq,entities:s.projection?.entities})),null,2);
 }
 el("generate").onclick=refresh;
 el("mode").onchange=refresh;
 el("revoke").onclick=()=>{session.revoke();refresh();void show(false);status.textContent="Local session write permission revoked"};
 el("inspect").onclick=async()=>{try{const model=session.generate(objective.value||"all");el("state").textContent=JSON.stringify(await session.inspect(model),null,2)}catch(e){status.textContent=String(e)}};
 refresh();void show(true);status.textContent="Two disposable native Cells ready";
}
main().catch(e=>{document.getElementById("status")!.textContent=String(e)});
