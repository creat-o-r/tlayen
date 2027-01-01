// Runs in an opaque-origin frame. It may start a worker. It may not see the page that opened it.
onmessage = (e) => {
  if (e.data?.type !== "draw") return;
  const src = `${e.data.program}\n;onmessage=(e)=>{try{Promise.resolve(draw(e.data)).then(html=>postMessage({html:String(html)}), err=>postMessage({error:String(err&&err.message||err)}));}catch(err){postMessage({error:String(err&&err.message||err)})}}`;
  const worker = new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));
  const timer = setTimeout(() => { worker.terminate(); parent.postMessage({ error: "This experience stopped answering." }, "*"); }, 2000);
  worker.onmessage = (m) => { clearTimeout(timer); worker.terminate(); parent.postMessage(m.data, "*"); };
  worker.postMessage(e.data.view);
};
parent.postMessage({ ready: true }, "*");
