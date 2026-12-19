'use strict';
// Only the packaged model and runtime may be fetched by this worker.
const originalFetch=self.fetch.bind(self);
const permitted=['selfie.tflite','vision_wasm_internal.wasm'].map(file=>new URL(file,self.location).href);
self.fetch=(req,options)=>{
 const url=new URL(req.url||req,self.location).href;
 if(!permitted.includes(url)||(options?.method||req.method||'GET')!=='GET')throw Error('Offline inference only');
 return originalFetch(url,{credentials:'omit',redirect:'error'});
};
async function init(){
 const {ImageSegmenter}=await import('./vision_bundle.mjs');
 const asset=name=>new URL(name,self.location).href;
 const detector=await ImageSegmenter.createFromOptions({
  wasmLoaderPath:asset('vision_wasm_internal.js'),
  wasmBinaryPath:asset('vision_wasm_internal.wasm')
 },{
  baseOptions:{modelAssetPath:asset('selfie.tflite'),delegate:'CPU'},
  runningMode:'VIDEO',outputCategoryMask:false,outputConfidenceMasks:true
 });
 self.onmessage=({data:image})=>{
  try{
   detector.segmentForVideo(image,performance.now(),result=>{
    const masks=result.confidenceMasks;
    const person=masks[masks.length-1],p=person.getAsFloat32Array();
    const alpha=new Uint8Array(p.length);
    let solid=0;
    for(let i=0;i<p.length;i++){
     if(p[i]>.85)solid++;
     alpha[i]=Math.round(Math.max(0,Math.min(1,(p[i]-.06)*3.6))*255);
    }
    self.postMessage({alpha,w:person.width,h:person.height,coverage:solid/p.length},[alpha.buffer]);
   });
  }catch{self.postMessage({failed:true})}
  finally{image.close()}
 };
 self.postMessage({ready:true});
}
init().catch(()=>self.postMessage({failed:true}));
