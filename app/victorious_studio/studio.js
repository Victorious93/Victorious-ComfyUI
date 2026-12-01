function buildGraph(s) {
  if (!s.checkpoint || !s.positive.trim()) throw new Error("Select a checkpoint and enter a prompt.");
  for (const [name,min,max,step] of [["width",256,1536,64],["height",256,1536,64],["steps",1,80,1],["batch",1,4,1],["cfg",1,20,.5],["seed",0,4294967295,1]]) {
    const value=s[name];
    if (!Number.isFinite(value)||value<min||value>max||(value-min)%step!==0) throw new Error("Invalid "+name);
  }
  if(s.lora && (!Number.isFinite(s.loraStrength)||s.loraStrength<0||s.loraStrength>2)) throw new Error("Invalid LoRA strength");
  const identity=s.referenceMode==="identity";
  if(identity && (!s.reference||!s.photomaker||s.mask||s.batch!==1))throw new Error("PhotoMaker requires one reference, one model, batch size 1 and no mask.");
  if(s.mask && !s.reference)throw new Error("Inpainting requires a reference image.");
  if(s.reference && !identity && (s.batch!==1||!Number.isFinite(s.denoise)||s.denoise<.05||s.denoise>1)) throw new Error("Reference mode requires batch size 1 and denoise between .05 and 1.");
  if(s.upscale && s.upscale!=="resize" && !s.upscale.startsWith("model:"))throw new Error("Invalid enhancement option.");
  const graph={
    "1":{class_type:"CheckpointLoaderSimple",inputs:{ckpt_name:s.checkpoint}},
    "2":{class_type:"CLIPTextEncode",inputs:{clip:["1",1],text:s.positive}},
    "3":{class_type:"CLIPTextEncode",inputs:{clip:["1",1],text:s.negative}},
    "4":{class_type:"EmptyLatentImage",inputs:{width:s.width,height:s.height,batch_size:s.batch}},
    "5":{class_type:"KSampler",inputs:{model:["1",0],positive:["2",0],negative:["3",0],latent_image:["4",0],seed:s.seed,steps:s.steps,cfg:s.cfg,sampler_name:"euler",scheduler:"normal",denoise:1}},
    "6":{class_type:"VAEDecode",inputs:{samples:["5",0],vae:["1",2]}},
    "7":{class_type:"SaveImage",inputs:{images:["6",0],filename_prefix:"Victorious-Studio"}}
  };
  if(s.lora){
    graph["8"]={class_type:"LoraLoader",inputs:{model:["1",0],clip:["1",1],lora_name:s.lora,strength_model:s.loraStrength,strength_clip:s.loraStrength}};
    graph["2"].inputs.clip=["8",1];
    graph["3"].inputs.clip=["8",1];
    graph["5"].inputs.model=["8",0];
  }
  if(s.reference)graph["9"]={class_type:"LoadImage",inputs:{image:s.reference}};
  if(identity){
    if(s.positive.length>180)throw new Error("Use a short PhotoMaker prompt (up to 180 characters including the character description).");
    const clip=graph["2"].inputs.clip;
    graph["12"]={class_type:"PhotoMakerLoader",inputs:{photomaker_model_name:s.photomaker}};
    graph["2"]={class_type:"PhotoMakerEncode",inputs:{photomaker:["12",0],image:["9",0],clip,text:"person photomaker "+s.positive}};
  }else if(s.reference){
    delete graph["4"];
    graph["10"]={class_type:"ImageScale",inputs:{image:["9",0],upscale_method:"lanczos",width:s.width,height:s.height,crop:"center"}};
    graph["11"]={class_type:"VAEEncode",inputs:{pixels:["10",0],vae:["1",2]}};
    graph["5"].inputs.latent_image=["11",0];
    graph["5"].inputs.denoise=s.denoise;
    if(s.mask){
      graph["13"]={class_type:"LoadImage",inputs:{image:s.mask}};
      graph["14"]={class_type:"ImageScale",inputs:{image:["13",0],upscale_method:"nearest-exact",width:s.width,height:s.height,crop:"center"}};
      graph["15"]={class_type:"ImageToMask",inputs:{image:["14",0],channel:"red"}};
      graph["11"]={class_type:"VAEEncodeForInpaint",inputs:{pixels:["10",0],vae:["1",2],mask:["15",0],grow_mask_by:6}};
      graph["16"]={class_type:"ImageCompositeMasked",inputs:{destination:["10",0],source:["6",0],mask:["15",0],x:0,y:0,resize_source:false}};
      graph["7"].inputs.images=["16",0];
    }
  }
  if(s.upscale){
    const image=graph["7"].inputs.images;
    if(s.upscale==="resize"){
      graph["17"]={class_type:"ImageScaleBy",inputs:{image,upscale_method:"lanczos",scale_by:2}};
    }else{
      graph["18"]={class_type:"UpscaleModelLoader",inputs:{model_name:s.upscale.slice(6)}};
      graph["17"]={class_type:"ImageUpscaleWithModel",inputs:{image,upscale_model:["18",0]}};
    }
    graph["7"].inputs.images=["17",0];
  }
  return graph;
}

