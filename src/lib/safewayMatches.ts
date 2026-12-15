import {ingredientKey} from "./shopping";

/**
 * Explicitly-reviewed Safeway catalog matches exported from a ChatGPT shopping
 * conversation. This is a data interchange format, NOT proof of approval.
 */
export type SafewayImportedMatch={
 ingredientKey:string; ingredientName:string; searchPhrase:string;
 productName:string; productId:string; packageSize:string; storeId:string;
};
export const MATCH_FORMAT="family-meal-planner-safeway-matches-v1";
type Input=Record<string,unknown>;
const nonEmpty=(value:unknown,max:number)=>typeof value==="string"&&value.trim().length>0&&value.trim().length<=max;
const str=(v:unknown)=>String(v??"").trim();
export function parseSafewayMatches(raw:string):SafewayImportedMatch[]{
 if(raw.length>50000)throw new Error("Import too large (maximum 50 KB).");
 let data:unknown;
 try{data=JSON.parse(raw);}catch{throw new Error("Paste valid JSON in the supported Safeway matches format.");}
 if(!data||Array.isArray(data)||typeof data!=="object")throw new Error("Expected a JSON object.");
 const obj=data as Input;
 if(obj.schema!==MATCH_FORMAT)throw new Error("Unsupported match format. Copy the exact Safeway matches JSON from ChatGPT.");
 if(!Array.isArray(obj.matches)||obj.matches.length===0||obj.matches.length>50)
  throw new Error("Include 1–50 matched products.");
 const seen=new Set<string>();
 return obj.matches.map((value:unknown,index:number)=>{
  if(!value||Array.isArray(value)||typeof value!=="object")throw new Error("Invalid match at row "+(index+1)+".");
  const row=value as Input;
  if(!nonEmpty(row.ingredient,150)||!nonEmpty(row.searchPhrase,150)||!nonEmpty(row.productName,200)||
    !nonEmpty(row.productId,30)||!nonEmpty(row.packageSize,100))
   throw new Error("Missing or oversized ingredient, search phrase, name, ID, or package size at row "+(index+1)+".");
  const productId=str(row.productId);
  if(!/^\d{5,30}$/.test(productId))throw new Error("Invalid Safeway numeric product ID at row "+(index+1)+".");
  const storeId=str(row.storeId);
  if(storeId!=="1477")throw new Error("Row "+(index+1)+" has store "+(storeId||"missing")+". Only Safeway #1477 is supported here.");
  const ingredientName=str(row.ingredient);
  const key=ingredientKey(ingredientName);
  if(!key||seen.has(key))throw new Error("Duplicate or invalid ingredient at row "+(index+1)+".");
  seen.add(key);
  return {ingredientKey:key,ingredientName,searchPhrase:str(row.searchPhrase),
   productName:str(row.productName),productId,packageSize:str(row.packageSize),storeId};
 });
}
export function makeSafewayMatchesExample():string{
 return JSON.stringify({schema:MATCH_FORMAT,matches:[{
  ingredient:"Lime juice",searchPhrase:"Signature SELECT Lime Juice 15 Fl. Oz.",
  productName:"Signature SELECT Lime Juice - 15 Fl. Oz.",
  productId:"960044829",packageSize:"15 fl oz",storeId:"1477"
 }]},null,2);
}
export function makeSafewayMatchesInstructions():string{
 return [
  "Please produce a JSON code block of the exact Safeway product matches I explicitly approved in this conversation.",
  "Use the format "+MATCH_FORMAT+" with a matches array.",
  "Each match must have ingredient, searchPhrase, productName, productId, packageSize, storeId.",
  "Include only products with a confirmed numeric Safeway product ID, exact package size, store #1477, and my explicit prior approval.",
  "Exclude uncertain matches, other stores, unverified names or sizes, and any products not approved.",
  "Do not infer or fabricate fields. If details are unavailable, omit that item.",
  "This is only a data export to remember preferences. Do not change the Safeway cart or place an order."
 ].join("\n");
}
