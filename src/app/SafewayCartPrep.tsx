"use client";
import {useEffect,useMemo,useState} from "react";
import type {GroceryItem} from "../lib/shopping";
import {buildCartCandidates,cartRequest,type CartCandidate} from "../lib/cartPrep";
import {getFamilySupabaseClient} from "./FamilyCloudSync";
import SafewayMatchesImport from "./SafewayMatchesImport";

type Prepared=CartCandidate&{selected:boolean};
export type SharedPreference={
 household_id:string;ingredient_key:string;search_phrase:string;product_name:string|null;
 product_id:string|null;package_size:string|null;store_id:string;
 approved_at:string|null;approved_by:string|null;updated_at:string
};
const localKey="family-meal-planner-safeway-product-phrases-v1";
function localPreferences():Record<string,string>{
 try{
  const data=JSON.parse(localStorage.getItem(localKey)??"{}") as Record<string,unknown>;
  return Object.fromEntries(Object.entries(data).filter(([key,value])=>
   key.length<=150&&typeof value==="string"&&value.length>0&&value.length<=150)) as Record<string,string>;
 }catch{return {};}
}
const productIsApproved=(p:SharedPreference)=>!!p.product_id&&!!p.product_name&&!!p.approved_at;
export default function SafewayCartPrep({items,onCopy,householdId}:{
 items:GroceryItem[];onCopy:(value:string)=>void;householdId:string
}){
 const proposed=useMemo(()=>buildCartCandidates(items),[items]);
 const [rows,setRows]=useState<Prepared[]>([]);
 const [show,setShow]=useState(false);
 const [status,setStatus]=useState("");
 const [local,setLocal]=useState<Record<string,string>>({});
 const [shared,setShared]=useState<Record<string,SharedPreference>>({});
 const [loading,setLoading]=useState(false);
 const [importRevision,setImportRevision]=useState(0);
 const [busyKey,setBusyKey]=useState("");
 const [editingProduct,setEditingProduct]=useState("");
 const [productName,setProductName]=useState("");
 const [productId,setProductId]=useState("");
 const [packageSize,setPackageSize]=useState("");
 const [confirmed,setConfirmed]=useState(false);
 const client=getFamilySupabaseClient();
 useEffect(()=>{setLocal(localPreferences());},[]);
 useEffect(()=>{
  setShared({});
  setRows([]); // Prevent preferences from one household leaking into another.
  setEditingProduct("");setStatus("");
  if(!client||!householdId)return;
  let live=true;
  const refresh=async()=>{
   const {data,error}=await client.from("family_safeway_preferences")
    .select("household_id,ingredient_key,search_phrase,product_name,product_id,package_size,store_id,approved_at,approved_by,updated_at")
    .eq("household_id",householdId);
   if(!live)return;
   if(error){setStatus("Shared Safeway preferences could not be loaded: "+error.message);return;}
   setShared(Object.fromEntries((data??[]).map(p=>[p.ingredient_key,p as SharedPreference])));
  };
  setLoading(true);void refresh().finally(()=>{if(live)setLoading(false);});
  const channel=client.channel("safeway-preferences-"+householdId)
   .on("postgres_changes",{event:"*",schema:"public",table:"family_safeway_preferences",
    filter:"household_id=eq."+householdId},()=>{void refresh();}).subscribe();
  const poll=setInterval(()=>{void refresh();},30000);
  return ()=>{live=false;clearInterval(poll);void client.removeChannel(channel);};
 },[client,householdId,importRevision]);
 useEffect(()=>{
  setRows(previous=>{
   const old=new Map(previous.map(p=>[p.key,p]));
   return proposed.map(p=>{
    const saved=shared[p.key];
    const candidateQuery=saved?.search_phrase??local[p.key]??p.query;
    const prior=old.get(p.key);
    return prior&&prior.required===p.required
     ?{...p,query:prior.query===p.query||prior.query===local[p.key]?
       candidateQuery:prior.query,quantity:prior.quantity,selected:prior.selected}
     :{...p,query:candidateQuery,selected:true};
   });
  });
 },[proposed,shared,local]);
 const selected=rows.filter(x=>x.selected);
 const uncertain=selected.filter(x=>x.needsReview).length;
 const change=(key:string,patch:Partial<Prepared>)=>
  setRows(previous=>previous.map(x=>x.key===key?{...x,...patch}:x));
 const withBusy=async(key:string,action:()=>Promise<void>)=>{
  setBusyKey(key);setStatus("");
  try{await action();}catch(e){setStatus(e instanceof Error?e.message:"Unable to save preference.");}
  finally{setBusyKey("");}
 };
 const saveLocal=(item:Prepared)=>{
  if(!item.query.trim()){setStatus("Enter a search phrase.");return;}
  const next={...local,[item.key]:item.query.trim()};
  try{localStorage.setItem(localKey,JSON.stringify(next));setLocal(next);
   setStatus("Search phrase saved to this browser only.");}
  catch{setStatus("Unable to save browser preference.");}
 };
 const saveSharedPhrase=(item:Prepared)=>void withBusy(item.key,async()=>{
  if(!client||!householdId)throw new Error("Sign in to a family workspace to share preferences.");
  if(!item.query.trim()||item.query.trim().length>150)throw new Error("Enter a search phrase of at most 150 characters.");
  const current=shared[item.key];
  // Changing a previously approved match's phrase must not silently reapprove a different product.
  const keepApproved=current&&current.search_phrase===item.query.trim()&&productIsApproved(current);
  if(keepApproved){setStatus("Already shared as an approved product. Nothing changed.");return;}
  const {data,error}=await client.from("family_safeway_preferences").upsert({
   household_id:householdId,ingredient_key:item.key,search_phrase:item.query.trim(),
   store_id:"1477",
   product_name:keepApproved?current.product_name:null,
   product_id:keepApproved?current.product_id:null,
   package_size:keepApproved?current.package_size:null,
   approved_at:keepApproved?current.approved_at:null,
   approved_by:keepApproved?current.approved_by:null,
   updated_at:new Date().toISOString()
  },{onConflict:"household_id,ingredient_key"}).select().single();
  if(error)throw error;
  setShared(prev=>({...prev,[item.key]:data as SharedPreference}));
  setStatus("Shared preference saved for your family."+(keepApproved?" Existing product approval preserved.":" Product remains unapproved."));
 });
 const approveProduct=(item:Prepared)=>void withBusy(item.key,async()=>{
  if(!client||!householdId)throw new Error("Sign in to a family workspace to approve products.");
  const name=productName.trim(),id=productId.trim(),pack=packageSize.trim();
  if(!confirmed)throw new Error("Confirm that you reviewed and approved this exact Safeway product.");
  if(!name||name.length>200||! /^[0-9]{5,30}$/.test(id))
   throw new Error("Enter the exact Safeway product name and numeric product ID.");
  if(pack.length>100)throw new Error("Package size is too long.");
  const {data:userData,error:authError}=await client.auth.getUser();
  if(authError||!userData.user)throw new Error("Sign in again to approve a shared product.");
  const timestamp=new Date().toISOString();
  const {data,error}=await client.from("family_safeway_preferences").upsert({
   household_id:householdId,ingredient_key:item.key,search_phrase:item.query.trim(),
   product_name:name,product_id:id,package_size:pack||null,store_id:"1477",
   approved_at:timestamp,approved_by:userData.user.id,updated_at:timestamp
  },{onConflict:"household_id,ingredient_key"}).select().single();
  if(error)throw error;
  setShared(prev=>({...prev,[item.key]:data as SharedPreference}));
  setEditingProduct("");setConfirmed(false);
  setStatus("Exact product match recorded for your household. Nothing was added to Safeway.");
 });
 const forgetShared=(item:Prepared)=>void withBusy(item.key,async()=>{
  if(!client||!householdId)throw new Error("Not signed in.");
  const {error}=await client.from("family_safeway_preferences").delete()
   .eq("household_id",householdId).eq("ingredient_key",item.key);
  if(error)throw error;
  setShared(prev=>{const next={...prev};delete next[item.key];return next;});
  setStatus("Shared search/product preference removed. Current cart remains unchanged.");
 });
 const exportJson=()=>{
  const blob=new Blob([JSON.stringify({
   schema:"family-meal-planner-cart-request-v2",storePreference:"Safeway #1477, Seattle WA",
   createdAt:new Date().toISOString(),
   items:selected.map(({selected:unused,...item})=>{
    void unused;
    const p=shared[item.key];
    return {...item,previouslyApprovedProduct:p&&productIsApproved(p)?{
     name:p.product_name,id:p.product_id,packageSize:p.package_size,store:p.store_id
    }:null};
   })
  },null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="safeway-cart-request.json";a.click();URL.revokeObjectURL(url);
 };
 const request=()=>{
  const enriched=selected.map(item=>{
   const approved=shared[item.key];
   if(!approved||!productIsApproved(approved)||approved.search_phrase!==item.query.trim())return item;
   return {...item,guidance:item.guidance+
    " Previously approved household product: "+approved.product_name+
    " (Safeway ID "+approved.product_id+", package "+(approved.package_size||"unrecorded")+
    ", store "+approved.store_id+"). Recheck availability, price, and quantity; approval to reuse a match does not authorize adding to cart."};
  });
  onCopy(cartRequest(enriched));
  setStatus("Cart request copied. Paste into ChatGPT to verify real Safeway products. No products added.");
 };
 return <section className="cart-prep">
  <div className="cart-prep-head"><div>
   <h3>Prepare Safeway cart</h3>
   <p>Review purchases, preserve your household's product choices, and explicitly approve exact matches.</p>
  </div><button className="secondary" onClick={()=>setShow(v=>!v)}>
   {show?"Hide cart preparation":"Review product quantities"}
  </button></div>
  {show&&<>
   <div className="cart-summary"><strong>{selected.length} ingredients selected</strong>
    <span>{uncertain} need quantity or package review</span>
   </div>
   {householdId?
    <p className="cart-pref-hint">{loading?"Loading shared preferences…":
     "Signed-in household: product preferences are available to both members. Changing a saved product requires new approval."}</p>:
    <p className="cart-pref-hint">Sign in under Family cloud sync to save preferences across family devices. Browser-only search phrases remain available.</p>}
   {householdId&&<SafewayMatchesImport householdId={householdId} client={client} currentItems={items}
    onSaved={()=>setImportRevision(n=>n+1)}/>}
   {rows.map(item=>{
    const pref=shared[item.key],approved=!!pref&&productIsApproved(pref);
    return <div className="cart-prep-row" key={item.key}>
     <label className="cart-prep-check">
      <input type="checkbox" checked={item.selected} onChange={e=>change(item.key,{selected:e.target.checked})}/>
      <span><strong>{item.name}</strong><small>Recipe requires: {item.required}</small>
       {approved&&<small className="cart-approved">Previously approved: {pref.product_name} · {pref.package_size||"size not recorded"} · store #{pref.store_id}</small>}
       {pref&&!approved&&<small className="cart-pref-hint">Shared search phrase — product not yet approved</small>}
      </span>
     </label>
     {item.selected&&<div className="cart-prep-fields">
      <label>Search phrase
       <input maxLength={150} value={item.query} onChange={e=>change(item.key,{query:e.target.value})}/>
      </label>
      <label>Packages / items
       <input type="number" min={1} max={100} step={1} value={item.quantity}
        onChange={e=>change(item.key,{quantity:Math.max(1,Math.min(100,Math.floor(Number(e.target.value)||1)))})}/>
      </label>
      <small className={item.needsReview?"cart-needs-review":"cart-suggested"}>{item.guidance}</small>
      <div className="cart-memory-actions">
       <button className="secondary" onClick={()=>saveLocal(item)}>Remember on this device</button>
       {householdId&&<button className="secondary" disabled={!!busyKey}
        onClick={()=>saveSharedPhrase(item)}>Share search phrase</button>}
       {householdId&&<button className="secondary" disabled={!!busyKey}
        onClick={()=>{
         const p=shared[item.key];setEditingProduct(editingProduct===item.key?"":item.key);
         setProductName(p?.product_name??"");setProductId(p?.product_id??"");
         setPackageSize(p?.package_size??"");setConfirmed(false);
        }}>Record approved product</button>}
       {householdId&&pref&&<button className="secondary" disabled={!!busyKey}
        onClick={()=>forgetShared(item)}>Remove shared preference</button>}
      </div>
      {editingProduct===item.key&&<div className="cart-product-editor">
       <strong>Record an exact product you have already approved</strong>
       <p>Use the exact Safeway name and numeric product ID from your product review. This records your choice for future shopping lists; it cannot verify a catalog item or add anything to a cart.</p>
       <label>Safeway product name<input maxLength={200} value={productName}
        onChange={e=>setProductName(e.target.value)} placeholder="Exact product name"/></label>
       <label>Numeric Safeway product ID<input value={productId}
        onChange={e=>setProductId(e.target.value)} placeholder="e.g. 960044829"/></label>
       <label>Package size<input maxLength={100} value={packageSize}
        onChange={e=>setPackageSize(e.target.value)} placeholder="e.g. 15 fl oz"/></label>
       <label className="cart-confirm"><input type="checkbox" checked={confirmed}
        onChange={e=>setConfirmed(e.target.checked)}/>
        I reviewed and approve this exact Safeway product for future reference.</label>
       <div className="cart-memory-actions">
        <button disabled={!!busyKey||!confirmed} onClick={()=>approveProduct(item)}>Save approved match</button>
        <button className="secondary" onClick={()=>setEditingProduct("")}>Cancel</button>
       </div>
      </div>}
     </div>}
    </div>;
   })}
   <div className="cart-prep-actions">
    <button disabled={!selected.length||selected.some(x=>!x.query.trim())}
     onClick={request}>Copy Safeway cart request</button>
    <button className="secondary" disabled={!selected.length} onClick={exportJson}>Download cart request</button>
   </div>
   {status&&<p className="notice" role="status">{status}</p>}
   <p className="cart-prep-footnote">Previously approved product matches are suggestions for future orders, not standing cart authorization. The website does not search live Safeway stock or add items. Paste the request into ChatGPT to verify availability and approve any additions; checkout remains manual.</p>
  </>}
 </section>;
}
