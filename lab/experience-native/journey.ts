import {createLabSession} from "./session";
async function main(){
 const session=await createLabSession(true);
 const $=(id:string)=>document.getElementById(id)!;
 let mode="journey";
 async function render(){
 const evidence=await session.inspect(session.generate("all"));
 const groups=new Map<string,{cell:string;fields:Record<string,unknown>}>();
 for(const {binding:b,value} of evidence.evidence){if(b.entity!=="tour.leg")continue;const k=b.cell+"/"+b.record;let g=groups.get(k);if(!g){g={cell:b.cell,fields:{}};groups.set(k,g)}g.fields[b.field]=value}
 const legs=[...groups.values()].sort((a,b)=>String(a.fields.startDate).localeCompare(String(b.fields.startDate)));
 const root=$("journey");root.replaceChildren();
 const selected=mode==="feb10"?legs.filter(g=>String(g.fields.startDate)<="2027-02-10"&&String(g.fields.endDate)>="2027-02-10"):legs;
 for(const g of selected){const card=document.createElement("article");const h=document.createElement("h2");h.textContent=String(g.fields.title);const p=document.createElement("p");p.textContent=String(g.fields.datesText);card.append(h,p);root.append(card)}
 if(!selected.length)root.textContent="No matching stages.";
 $("summary").textContent=selected.length+" journey stages · current local state";
 }
 $("allStages").onclick=()=>{mode="journey";void render()};
 $("myDates").onclick=()=>{mode="feb10";void render()};
 const form=$("addStage") as HTMLFormElement;
 form.onsubmit=async e=>{e.preventDefault();const data=new FormData(form);const destination=String(data.get("destination"));const action=session.actions("all").find(a=>a.proposal.cellId===destination);try{if(!action)throw Error("No available destination");const title=String(data.get("title")),start=String(data.get("start")),end=String(data.get("end"));if(end<start)throw Error("End date precedes start");await session.execute(action.proposal,{alias:"#"+crypto.randomUUID(),title,island:"North Island",datesText:start+" – "+end,startDate:start,endDate:end});form.reset();mode="journey";await render();$("notice").textContent="Stage added to the journey"}catch(e){$("notice").textContent=String(e)}};
 await render();
}
main().catch(e=>{document.getElementById("notice")!.textContent=String(e)});
