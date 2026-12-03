"use client";
import {useEffect,useMemo,useState} from "react";
import type {GroceryItem} from "../lib/shopping";
import {buildCartCandidates,cartRequest,type CartCandidate} from "../lib/cartPrep";

type Prepared=CartCandidate&{selected:boolean};
export default function SafewayCartPrep({items,onCopy}:{items:GroceryItem[];onCopy:(value:string)=>void}){
 const proposed=useMemo(()=>buildCartCandidates(items),[items]);
 const [rows,setRows]=useState<Prepared[]>([]);
 const [show,setShow]=useState(false);
 const [status,setStatus]=useState("");
 useEffect(()=>{
   // Preserve edits for unaffected ingredients when the Have/Need list changes.
   setRows(previous=>{
     const old=new Map(previous.map(x=>[x.key,x]));
     return proposed.map(p=>{
       const prior=old.get(p.key);
       return prior && prior.required===p.required
         ?{...p,query:prior.query,quantity:prior.quantity,selected:prior.selected}
         :{...p,selected:true};
     });
   });
 },[proposed]);
 const selected=rows.filter(x=>x.selected);
 const uncertain=selected.filter(x=>x.needsReview).length;
 const change=(key:string,patch:Partial<Prepared>)=>
   setRows(previous=>previous.map(x=>x.key===key?{...x,...patch}:x));
 const exportJson=()=>{
   const blob=new Blob([JSON.stringify({
     schema:"family-meal-planner-cart-request-v1",
     storePreference:"Safeway #1477, Seattle WA",
     createdAt:new Date().toISOString(),
     items:selected.map(({selected:unused,...item})=>{void unused;return item;})
   },null,2)],{type:"application/json"});
   const url=URL.createObjectURL(blob);
   const a=document.createElement("a");a.href=url;a.download="safeway-cart-request.json";
   a.click();URL.revokeObjectURL(url);
 };
 return <section className="cart-prep">
  <div className="cart-prep-head">
    <div>
      <h3>Prepare Safeway cart</h3>
      <p>Turn your needed ingredients into estimated purchase quantities. Review the suggestions before sending a request to ChatGPT.</p>
    </div>
    <button className="secondary" onClick={()=>setShow(v=>!v)}>
      {show?"Hide cart preparation":"Review product quantities"}
    </button>
  </div>
  {show&&<>
    <div className="cart-summary">
      <strong>{selected.length} ingredients selected</strong>
      <span>{uncertain} require package or weight review</span>
    </div>
    {rows.map(item=><div className="cart-prep-row" key={item.key}>
      <label className="cart-prep-check">
        <input type="checkbox" checked={item.selected}
          onChange={e=>change(item.key,{selected:e.target.checked})}/>
        <span><strong>{item.name}</strong><small>Recipe requires: {item.required}</small></span>
      </label>
      {item.selected&&<div className="cart-prep-fields">
        <label>Search phrase
          <input value={item.query} maxLength={150} onChange={e=>change(item.key,{query:e.target.value})}/>
        </label>
        <label>Packages / items
          <input type="number" min={1} max={100} step={1} value={item.quantity}
            onChange={e=>change(item.key,{quantity:Math.max(1,Math.min(100,Math.floor(Number(e.target.value)||1)))})}/>
        </label>
        <small className={item.needsReview?"cart-needs-review":"cart-suggested"}>
          {item.needsReview?"Review required: ":"Suggested: "}{item.guidance}
        </small>
      </div>}
    </div>)}
    <div className="cart-prep-actions">
      <button disabled={!selected.length||selected.some(x=>!x.query.trim())}
        onClick={()=>{onCopy(cartRequest(selected));setStatus("Cart request copied. Paste it into this ChatGPT conversation to search Safeway products and review matches.");}}>
        Copy Safeway cart request
      </button>
      <button className="secondary" disabled={!selected.length} onClick={exportJson}>
        Download cart request
      </button>
    </div>
    {status&&<p className="notice" role="status">{status}</p>}
    <p className="cart-prep-footnote">
      No Safeway products have been searched or added by this page. Prices and availability are not yet verified.
      Paste the copied request into ChatGPT to use your connected Safeway account; approve products before any cart additions.
    </p>
  </>}
 </section>;
}
