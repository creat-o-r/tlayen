import {propose,evaluate,type Binding} from "./model";
import type {ExperienceViewSpec,MountedCellSnapshot} from "../../src/kernel/mount-graph";
import {canonicalJson,sha256Hex} from "../../src/kernel/identity";
type Row={key:string;source:string;category:string;title:string;fields:{label:string;text:string;date:boolean;binding:Binding}[]};
export type Scene={objective:string;mode:"stories"|"compare"|"timeline";rows:Row[];revisions:{cell:string;revision:number}[];evidenceHash:string;partial:boolean};
const scalar=(x:unknown)=>typeof x==="string"||typeof x==="number"||typeof x==="boolean";
const display=(x:unknown)=>scalar(x)?String(x):x==null?"":canonicalJson(x);
const commands=new Set(["show","all","the","me","find","compare","timeline","dates","records","matrix","explore","and","a","of"]);
export async function composeScene(spec:ExperienceViewSpec,snapshots:MountedCellSnapshot[],objective:string):Promise<Scene>{
 const words=objective.toLowerCase().split(/[^a-z0-9]+/).filter(w=>w&&!commands.has(w));
 const model=propose(spec,snapshots,"all");
 const checked=await evaluate(spec,snapshots,model);
 const grouped=new Map<string,typeof checked.evidence>();
 for(const item of checked.evidence){const b=item.binding,key=JSON.stringify([b.mount,b.entity,b.record]);const g=grouped.get(key)||[];g.push(item);grouped.set(key,g)}
 const rows:Row[]=[];
 for(const [key,group] of grouped){
 const b=group[0].binding,s=snapshots.find(s=>s.alias===b.mount)!;
 const def=s.schema?.entities[b.entity];if(!def)continue;
 const fields=def.allFields??def.fields;
 const titleItem=group.find(e=>e.binding.field===def.titleField);
 const labels=fields.map(f=>f.label+" "+f.name).join(" ");
 const haystack=[def.label,def.pluralLabel,def.description,labels,...group.filter(e=>scalar(e.value)).map(e=>String(e.value))].join(" ").toLowerCase();
 if(words.length&&!words.every(w=>haystack.includes(w)))continue;
 if(!words.length&&def.navHidden)continue;
 const mode=/timeline|dates/.test(objective.toLowerCase());
 const columns=new Set((def.effectiveListColumns??def.listColumns??[]).map(c=>c.field));
 const chosen=group.flatMap(e=>{const f=fields.find(f=>f.name===e.binding.field);if(!f)return [];if(!(e===titleItem||columns.has(f.name)||f.type==="date"||words.some(w=>(f.name+" "+f.label+" "+(scalar(e.value)?String(e.value):"")).toLowerCase().includes(w))))return [];return [{label:f.label,text:display(e.value),date:f.type==="date",binding:e.binding}]});
 if(mode&&!chosen.some(f=>f.date&&/^\d{4}-\d{2}-\d{2}/.test(f.text)))continue;
 if(!chosen.length)continue;
 rows.push({key,source:b.cell,category:def.label,title:titleItem?display(titleItem.value):def.label,fields:chosen});
 }
 const mode=/timeline|dates/.test(objective.toLowerCase())?"timeline":/compare|matrix/.test(objective.toLowerCase())?"compare":"stories";
 if(mode==="timeline")rows.sort((a,b)=>(a.fields.find(f=>f.date)?.text??"").localeCompare(b.fields.find(f=>f.date)?.text??""));
 return {objective,mode,rows,revisions:snapshots.map(s=>({cell:s.cellId,revision:s.projection!.lastSeq})),evidenceHash:await sha256Hex(canonicalJson({modelHash:checked.modelHash,rows,objective,mode})),partial:checked.partial};
}
export async function verifyScene(spec:ExperienceViewSpec,snapshots:MountedCellSnapshot[],scene:Scene){
 const reproduced=await composeScene(spec,snapshots,scene.objective);
 if(canonicalJson(reproduced)!==canonicalJson(scene))throw Error("Scene differs from reproduced state or semantics");
 return reproduced;
}
export function presentScene(root:HTMLElement,scene:Scene){
 root.replaceChildren();
 const expected:string[]=[];
 function add(parent:HTMLElement,tag:string,text:string){const el=document.createElement(tag);el.textContent=text;el.dataset.claim=String(expected.length);expected.push(text);parent.append(el);return el}
 add(root,"h2",scene.rows.length+" matching records");
 const area=document.createElement(scene.mode==="compare"?"table":scene.mode==="timeline"?"ol":"section");root.append(area);
 for(const row of scene.rows){
 const node=document.createElement(scene.mode==="compare"?"tr":scene.mode==="timeline"?"li":"article");area.append(node);
 const head=scene.mode==="compare"?"td":"h3";add(node,head,row.title);add(node,scene.mode==="compare"?"td":"small",row.category+" · "+row.source);
 for(const f of row.fields)add(node,scene.mode==="compare"?"td":"p",f.label+": "+f.text);
 }
 const actual=Array.from(root.querySelectorAll("[data-claim]")).map(e=>e.textContent);
 if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error("Presentation check failed");
 return expected.length;
}
