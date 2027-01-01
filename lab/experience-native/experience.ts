import {propose,evaluate,type Model} from "./model";
import type {ExperienceViewSpec,MountedCellSnapshot} from "../../src/kernel/mount-graph";
export type Experience={version:1;title:string;layout:"records"|"timeline"|"matrix";model:Model};
export function synthesize(spec:ExperienceViewSpec,snapshots:MountedCellSnapshot[],objective:string):Experience{
 const q=objective.toLowerCase();
 const all=propose(spec,snapshots,"all");
 const words=q.split(/[^a-z0-9]+/).filter(w=>w.length>2&&!["show","all","the","compare","timeline","records","matrix","dates"].includes(w));
 const bindings=all.bindings.filter(b=>!words.length||words.some(w=>(b.entity+" "+b.field+" "+b.cell).toLowerCase().includes(w)));
 return {version:1,title:objective,layout:/timeline|dates/.test(q)?"timeline":/compare|matrix/.test(q)?"matrix":"records",model:{objective,bindings}};
}
export async function inspectExperience(spec:ExperienceViewSpec,snapshots:MountedCellSnapshot[],experience:Experience){
 if(experience.version!==1||!["records","timeline","matrix"].includes(experience.layout))throw Error("unsupported experience");
 return evaluate(spec,snapshots,experience.model);
}
export type Evidence=Awaited<ReturnType<typeof inspectExperience>>;
export type ExperienceRenderer=(root:HTMLElement,evidence:Evidence)=>void;
export const renderers:Record<Experience["layout"],ExperienceRenderer>={
 records(root,e){const groups=new Map<string,HTMLElement>();for(const {binding:b,value} of e.evidence){const key=b.cell+"/"+b.entity+"/"+b.record;let group=groups.get(key);if(!group){group=document.createElement("article");const h=document.createElement("h3");h.textContent=b.cell+" · "+b.entity;group.append(h);groups.set(key,group);root.append(group)}const p=document.createElement("p");p.textContent=b.field+": "+String(value);group.append(p)}},
 timeline(root,e){const list=document.createElement("ol");for(const {binding:b,value} of [...e.evidence].filter(x=>typeof x.value==="string"&&/^\\d{4}-\\d{2}-\\d{2}/.test(x.value)).sort((a,b)=>String(a.value).localeCompare(String(b.value)))){const li=document.createElement("li");li.textContent=String(value)+" · "+b.cell+" · "+b.field;list.append(li)}root.append(list)},
 matrix(root,e){const table=document.createElement("table");for(const {binding:b,value} of e.evidence){const tr=table.insertRow();for(const v of [b.cell,b.entity,b.record,b.field,String(value)])tr.insertCell().textContent=v}root.append(table)}
};
