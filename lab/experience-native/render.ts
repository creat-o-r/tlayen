import type {discover} from "./discover";
type Proposal=ReturnType<typeof discover>[number];
export type Renderer=(root:HTMLElement,proposals:readonly Proposal[],submit:(proposal:Proposal,payload:Record<string,unknown>)=>void)=>void;
export const evidenceRenderer:Renderer=(root,proposals)=>{const pre=document.createElement("pre");pre.textContent=JSON.stringify(proposals,null,2);root.replaceChildren(pre)};
export const formRenderer:Renderer=(root,proposals,submit)=>{
 root.replaceChildren();
 for(const proposal of proposals){
 const form=document.createElement("form");
 const title=document.createElement("h3");title.textContent=proposal.label;form.append(title);
 const controls=new Map<string,HTMLInputElement>();
 for(const field of proposal.fields){
 const label=document.createElement("label");label.textContent=field.name+" ";
 const input=document.createElement("input");
 input.type=["number","integer","currency"].includes(field.type)?"number":field.type==="boolean"?"checkbox":"text";
 if(input.type==="number")input.step=field.type==="integer"?"1":"any";
 label.append(input);form.append(label,document.createElement("br"));controls.set(field.name,input);
 }
 const button=document.createElement("button");button.textContent="Propose action";form.append(button);
 form.onsubmit=e=>{e.preventDefault();const payload=Object.fromEntries([...controls].map(([name,input])=>[name,input.type==="checkbox"?input.checked:input.type==="number"?input.valueAsNumber:input.value]));submit(proposal,payload)};
 root.append(form);
 }
};
// Renderer emits proposals only. Caller must implement authoritative validation and dispatch.