function buildVideoGraph(s) {
  for(const name of ["unet","clip","vae","positive"]){
    if(typeof s[name]!=="string"||!s[name].trim())throw new Error("Missing "+name);
  }
  if(s.positive.length>4000||typeof s.negative!=="string"||s.negative.length>4000)throw new Error("Invalid video prompt");
  for(const [name,min,max,step] of [["width",256,832,32],["height",256,832,32],["length",9,81,4],["fps",8,24,1],["steps",1,40,1],["seed",0,4294967295,1]]){
    const v=s[name];
    if(!Number.isInteger(v)||v<min||v>max||(v-min)%step!==0)throw new Error("Invalid video "+name);
  }
  if(s.reference && typeof s.reference!=="string")throw new Error("Invalid starting image");
  if(s.width*s.height*s.length>832*480*49)throw new Error("Video exceeds Studio frame-pixel budget. Reduce resolution or frames.");
  const g={
    "1":{class_type:"UNETLoader",inputs:{unet_name:s.unet,weight_dtype:"default"}},
    "2":{class_type:"CLIPLoader",inputs:{clip_name:s.clip,type:"wan",device:"default"}},
    "3":{class_type:"VAELoader",inputs:{vae_name:s.vae}},
    "4":{class_type:"CLIPTextEncode",inputs:{clip:["2",0],text:s.positive}},
    "5":{class_type:"CLIPTextEncode",inputs:{clip:["2",0],text:s.negative}},
    "6":{class_type:"Wan22ImageToVideoLatent",inputs:{vae:["3",0],width:s.width,height:s.height,length:s.length,batch_size:1}},
    "7":{class_type:"ModelSamplingSD3",inputs:{model:["1",0],shift:8}},
    "8":{class_type:"KSampler",inputs:{model:["7",0],positive:["4",0],negative:["5",0],latent_image:["6",0],seed:s.seed,steps:s.steps,cfg:5,sampler_name:"uni_pc",scheduler:"simple",denoise:1}},
    "9":{class_type:"VAEDecode",inputs:{samples:["8",0],vae:["3",0]}},
    "10":{class_type:"SaveWEBM",inputs:{images:["9",0],filename_prefix:"Victorious-Video",codec:"vp9",fps:s.fps,crf:30}}
  };
  if(s.reference){
    g["11"]={class_type:"LoadImage",inputs:{image:s.reference}};
    g["6"].inputs.start_image=["11",0];
  }
  return g;
}

const byId = id => document.getElementById(id);
const form = byId("generate");
const checkpoint = byId("checkpoint");
const status = byId("status");
const submit = byId("submit");
const cancel = byId("cancel");
const refresh = byId("refresh");
let activeId = null;
let submitting = false;
let refreshing = false;
let timer;
let missing = 0;
let cancelling = false;

function syncControls() {
  submit.disabled = submitting || refreshing || activeId !== null || !checkpoint.value;
  refresh.disabled = refreshing || submitting;
  cancel.disabled = cancelling || activeId === null;
  byId("video-cancel").disabled=cancel.disabled;
  byId("video-submit").disabled=submitting || refreshing || videoLoading || activeId!==null || !videoReady || !["unet","clip","vae"].every(key=>byId("video-"+key).value);
}
function report(message) { status.textContent = message; }

