import {createCellEngine,installApps} from "../../src/apps";
import {MemoryFactLogStore} from "../../src/kernel/storage";
// @ts-ignore original native JS experience module
import {mountUi} from "../../public/apps/tour-ui.js";
export async function mountNativeTour(root:HTMLElement){
 const actor={id:"actor-1",alias:"@steward",role:"owner" as const};
 const engine=createCellEngine("lab-tour",new MemoryFactLogStore());
 await installApps(engine,["core","tour"],actor);
 const dispatch=async(intentId:string,payload:Record<string,unknown>)=>{
 const result=await engine.dispatchIntent({intentId,payload,actor,effectiveDate:"2027-01-15"});
 render();return result;
 };
 await engine.dispatchIntent({intentId:"tour.createLeg",actor,effectiveDate:"2027-01-15",payload:{alias:"#lab-north",title:"Northland — example itinerary",island:"North Island",datesText:"Feb 1–10",startDate:"2027-02-01",endDate:"2027-02-10"}});
 let section:any;
 const state=()=>({cellId:"lab-tour",alias:actor.alias,schema:engine.schema,projection:engine.computeProjection()});
 const escapeHtml=(v:unknown)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
 function render(){if(section){root.innerHTML=section.render(state(),null,{visitorMode:false});section.mount(root,ui)}}
 const ui={
 getState:state,escapeHtml,renderView:render,dispatchIntent:dispatch,
 formatCurrency:(n:number)=>new Intl.NumberFormat("en-NZ",{style:"currency",currency:"NZD"}).format(n),
 normalizeAlias:(v:string,fallback:string)=>v||fallback,
 toast:(s:string)=>{const e=document.getElementById("status");if(e)e.textContent=s},
 copyTextWithFeedback:(s:string)=>navigator.clipboard.writeText(s),
 injectStyle:(id:string,css:string)=>{if(!document.getElementById(id)){const e=document.createElement("style");e.id=id;e.textContent=css;document.head.append(e)}},
 registerSiteSection:(id:string,value:any)=>{if(id==="tour.website")section=value},
 openIntentDialog:(id:string)=>{const e=document.getElementById("status");if(e)e.textContent="Native dialog adapter not yet implemented: "+id},
 sendEnvelope:()=>Promise.reject(Error("Remote envelopes disabled in disposable lab"))
 };
 mountUi({signal:new AbortController().signal},ui);
 render();
}
