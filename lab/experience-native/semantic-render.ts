import type {Scene} from "./semantic";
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