async function api(path, options = {}) {
  const response = await fetch(path, {...options, cache:"no-store", signal:AbortSignal.timeout(15000)});
  if (!response.ok) {
    const data = await response.json().catch(()=>({}));
    const error = new Error(data.error?.message || (typeof data.error === "string" ? data.error : "HTTP "+response.status));
    error.status = response.status;
    if (data.node_errors && Object.keys(data.node_errors).length) error.message += "\n"+JSON.stringify(data.node_errors);
    throw error;
  }
  return response.json();
}
const post = (path, body) => api(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
const gib = bytes => Number.isFinite(bytes) ? (bytes/1073741824).toFixed(1)+" GiB" : "unknown";

async function refreshModels() {
  refreshing = true; syncControls();
  try {
    const info = await api("/object_info/CheckpointLoaderSimple");
    const names = info.CheckpointLoaderSimple.input.required.ckpt_name[0];
    if (!Array.isArray(names)) throw new Error("Unexpected checkpoint list");
    const selected = checkpoint.value;
    checkpoint.replaceChildren(new Option(names.length ? "Choose an installed checkpoint" : "No checkpoints installed",""));
    for (const name of names) checkpoint.add(new Option(name,name));
    if (names.includes(selected)) checkpoint.value=selected;
    if (!activeId) report(names.length ? "Ready. Choose a compatible checkpoint." : "Install a compatible checkpoint in ComfyUI’s configured models/checkpoints directory, then refresh.");
  } catch (error) {
    checkpoint.replaceChildren(new Option("Models unavailable",""));
    if (!activeId) report("Could not load checkpoints: "+error.message);
  } finally { refreshing = false; syncControls(); }
  try {
    const stats = await api("/system_stats");
    const device = stats.devices?.[0];
    showMemoryGuide(stats);
    byId("hardware").textContent = "System RAM: "+gib(stats.system?.ram_total)+(device ? " | "+device.name+(device.type==="cpu" ? "" : " | VRAM: "+gib(device.vram_total)) : "");
  } catch { byId("hardware").textContent = "Hardware information unavailable."; byId("memory-guide").textContent="Memory guidance unavailable."; }
}

function showImages(outputs) {
  const gallery = byId("gallery");
  gallery.replaceChildren();
  for (const output of Object.values(outputs || {})) {
    for (const image of output.images || []) {
      if (typeof image.filename !== "string" || image.type !== "output") continue;
      const url = "/view?"+new URLSearchParams({filename:image.filename,subfolder:image.subfolder || "",type:"output"});
      const link = document.createElement("a");
      link.href=url; link.target="_blank"; link.rel="noopener";
      if(/\.webm$/i.test(image.filename)){
        const video=document.createElement("video");
        video.src=url;video.controls=true;video.preload="metadata";
        video.setAttribute("aria-label","Generated video: "+image.filename);
        link.textContent="Open / save video";
        gallery.append(video,link);
      }else if(/\.(png|jpe?g|webp|gif)$/i.test(image.filename)){
        const preview=document.createElement("img");
        preview.src=url; preview.alt="Generated image: "+image.filename; preview.loading="lazy";
        link.append(preview); gallery.append(link);
      }else continue;
    }
  }
  return gallery.querySelectorAll("img,video").length;
}
function finish(message) {
  clearTimeout(timer); activeId=null; missing=0; report(message); syncControls();
}
function schedule() { clearTimeout(timer); if (activeId) timer=setTimeout(poll,2000); }
async function poll() {
  const id=activeId;
  if (!id) return;
  try {
    const job=await api("/api/jobs/"+encodeURIComponent(id));
    if(activeId!==id)return;
    missing=0;
    if(job.status==="completed"){
      const history=await api("/history/"+encodeURIComponent(id));
      if(activeId!==id)return;
      const count=showImages(history[id]?.outputs);
      finish(count ? "Completed. "+count+" media file(s) saved." : "Completed; no media previews found. Check ComfyUI output.");
    } else if(job.status==="failed" || job.status==="cancelled"){
      finish("Job "+job.status+". Check the advanced editor or server log for details.");
    } else {
      report("Job "+job.status+" — "+id);
    }
  } catch(error){
    if(activeId!==id)return;
    if(error.status===404 && ++missing>=3) finish("Job no longer in queue or history. It may have been cancelled or removed.");
    else report("Status unavailable; retrying without resubmitting. "+error.message);
  } finally { schedule(); }
}
form.addEventListener("submit",async event=>{
  event.preventDefault();
  if(submitting || activeId || refreshing)return;
  submitting=true; syncControls();
  try {
    const settings={checkpoint:checkpoint.value,positive:byId("positive").value,negative:byId("negative").value};
    for(const id of ["width","height","steps","cfg","batch"])settings[id]=byId(id).valueAsNumber;
    settings.seed=byId("seed").value==="" ? crypto.getRandomValues(new Uint32Array(1))[0] : byId("seed").valueAsNumber;
    const description=byId("character-description").value.trim();
    if(description)settings.positive=description+", "+settings.positive;
    settings.lora=byId("lora").value;
    settings.loraStrength=byId("lora-strength").valueAsNumber;
    settings.reference=byId("reference").value;
    settings.denoise=byId("denoise").valueAsNumber;
    if(settings.lora && !availableLoras.includes(settings.lora))throw new Error("Selected LoRA is unavailable; refresh models.");
    if(settings.reference && !availableReferences.includes(settings.reference))throw new Error("Selected reference is unavailable; refresh models.");
    settings.referenceMode=byId("reference-mode").value;
    settings.photomaker=byId("photomaker").value;
    settings.mask=byId("mask").value;
    settings.upscale=byId("upscale").value;
    if(settings.referenceMode==="identity" && (!photoCapabilities.identity || !photoModels.includes(settings.photomaker)))throw new Error("PhotoMaker nodes or selected weights unavailable.");
    if(settings.mask && (!photoCapabilities.inpaint || !availableReferences.includes(settings.mask)))throw new Error("Mask or inpainting nodes unavailable.");
    if(settings.upscale==="resize" && !photoCapabilities.resize)throw new Error("Resize node unavailable.");
    if(settings.upscale.startsWith("model:") && (!photoCapabilities.upscale || !upscaleModels.includes(settings.upscale.slice(6))))throw new Error("Upscale model or node unavailable.");
    const prompt=buildGraph(settings);
    byId("gallery").replaceChildren();
    report("Submitting…");
    const result=await post("/prompt",{prompt});
    if(typeof result.prompt_id!=="string")throw new Error("Server did not return a job ID");
    activeId=result.prompt_id; missing=0;
    report("Queued — "+activeId+" | seed "+settings.seed);
    schedule();
  } catch(error){ report("Submission not confirmed: "+error.message+"\nCheck the advanced queue before retrying if the connection was interrupted."); }
  finally{submitting=false;syncControls();}
});
cancel.addEventListener("click",async()=>{
  const id=activeId;
  if(!id || cancelling)return;
  cancelling=true;syncControls();
  try {
    const result=await post("/api/jobs/"+encodeURIComponent(id)+"/cancel",{});
    if(activeId===id)report(result.cancelled ? "Cancellation requested; waiting for server confirmation." : "Job may already be finished; checking status.");
  } catch(error){if(activeId===id)report("Cancellation not confirmed: "+error.message);}
  finally{cancelling=false;syncControls();}
});
refresh.addEventListener("click",()=>{refreshModels();refreshCharacterAssets();refreshPhotoAssets();refreshVideoAssets();});
checkpoint.addEventListener("change",syncControls);

const profileKey="victorious-studio.characters.v1";
const profileSelect=byId("character");
const characterStatus=byId("character-status");
const loraSelect=byId("lora");
const referenceSelect=byId("reference");
let profiles=[];
let availableLoras=[];
let availableReferences=[];
let assetsLoading=false;
let uploading=false;
let profileStorageOK=true;

function characterReport(message){characterStatus.textContent=message;}
function validProfile(p){
  return p && typeof p.id==="string" && typeof p.name==="string" && p.name.length>0 && p.name.length<=80 &&
    typeof p.description==="string" && p.description.length<=2000 && typeof p.lora==="string" &&
    typeof p.reference==="string" && Number.isFinite(p.strength) && p.strength>=0 && p.strength<=2 &&
    Number.isFinite(p.denoise) && p.denoise>=.05 && p.denoise<=1;
}
function renderProfiles(selected=""){
  profileSelect.replaceChildren(new Option("No saved profile",""));
  for(const p of profiles)profileSelect.add(new Option(p.name,p.id));
  profileSelect.value=selected;
}
function setAssetOptions(select, values, empty, selected=select.value){
  select.replaceChildren(new Option(empty,""));
  for(const value of values)select.add(new Option(value,value));
  if(selected && !values.includes(selected))select.add(new Option(selected+" (unavailable)",selected));
  select.value=selected;
}
function previewReference(){
  const image=byId("reference-preview");
  const name=referenceSelect.value;
  image.hidden=!name || !availableReferences.includes(name);
  if(image.hidden)image.removeAttribute("src");
  else image.src="/view?"+new URLSearchParams({filename:name,type:"input"});
}
function updateReference(){
  previewReference();
  if(referenceSelect.value)byId("batch").value="1";
}
function storeProfiles(next){
  if(!profileStorageOK)throw new Error("Profile storage is unavailable or invalid; existing data was not overwritten.");
  localStorage.setItem(profileKey,JSON.stringify(next));
  profiles=next;
}
try{
  const raw=localStorage.getItem(profileKey);
  if(raw!==null){
    const value=JSON.parse(raw);
    if(!Array.isArray(value)||value.length>100||!value.every(validProfile))throw new Error("Invalid profile storage");
    profiles=value;
  }
}catch(error){profileStorageOK=false;characterReport("Saved profiles unavailable: "+error.message);}
renderProfiles();
profileSelect.addEventListener("change",()=>{
  const p=profiles.find(item=>item.id===profileSelect.value);
  byId("character-name").value=p?.name||"";
  byId("character-description").value=p?.description||"";
  byId("lora-strength").value=p?.strength??.8;
  byId("denoise").value=p?.denoise??.45;
  setAssetOptions(loraSelect,availableLoras,"No LoRA",p?.lora||"");
  setAssetOptions(referenceSelect,availableReferences,"No reference",p?.reference||"");
  byId("mask").value="";
  byId("reference-mode").value="edit";
  updateReference();
});
byId("save-character").addEventListener("click",()=>{
  try{
    const name=byId("character-name").value.trim();
    const selected=profileSelect.value;
    const id=selected||Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,"0")).join("");
    const p={id,name,description:byId("character-description").value.trim(),lora:loraSelect.value,reference:referenceSelect.value,strength:byId("lora-strength").valueAsNumber,denoise:byId("denoise").valueAsNumber};
    if(!validProfile(p))throw new Error("Enter a name and valid character settings.");
    if(!selected && profiles.length>=100)throw new Error("Profile limit reached (100).");
    storeProfiles([...profiles.filter(item=>item.id!==id),p]);
    renderProfiles(id);characterReport("Profile saved in this browser.");
  }catch(error){characterReport("Could not save: "+error.message);}
});
byId("delete-character").addEventListener("click",()=>{
  const id=profileSelect.value;
  if(!id)return;
  if(!confirm("Delete this character profile? Uploaded reference files will remain on the server."))return;
  try{
    storeProfiles(profiles.filter(p=>p.id!==id));
    renderProfiles();profileSelect.dispatchEvent(new Event("change"));characterReport("Profile deleted.");
  }catch(error){characterReport("Could not delete: "+error.message);}
});
referenceSelect.addEventListener("change",updateReference);

