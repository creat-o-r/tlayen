import type {buildNetwork,Lens} from "./relational";
export function renderNetwork(root:HTMLElement,network:Awaited<ReturnType<typeof buildNetwork>>,navigate:(lens:Lens)=>void){
 root.replaceChildren();
 const byKey=new Map(network.nodes.map(n=>[n.key,n]));
 const header=document.createElement("h2");header.textContent=network.lens.focus?"Connected to "+byKey.get(network.lens.focus)?.title:"Explore relationships";root.append(header);
 const summary=document.createElement("p");summary.textContent=network.nodes.length+" records · "+network.edges.length+" declared references";root.append(summary);
 if(network.lens.focus){const back=document.createElement("button");back.textContent="Back to matching records";back.onclick=()=>navigate({...network.lens,focus:undefined});root.append(back)}
 const grid=document.createElement("section");grid.className="relationship-grid";root.append(grid);
 const shown=network.lens.focus?network.nodes:network.nodes.filter(n=>network.roots.includes(n.key));
 for(const n of shown){const card=document.createElement("article");const title=document.createElement("button");title.className="record-link";title.textContent=n.title;title.onclick=()=>navigate({...network.lens,focus:n.key,depth:1});card.append(title);
 const category=document.createElement("small");category.textContent=n.label+" · "+n.cell;card.append(category);
 const list=document.createElement("ul");
 for(const e of network.edges.filter(e=>e.from===n.key||e.to===n.key)){const other=byKey.get(e.from===n.key?e.to:e.from)!;const li=document.createElement("li"),link=document.createElement("button");link.textContent=other.title;link.onclick=()=>navigate({...network.lens,focus:other.key,depth:1});li.append(document.createTextNode((e.to===n.key?"Referenced by: ":"")+e.label+" → "),link);list.append(li)}
 card.append(list);grid.append(card)}
}
