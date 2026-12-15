"use client";
import {useEffect,useState} from "react";
import type {Recipe} from "../lib/recipes";
import {findIngredientOccurrences} from "../lib/ingredientCorrections";
import {ingredientKey,inspectIngredientAmount} from "../lib/shopping";

const unitOptions=[
 ["","Choose a unit…"],["tsp","teaspoons (tsp)"],["tbsp","tablespoons (tbsp)"],
 ["cup","cups"],["fl oz","fluid ounces"],["oz","ounces (weight)"],["lb","pounds"],
 ["g","grams"],["ml","milliliters"],["each","individual items"],["cloves","cloves"],
 ["can","cans"],["package","packages"]
] as const;
function initialQuantity(text:string){
 const match=text.trim().match(/^(\d+(?:\.\d+)?(?:\s+\d+\/\d+)?|\d+\/\d+|[¼½¾⅓⅔⅛⅜⅝⅞])/);
 return match?.[0]??"";
}
function baseUnit(text:string){
 const unit=text.trim().replace(/^(\d+(?:\.\d+)?(?:\s+\d+\/\d+)?|\d+\/\d+|[¼½¾⅓⅔⅛⅜⅝⅞])\s*/,"").split(/\s+/)[0]?.toLowerCase()??"";
 if(["cups","cup"].includes(unit))return "cup";
 if(["teaspoons","teaspoon","tsp"].includes(unit))return "tsp";
 if(["tablespoons","tablespoon","tbsp"].includes(unit))return "tbsp";
 if(["oz","lb","g","ml","can","package","each","cloves","fl"].includes(unit))return unit==="fl"?"fl oz":unit;
 return "";
}
export default function IngredientCorrection({
 ingredientName,ingredientKeyValue,recipes,onSave
}:{
 ingredientName:string;ingredientKeyValue:string;recipes:(Recipe|null)[];
 onSave:(slot:number,ingredientIndex:number,newAmount:string)=>void;
}){
 const occurrences=findIngredientOccurrences(recipes,ingredientKeyValue);
 const [open,setOpen]=useState(false);
 const [target,setTarget]=useState(0);
 const [quantity,setQuantity]=useState("");
 const [unit,setUnit]=useState("");
 const [custom,setCustom]=useState("");
 const [error,setError]=useState("");
 const active=occurrences[Math.min(target,Math.max(0,occurrences.length-1))];
 useEffect(()=>{
  if(!active)return;
  setQuantity(initialQuantity(active.amount));
  setUnit(baseUnit(active.amount));
  setCustom(active.amount);
  setError("");
 },[active?.slot,active?.ingredientIndex,active?.amount]);
 if(!occurrences.length)return null;
 const unresolved=occurrences.filter(x=>x.warnings.length);
 const selected=active??occurrences[0];
 const save=()=>{
  const next=(unit?quantity.trim()+" "+unit:custom.trim()).trim();
  try{
   if(!next)throw new Error("Enter a quantity and a unit.");
   const warnings=inspectIngredientAmount(next,selected.ingredientName);
   if(warnings.length)throw new Error(warnings[0]);
   onSave(selected.slot,selected.ingredientIndex,next);
   setOpen(false);setError("");
  }catch(e){setError(e instanceof Error?e.message:"Unable to save ingredient.");}
 };
 return <div className="ingredient-fix">
  <button type="button" className="secondary ingredient-fix-trigger"
   onClick={()=>setOpen(v=>!v)} aria-expanded={open}>
    {open?"Close editor":unresolved.length?"Correct quantity":"Edit quantity"}
  </button>
  {open&&<div className="ingredient-fix-panel">
    <strong>Correct {ingredientName}</strong>
    <p className="ingredient-fix-explain">Change the quantity in its source recipe, not only this grocery row. The pantry and cart list will recalculate after you save.</p>
    <label>Recipe / occurrence
     <select value={target} onChange={e=>setTarget(Number(e.target.value))}>
      {occurrences.map((item,i)=><option key={item.slot+"-"+item.ingredientIndex} value={i}>
       {item.recipeName}: {item.amount}{item.warnings.length?" · Review":""}
      </option>)}
     </select>
    </label>
    <div className="ingredient-fix-fields">
      <label>Amount
       <input value={quantity} onChange={e=>setQuantity(e.target.value)}
        placeholder="e.g. 3 or 1/2"/>
      </label>
      <label>Unit
       <select value={unit} onChange={e=>setUnit(e.target.value)}>
        {unitOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}
       </select>
      </label>
    </div>
    <label>Or enter the full corrected quantity
     <input value={custom} onChange={e=>{setCustom(e.target.value);setUnit("");}}
      placeholder="e.g. 3 tbsp or 1/4 cup"/>
    </label>
    <small>Original: {selected.amount}. Check the published recipe if the imported unit is missing. No unit is inferred automatically.</small>
    {error&&<p role="alert" className="ingredient-warning">{error}</p>}
    <div className="ingredient-fix-buttons">
      <button type="button" onClick={save}>Save correction</button>
      <button type="button" className="secondary" onClick={()=>setOpen(false)}>Cancel</button>
    </div>
  </div>}
 </div>;
}