async function refreshCharacterAssets(){
  if(assetsLoading)return;
  assetsLoading=true;
  const results=await Promise.allSettled([api("/object_info/LoraLoader"),api("/object_info/LoadImage")]);
  const errors=[];
  try{
    const names=results[0].value?.LoraLoader?.input?.required?.lora_name?.[0];
    if(!Array.isArray(names))throw new Error("LoRA list unavailable");
    availableLoras=names.filter(n=>typeof n==="string");
  }catch(error){availableLoras=[];errors.push(error.message);}
  try{
    const names=results[1].value?.LoadImage?.input?.required?.image?.[0];
    if(!Array.isArray(names))throw new Error("Reference list unavailable");
    availableReferences=names.filter(n=>typeof n==="string");
  }catch(error){availableReferences=[];errors.push(error.message);}
  setAssetOptions(loraSelect,availableLoras,"No LoRA");
  setAssetOptions(referenceSelect,availableReferences,"No reference");
  previewReference();
  setAssetOptions(byId("mask"),availableReferences,"No mask");
  setAssetOptions(byId("video-reference"),availableReferences,"Text-to-video only");
  assetsLoading=false;
  if(errors.length)characterReport(errors.join(". "));
}
byId("upload-reference").addEventListener("click",async()=>{
  if(uploading)return;
  const file=byId("reference-file").files[0];
  if(!file||!["image/png","image/jpeg"].includes(file.type)||file.size>10*1024*1024||!file.size){
    characterReport("Choose a PNG or JPEG file up to 10 MiB.");return;
  }
  uploading=true;byId("upload-reference").disabled=true;
  try{
    const bitmap=await createImageBitmap(file);
    try{
      if(bitmap.width*bitmap.height>24000000)throw new Error("Reference exceeds 24 megapixels.");
      const ratio=Math.min(1,2048/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(bitmap.width*ratio));
      canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
      canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      if(!blob||blob.size>10*1024*1024)throw new Error("Converted image exceeds upload limit.");
      const name="victorious-ref-"+Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,"0")).join("")+".png";
      const data=new FormData();
      data.append("image",blob,name);data.append("type","input");
      const result=await api("/upload/image",{method:"POST",body:data});
      if(result.type!=="input"||result.subfolder||typeof result.name!=="string")throw new Error("Unexpected upload response.");
      availableReferences=[...new Set([...availableReferences,result.name])];
      setAssetOptions(referenceSelect,availableReferences,"No reference",result.name);
      setAssetOptions(byId("video-reference"),availableReferences,"Text-to-video only");
      updateReference();byId("reference-file").value="";
      characterReport("Reference uploaded. Save the profile to remember this selection.");
    }finally{bitmap.close();}
  }catch(error){characterReport("Upload not confirmed: "+error.message);}
  finally{uploading=false;byId("upload-reference").disabled=false;}
});

