import {propose,evaluate,type Binding} from "./model";
import {canonicalJson,sha256Hex} from "../../src/kernel/identity";
import type {ExperienceViewSpec,MountedCellSnapshot} from "../../src/kernel/mount-graph";
export type Lens={format:"native-relations/v1";focus?:string;query:string;depth:0|1|2;categories:string[]};
export type Node={key:string;cell:string;entity:string;record:string;label:string;title:string;titleBinding?:Binding};
export type Edge={from:string;to:string;label:string;binding:Binding};
const key=(mount:string,entity:string,id:string)=>canonicalJson([mount,entity,id]);
export async function buildNetwork(spec:ExperienceViewSpec,snapshots:MountedCellSnapshot[],lens:Lens){
 if(lens.format!=="native-relations/v1"||typeof lens.query!=="string"||![0,1,2].includes(lens.depth)||!Array.isArray(lens.categories)||lens.categories.some(c=>typeof c!=="string"))throw Error("Unsupported lens");
 const checked=await evaluate(spec,snapshots,propose(spec,snapshots,"all"));
 const nodes=new Map<string,Node>(),edges:Edge[]=[];
 for(const {binding:b,value} of checked.evidence){
 const s=snapshots.find(s=>s.alias===b.mount),def=s?.schema?.entities[b.entity];if(!def||def.navHidden)continue;
 const k=key(b.mount,b.entity,b.record);
 if(!nodes.has(k))nodes.set(k,{key:k,cell:b.cell,entity:b.entity,record:b.record,label:def.label,title:def.label});
 if(b.field===def.titleField&&typeof value==="string"&&value){const n=nodes.get(k)!;n.title=value;n.titleBinding=b}
 }
 for(const {binding:b,value} of checked.evidence){
 const s=snapshots.find(s=>s.alias===b.mount),def=s?.schema?.entities[b.entity];
 const f=(def?.allFields??def?.fields??[]).find(f=>f.name===b.field);
 if(!f||f.type!=="ref"||!f.refEntity||typeof value!=="string")continue;
 const from=key(b.mount,b.entity,b.record),to=key(b.mount,f.refEntity,value);
 if(nodes.has(from)&&nodes.has(to))edges.push({from,to,label:f.label,binding:b});
 }
 const q=lens.query.toLowerCase().trim();
 const roots=[...nodes.values()].filter(n=>lens.focus?n.key===lens.focus:(!q||(n.title+" "+n.label).toLowerCase().includes(q))&&(!lens.categories.length||lens.categories.includes(n.entity)));
 if(lens.focus&&!roots.length)throw Error("Focused record unavailable");
 const included=new Set(roots.map(n=>n.key));
 for(let i=0;i<lens.depth;i++){const prior=new Set(included);for(const e of edges){if(prior.has(e.from))included.add(e.to);if(prior.has(e.to))included.add(e.from)}}
 const result={lens,roots:roots.map(n=>n.key),nodes:[...nodes.values()].filter(n=>included.has(n.key)).sort((a,b)=>a.key.localeCompare(b.key)),edges:edges.filter(e=>included.has(e.from)&&included.has(e.to)).sort((a,b)=>canonicalJson(a).localeCompare(canonicalJson(b))),revisions:snapshots.map(s=>({cell:s.cellId,revision:s.projection?.lastSeq})),partial:checked.partial};
 return {...result,commitment:await sha256Hex(canonicalJson(result))};
}
export async function verifyNetwork(spec:ExperienceViewSpec,snapshots:MountedCellSnapshot[],network:Awaited<ReturnType<typeof buildNetwork>>){
 const reproduced=await buildNetwork(spec,snapshots,network.lens);
 if(canonicalJson(reproduced)!==canonicalJson(network))throw Error("Network claims differ from state or reference semantics");
 return reproduced;
}
