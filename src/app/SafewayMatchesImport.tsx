"use client";
import {useMemo,useState} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";
import type {GroceryItem} from "../lib/shopping";
import {makeSafewayMatchesExample,makeSafewayMatchesInstructions,parseSafewayMatches,type SafewayImportedMatch} from "../lib/safewayMatches";

export default function SafewayMatchesImport({
 householdId,client,currentItems,onSaved
}:{
 householdId:string;client:SupabaseClient|null;currentItems:GroceryItem[];
 onSaved:(matches:SafewayImportedMatch[])=>void
}){
 const [open,setOpen]=useState(false);
 const [pasted,setPasted]=useState("");
 const [matches,setMatches]=useState<SafewayImportedMatch[]>([]);
 const [selected,setSelected]=useState<Record<string,boolean>>({});
 const [confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [feedback,setFeedback]=useState("");
 const inMenu=useMemo(()=>new Set(currentItems.map(item=>item.key)),[currentItems]);
 const active=matches.filter(m=>selected[m.ingredientKey]);
 const parse=()=>{
  try{
   const valid=parseSafewayMatches(pasted);
   setMatches(valid);
   setSelected(Object.fromEntries(valid.map(m=>[m.ingredientKey,inMenu.has(m.ingredientKey)])));
   setConfirmed(false);
   setFeedback("Reviewed "+valid.length+" candidate matches. Select the exact products you approve below.");
  }catch(e){
   setMatches([]);setSelected({});setConfirmed(false);
   setFeedback(e instanceof Error?e.message:"Unable to parse matches.");
  }
 };
 const save=async()=>{
  if(!client||!householdId){setFeedback("Sign in to a household before saving.");return;}
  if(!confirmed||!active.length){setFeedback("Select your reviewed matches and confirm your approval.");return;}
  setBusy(true);setFeedback("");
  try{
   const {data:auth,error:authError}=await client.auth.getUser();
   if(authError||!auth.user)throw new Error("Your session has expired. Please sign in again.");
   // A single multi-row upsert prevents needless per-product roundtrips;
   // each inserted row is still subject to Supabase membership RLS.
   const timestamp=new Date().toISOString();
   const rows=active.map(m=>({
    household_id:householdId,ingredient_key:m.ingredientKey,
    search_phrase:m.searchPhrase,product_name:m.productName,product_id:m.productId,
    package_size:m.packageSize,store_id:m.storeId,
    approved_at:timestamp,approved_by:auth.user.id,updated_at:timestamp
   }));
   const {data,error}=await client.from("family_safeway_preferences").upsert(rows,{
    onConflict:"household_id,ingredient_key"
   }).select();
   if(error)throw error;
   if(!data||data.length!==rows.length)throw new Error("Could not verify every saved match.");
   onSaved(active);
   setFeedback("Saved "+data.length+" approved matches to your shared household. No Safeway cart changes were made.");
   setMatches([]);setSelected({});setConfirmed(false);setPasted("");
  }catch(e){setFeedback(e instanceof Error?e.message:"Unable to save shared matches.");}
  finally{setBusy(false);}
 };
 return <div className="cart-import">
  <button className="secondary" type="button" onClick={()=>setOpen(v=>!v)}
   aria-expanded={open}>{open?"Hide bulk import":"Import approved Safeway matches from ChatGPT"}</button>
  {open&&<div className="cart-import-details">
   <h4>Remember multiple approved products</h4>
   <p>Copy the request below into your ChatGPT shopping conversation. Paste its returned JSON here, review each match, and confirm which to save to your family. This does not connect directly to the Safeway cart.</p>
   <div className="cart-memory-actions">
    <button className="secondary" onClick={async()=>{
     try{await navigator.clipboard.writeText(makeSafewayMatchesInstructions());setFeedback("Import request copied. Paste it into your Safeway ChatGPT conversation.");}
     catch{setFeedback("Clipboard unavailable; copy the instructions manually.");}
    }}>Copy ChatGPT export request</button>
    <button className="secondary" onClick={()=>{setPasted(makeSafewayMatchesExample());setMatches([]);setConfirmed(false);setFeedback("Example loaded for illustration only. Do not save it unless you verify the product.");}}>Show example</button>
   </div>
   <label>Paste Safeway matches JSON
    <textarea rows={8} value={pasted} onChange={e=>{setPasted(e.target.value);setMatches([]);setConfirmed(false);}}
     placeholder={'{"schema":"family-meal-planner-safeway-matches-v1","matches":[...]}'}/>
   </label>
   <button className="secondary" disabled={!pasted.trim()||busy} onClick={parse}>Review imported matches</button>
   {matches.length>0&&<div className="cart-import-rows">
    <strong>Choose exact products to remember</strong>
    {matches.map(m=><label key={m.ingredientKey} className="cart-import-match">
     <input type="checkbox" checked={!!selected[m.ingredientKey]} disabled={busy}
      onChange={e=>{setSelected(prev=>({...prev,[m.ingredientKey]:e.target.checked}));setConfirmed(false);}}/>
     <span><strong>{m.ingredientName}</strong> — {m.productName}
      <small>Safeway ID {m.productId} · {m.packageSize} · Store #{m.storeId}
       {!inMenu.has(m.ingredientKey)?" · Not in current Need list":""}</small>
      <small>Search: {m.searchPhrase}</small>
     </span>
    </label>)}
    <label className="cart-confirm"><input type="checkbox" checked={confirmed} disabled={busy}
     onChange={e=>setConfirmed(e.target.checked)}/>
     I reviewed these exact products and approve saving the selected matches as household preferences. This does not authorize future cart additions.</label>
    <button disabled={!confirmed||active.length===0||busy} onClick={()=>void save()}>
     {busy?"Saving shared matches…":"Save "+active.length+" selected matches to family"}</button>
   </div>}
   {feedback&&<p className="cart-pref-feedback" role="status">{feedback}</p>}
  </div>}
 </div>;
}