let photoModels=[];
let upscaleModels=[];
let photoCapabilities={};
let photoLoading=false;
async function refreshPhotoAssets(){
  if(photoLoading)return;
  photoLoading=true;
  const names=["PhotoMakerLoader","PhotoMakerEncode","UpscaleModelLoader","ImageUpscaleWithModel","ImageScaleBy","VAEEncodeForInpaint","ImageToMask","ImageCompositeMasked"];
  const results=await Promise.allSettled(names.map(name=>api("/object_info/"+name)));
  const info=Object.fromEntries(names.map((name,index)=>[name,results[index].value?.[name]]));
  const pm=info.PhotoMakerLoader?.input?.required?.photomaker_model_name?.[0];
  const up=info.UpscaleModelLoader?.input?.required?.model_name?.[0];
  photoModels=Array.isArray(pm)?pm.filter(n=>typeof n==="string"):[];
  upscaleModels=Array.isArray(up)?up.filter(n=>typeof n==="string"):[];
  photoCapabilities={identity:!!(info.PhotoMakerLoader&&info.PhotoMakerEncode),upscale:!!(info.UpscaleModelLoader&&info.ImageUpscaleWithModel),resize:!!info.ImageScaleBy,inpaint:!!(info.VAEEncodeForInpaint&&info.ImageToMask&&info.ImageCompositeMasked)};
  setAssetOptions(byId("photomaker"),photoModels,"Select installed PhotoMaker model");
  const select=byId("upscale"), selected=select.value;
  select.replaceChildren(new Option("No enhancement",""));
  if(photoCapabilities.resize)select.add(new Option("2× Lanczos resize (not AI)","resize"));
  if(photoCapabilities.upscale)for(const name of upscaleModels)select.add(new Option("AI: "+name,"model:"+name));
  if(selected && !Array.from(select.options).some(o=>o.value===selected))select.add(new Option(selected+" (unavailable)",selected));
  select.value=selected;
  byId("photo-status").textContent=[
    photoCapabilities.identity&&photoModels.length?"PhotoMaker weights found (compatibility unverified)":"PhotoMaker unavailable or no weights installed",
    photoCapabilities.inpaint?"Inpainting nodes found":"Inpainting nodes unavailable",
    photoCapabilities.upscale&&upscaleModels.length?upscaleModels.length+" upscale model(s) found":"No AI upscale models available"
  ].join(" · ");
  photoLoading=false;
}
let videoReady=false;
let videoLoading=false;
let videoAssets={unet:[],clip:[],vae:[]};
const videoSpec={
  unet:["UNETLoader","unet_name","wan2.2_ti2v_5B_fp16.safetensors"],
  clip:["CLIPLoader","clip_name","umt5_xxl_fp8_e4m3fn_scaled.safetensors"],
  vae:["VAELoader","vae_name","wan2.2_vae.safetensors"]
};
async function refreshVideoAssets(){
  if(videoLoading)return;
  videoLoading=true;videoReady=false;syncControls();
  const status=byId("video-status");
  try{
    const names=["UNETLoader","CLIPLoader","VAELoader","CLIPTextEncode","Wan22ImageToVideoLatent","ModelSamplingSD3","KSampler","VAEDecode","SaveWEBM","LoadImage"];
    const responses=await Promise.all(names.map(n=>api("/object_info/"+n)));
    const info=Object.fromEntries(names.map((n,i)=>[n,responses[i][n]]));
    const missingNodes=names.filter(n=>!info[n]);
    for(const [key,[node,field,filename]] of Object.entries(videoSpec)){
      const values=info[node]?.input?.required?.[field]?.[0];
      videoAssets[key]=Array.isArray(values)?values.filter(v=>typeof v==="string" && v.split(/[\\/]/).pop()===filename):[];
      const select=byId("video-"+key);
      setAssetOptions(select,videoAssets[key],"Missing "+filename,"");
      if(videoAssets[key].length===1)select.value=videoAssets[key][0];
    }
    const missingModels=Object.keys(videoSpec).filter(key=>!videoAssets[key].length).map(key=>videoSpec[key][2]);
    videoReady=!missingNodes.length&&!missingModels.length;
    status.textContent=videoReady?"Required nodes and expected model filenames found. Runtime compatibility not verified.":["Missing nodes: "+(missingNodes.join(", ")||"none"),"Missing models: "+(missingModels.join(", ")||"none")].join(" · ");
  }catch(error){status.textContent="Video availability check failed: "+error.message;}
  finally{videoLoading=false;syncControls();}
}
function updateVideoDuration(){
  const length=byId("video-length").valueAsNumber,fps=byId("video-fps").valueAsNumber;
  byId("video-duration").textContent=Number.isFinite(length)&&fps>0?"Approximate duration: "+(length/fps).toFixed(2)+" seconds.":"";
}
for(const key of ["length","fps"])byId("video-"+key).addEventListener("input",updateVideoDuration);
for(const key of ["unet","clip","vae"])byId("video-"+key).addEventListener("change",syncControls);
byId("video-cancel").addEventListener("click",()=>cancel.click());
byId("video-generate").addEventListener("submit",async event=>{
  event.preventDefault();
  if(submitting||activeId||refreshing||videoLoading||!videoReady)return;
  submitting=true;syncControls();
  try{
    const settings={};
    for(const key of ["unet","clip","vae","reference","positive","negative"])settings[key]=byId("video-"+key).value;
    for(const key of ["unet","clip","vae"])if(!videoAssets[key].includes(settings[key]))throw new Error("Video model unavailable; refresh models.");
    if(settings.reference&&!availableReferences.includes(settings.reference))throw new Error("Starting image unavailable.");
    for(const key of ["width","height","length","fps","steps"])settings[key]=byId("video-"+key).valueAsNumber;
    settings.seed=byId("video-seed").value===""?crypto.getRandomValues(new Uint32Array(1))[0]:byId("video-seed").valueAsNumber;
    const prompt=buildVideoGraph(settings);
    byId("gallery").replaceChildren();
    report("Submitting video…");
    const result=await post("/prompt",{prompt});
    if(typeof result.prompt_id!=="string")throw new Error("Server did not return a job ID");
    activeId=result.prompt_id;missing=0;
    report("Video queued — "+activeId+" | seed "+settings.seed);
    schedule();
  }catch(error){report("Video submission not confirmed: "+error.message+"\nCheck the advanced queue before retrying if the connection was interrupted.");}
  finally{submitting=false;syncControls();}
});
let modelInventory=null;
const inventoryCategory=byId("inventory-category");
const inventoryFilter=byId("inventory-filter");
const inventoryRefresh=byId("inventory-refresh");
function showMemoryGuide(stats){
  const ram=stats.system?.ram_total, free=stats.system?.ram_free;
  const gpu=stats.devices?.find(d=>d.type!=="cpu");
  const vram=gpu?.vram_total;
  const notes=["Available system RAM: "+gib(free)+(gpu?" · Available device memory: "+gib(gpu.vram_free):" · No accelerator reported.")];
  if(Number.isFinite(ram)&&ram<16*1073741824)notes.push("Very limited system RAM. Start with small image workflows and batch 1; video may not fit.");
  else if(Number.isFinite(ram)&&ram<32*1073741824)notes.push("Start with single-image jobs; larger video and model offload may exhaust RAM.");
  else notes.push("Start with modest workloads; increase settings after measuring actual peak memory.");
  if(Number.isFinite(vram)&&vram<8*1073741824)notes.push("Limited accelerator memory; try smaller models or supported offloading.");
  notes.push("Weight file sizes are not runtime memory requirements. No model fit is guaranteed.");
  byId("memory-guide").textContent=notes.join(" ");
}
function inventoryElement(tag,text,parent){
  const el=document.createElement(tag);
  el.textContent=text;parent.append(el);return el;
}
function renderInventory(){
  const host=byId("inventory-results");host.replaceChildren();
  const group=modelInventory?.categories?.find(c=>c.name===inventoryCategory.value);
  if(!group)return;
  const filter=inventoryFilter.value.trim().toLowerCase();
  if(group.partial)inventoryElement("p","Additional configured roots omitted by inventory limit.",host);
  if(!group.roots.length)inventoryElement("p","No configured roots for this category.",host);
  for(const root of group.roots){
    inventoryElement("h3","Storage root "+root.index,host);
    if(!root.available){
      inventoryElement("p","Directory missing or inaccessible. Check its configuration or external drive.",host);continue;
    }
    inventoryElement("p","Free: "+gib(root.free_bytes)+" / "+gib(root.total_bytes),host);
    const matches=root.models.filter(m=>m.name.toLowerCase().includes(filter));
    inventoryElement("p",matches.length+" matching files of "+root.models.length+" inventoried"+(root.partial?" (partial scan).":"."),host);
    if(root.errors)inventoryElement("p",root.errors+" filesystem entries could not be read.",host);
    const list=document.createElement("ul");host.append(list);
    for(const model of matches)inventoryElement("li",model.name+" — "+gib(model.bytes),list);
  }
}
async function refreshInventory(){
  inventoryRefresh.disabled=true;
  const status=byId("inventory-status");
  status.textContent="Scanning configured model roots…";
  try{
    const data=await api("/victorious-studio/model-inventory");
    if(!Array.isArray(data.categories))throw new Error("Unexpected inventory response");
    modelInventory=data;
    const selected=inventoryCategory.value;
    inventoryCategory.replaceChildren(new Option("Choose a category",""));
    for(const group of data.categories)inventoryCategory.add(new Option(group.name,group.name));
    inventoryCategory.value=data.categories.some(c=>c.name===selected)?selected:(data.categories[0]?.name||"");
    status.textContent="Inventory snapshot (cached up to 30 seconds). Symlinked entries and large directories may be omitted.";
    renderInventory();
  }catch(error){
    modelInventory=null;renderInventory();status.textContent="Inventory unavailable: "+error.message;
  }finally{inventoryRefresh.disabled=false;}
}
inventoryCategory.addEventListener("change",renderInventory);
inventoryFilter.addEventListener("input",renderInventory);
inventoryRefresh.addEventListener("click",refreshInventory);
updateVideoDuration();
refreshModels();
refreshCharacterAssets();
refreshPhotoAssets();
refreshVideoAssets();
