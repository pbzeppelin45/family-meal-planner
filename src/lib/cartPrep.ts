import type {GroceryItem} from "./shopping";

export type CartCandidate={
  key:string; name:string; required:string; section:string; usedIn:string[];
  query:string; quantity:number; guidance:string; needsReview:boolean;
};
function amount(text:string):{n:number;unit:string}|null{
  const normalized=text.trim().toLowerCase().replace(/½/g,"1/2").replace(/¼/g,"1/4").replace(/¾/g,"3/4");
  const m=normalized.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)(?:\s+([a-z]+))?/);
  if(!m)return null;
  const frac=(s:string)=>s.includes("/")?s.split("/").reduce((a,b,i)=>i?Number(a)/Number(b):Number(b),0):Number(s);
  const parts=m[1].split(/\s+/);
  const n=parts.reduce((a,b)=>a+frac(b),0);
  if(!Number.isFinite(n)||n<=0)return null;
  return {n,unit:m[2]??"count"};
}
const servingsPerCarton=4; // 32 fl oz carton / 8 fl oz per cup
function count(n:number,units:number){return Math.max(1,Math.ceil((n-1e-9)/units));}
/**
 * Produce sensible purchase suggestions, not verified catalog matches.
 * Exact package selection, price and availability require Safeway search.
 */
export function cartCandidate(item:GroceryItem):CartCandidate{
 const name=item.name.trim(), lower=name.toLowerCase();
 const quantity=item.quantity;
 const parsed=amount(quantity);
 const base:CartCandidate={key:item.key,name,required:quantity,section:item.section,
   usedIn:[...item.usedIn],query:name,quantity:1,
   guidance:"Choose a product and package size at Safeway.",needsReview:true};
 if(!parsed)return base;
 const {n,unit}=parsed;
 const cup=["cup","cups"].includes(unit);
 const ounce=["oz","ounce","ounces"].includes(unit);
 const fluid=["fl"].includes(unit)||unit==="ml";
 const pieces=unit==="count"||["each","ea","whole"].includes(unit);
 const carton=/\b(?:chicken|beef|vegetable|bone)\s+(?:broth|stock)\b|\bbroth\b|\bstock\b/.test(lower);
 if(carton&&cup){
   return {...base,query:name+" 32 fl oz carton",quantity:count(n,servingsPerCarton),
     guidance:"Estimate: 32 fl oz cartons (4 cups each). Verify the product concentration.",needsReview:false};
 }
 if(/\beggs?\b/.test(lower)&&(pieces||["egg","eggs"].includes(unit))){
   return {...base,query:"large eggs 12 count",quantity:count(n,12),
     guidance:"Estimate: dozen-egg cartons. Check egg size.",needsReview:false};
 }
 if(/\b(?:pasta|spaghetti|penne|orzo|gnocchi)\b/.test(lower)&&ounce){
   return {...base,query:name+" 16 oz",quantity:count(n,16),
     guidance:"Estimate: 16 oz packages; confirm pack size.",needsReview:false};
 }
 if(/\b(?:coconut milk)\b/.test(lower)&&(fluid||ounce)){
   const flOz=unit==="ml"?n/29.5735:n;
   return {...base,query:"coconut milk canned 13.5 fl oz",quantity:count(flOz,13.5),
     guidance:"Estimate: 13.5 fl oz cans; confirm coconut milk, not coconut beverage.",needsReview:false};
 }
 if(/\b(?:crushed tomatoes|diced tomatoes)\b/.test(lower)&&ounce){
   return {...base,query:name+" 28 oz can",quantity:count(n,28),
     guidance:"Estimate: 28 oz cans; verify the recipe's intended form.",needsReview:false};
 }
 if(/\b(?:milk)\b/.test(lower)&&cup){
   return {...base,query:name+" half gallon",quantity:count(n,8),
     guidance:"Estimate: half-gallon containers (8 cups). Check preferred type.",needsReview:false};
 }
 if(/\b(?:olive oil|vegetable oil|canola oil|vinegar|soy sauce|vanilla|seasoning|cinnamon|salt|pepper|paprika|cumin)\b/.test(lower)){
   return {...base,query:name,quantity:1,
     guidance:"Likely one bottle or jar. Check required quantity against product size.",needsReview:true};
 }
 if(["lb","lbs","pound","pounds"].includes(unit)){
   return {...base,query:name,quantity:1,
     guidance:"Weight required: "+quantity+". Search by cut/form and check weight before adding.",needsReview:true};
 }
 if(pieces&&/\b(?:lemon|lime|onion|apple|banana|carrot|pepper|tomato|potato)\b/.test(lower)){
   return {...base,query:name,quantity:Math.ceil(n),
     guidance:"Estimate: each-count produce; verify sold individually versus bags.",needsReview:true};
 }
 return base;
}
export function buildCartCandidates(items:GroceryItem[]):CartCandidate[]{
 return items.map(cartCandidate);
}
export function cartRequest(items:CartCandidate[]):string{
 const lines=items.map(x=>"- "+x.name+" — need "+x.required+
   "; search for \""+x.query+"\"; proposed purchase "+x.quantity+
   " package(s)/item(s)"+(x.needsReview?"; REVIEW package/weight":"")+
   "; "+x.guidance);
 return [
   "Please help me prepare my Family Meal Planner grocery cart using my connected Safeway account.",
   "Preferred store: Safeway #1477 (Ballard, Seattle), if available on my connected account; otherwise identify the store selected.",
   "Search and compare matching products first, with attention to sizes, units, prices, stock, and duplicate ingredients.",
   "Show choices or ask for my explicit approval before adding products. Do not place an order or check out.",
   "If I approve additions, batch the approved product phrases through the Safeway cart tool. Keep unresolved items separate.",
   "",
   ...lines
 ].join("\n");
}
