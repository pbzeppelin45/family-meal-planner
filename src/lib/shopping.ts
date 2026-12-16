import type {Recipe} from "./recipes";

export type GrocerySection="Produce"|"Meat & seafood"|"Dairy & eggs"|"Bakery & bread"|
 "Frozen"|"Canned & jarred"|"Dry goods & grains"|"Spices, oils & condiments"|"Other";
export type GroceryItem={
 key:string;name:string;amounts:string[];quantity:string;pantry:boolean;
 section:GrocerySection;usedIn:string[];warnings?:string[];
};
export const sectionOrder:GrocerySection[]=[
 "Produce","Meat & seafood","Dairy & eggs","Bakery & bread",
 "Frozen","Canned & jarred","Dry goods & grains","Spices, oils & condiments","Other"
];

const aliases:Record<string,string>={
 "bell pepper":"Bell peppers","bell peppers":"Bell peppers","green bell peppers":"Green bell peppers",
 "green bell pepper":"Green bell peppers","red bell peppers":"Red bell peppers",
 "red bell pepper":"Red bell peppers",
 "mushroom":"Mushrooms","mushrooms":"Mushrooms","fresh mushrooms":"Mushrooms",
 "cremini mushrooms":"Cremini mushrooms","baby bella mushrooms":"Cremini mushrooms",
 "garlic cloves":"Garlic","garlic clove":"Garlic","fresh garlic":"Garlic",
 "ginger root":"Fresh ginger","fresh ginger root":"Fresh ginger","fresh ginger":"Fresh ginger","ginger":"Fresh ginger",
 "egg":"Eggs","eggs":"Eggs","large eggs":"Eggs",
 "lime juice":"Lime juice","fresh lime juice":"Lime juice","bottled lime juice":"Lime juice",
 "olive oil":"Olive oil","extra virgin olive oil":"Extra virgin olive oil",
 "soy sauce":"Soy sauce","regular soy sauce":"Soy sauce",
 "white miso paste":"White miso paste","shiro miso":"White miso paste"
};
function collapsed(name:string){return name.toLowerCase().trim().replace(/[(),]/g," ").replace(/\s+/g," ");}
export function canonicalIngredientName(name:string):string{
 const cleaned=collapsed(name);
 return aliases[cleaned]??name.trim().replace(/\s+/g," ");
}
export function ingredientKey(name:string):string{
 return canonicalIngredientName(name).toLowerCase().trim().replace(/\s+/g," ");
}

export function grocerySection(name:string):GrocerySection{
 const n=ingredientKey(name);
 if(/frozen|ice cream/.test(n))return "Frozen";
 if(/chicken|turkey|beef|pork|sausage|bacon|salmon|shrimp|fish|cod|steak/.test(n))return "Meat & seafood";
 if(/milk|cream|yogurt|cheese|parmesan|butter|eggs|feta|mozzarella/.test(n))return "Dairy & eggs";
 if(/bread|bagel|tortilla|pita|rolls|bun|croissant/.test(n))return "Bakery & bread";
 if(/canned|crushed tomatoes|tomato paste|coconut milk|beans|broth|stock|jarred/.test(n))return "Canned & jarred";
 if(/garlic|onion|ginger|pepper|potato|carrot|cucumber|lettuce|spinach|broccoli|green bean|mushroom|banana|apple|lemon|lime|tomato|berries|avocado|celery|kale|zucchini|shallot|parsley|cilantro|basil/.test(n)&&!n.includes("juice"))return "Produce";
 if(/cinnamon|seasoning|vanilla|oil|vinegar|honey|maple syrup|salt|peppercorn|cumin|paprika|turmeric|oregano|thyme|chili|sauce|mustard|mayonnaise|baking powder|baking soda|sugar|miso|mirin|sake|juice/.test(n))return "Spices, oils & condiments";
 if(/rice|orzo|gnocchi|pasta|noodle|oat|polenta|cornmeal|flour|quinoa|lentil|couscous|barley/.test(n))return "Dry goods & grains";
 return "Other";
}

export type ParsedQuantity={amount:number;unit:string;detail:string;kind:"volume"|"weight"|"count"|"package"|"unknown"};
const unitNames:Record<string,string>={
 cup:"cup",cups:"cup",c:"cup",tbsp:"tbsp",tablespoon:"tbsp",tablespoons:"tbsp",
 tsp:"tsp",teaspoon:"tsp",teaspoons:"tsp",
 oz:"oz",ounce:"oz",ounces:"oz",lb:"lb",lbs:"lb",pound:"lb",pounds:"lb",
 g:"g",gram:"g",grams:"g",kg:"kg",ml:"ml",l:"l",
 clove:"clove",cloves:"clove",egg:"egg",eggs:"egg",each:"each",ea:"each",
 head:"head",heads:"head",can:"can",cans:"can",bunch:"bunch",bunches:"bunch",
 slice:"slice",slices:"slice",piece:"piece",pieces:"piece",
 fillet:"fillet",fillets:"fillet",package:"package",packages:"package",
 fl:"fl",pint:"pint",pints:"pint",quart:"quart",quarts:"quart"
};
const countUnits=new Set(["count","each","clove","egg","head","bunch","slice","piece","fillet"]);
const packageUnits=new Set(["can","package"]);
const volumeToTsp:Record<string,number>={tsp:1,tbsp:3,cup:48,"fl oz":6,ml:48/236.588,pint:96,quart:192};
const weightToOz:Record<string,number>={oz:1,lb:16,g:1/28.349523125,kg:1000/28.349523125};
const glyphs:Record<string,number>={"¼":.25,"½":.5,"¾":.75,"⅓":1/3,"⅔":2/3,"⅛":.125,"⅜":.375,"⅝":.625,"⅞":.875};
function numberPrefix(input:string):{amount:number;end:number}|null{
 const s=input.trimStart(),offset=input.length-s.length;
 const mixed=s.match(/^(\d+)\s+(\d+)\/(\d+)/);
 const unicode=s.match(/^(\d+)?\s*([¼½¾⅓⅔⅛⅜⅝⅞])/);
 const rational=s.match(/^(\d+)\/(\d+)/);
 const decimal=s.match(/^\d+(?:\.\d+)?/);
 if(mixed)return {amount:Number(mixed[1])+Number(mixed[2])/Number(mixed[3]),end:offset+mixed[0].length};
 if(unicode)return {amount:Number(unicode[1]??0)+glyphs[unicode[2]],end:offset+unicode[0].length};
 if(rational)return {amount:Number(rational[1])/Number(rational[2]),end:offset+rational[0].length};
 if(decimal)return {amount:Number(decimal[0]),end:offset+decimal[0].length};
 return null;
}
export function parseIngredientAmount(text:string):ParsedQuantity|null{
 const raw=text.trim(),num=numberPrefix(raw);
 if(!num||!Number.isFinite(num.amount)||num.amount<=0)return null;
 let tail=raw.slice(num.end).trim();
 // Ranges and multi-quantity descriptions are unsafe to combine.
 if(/^(?:-|–|—|to\b|or\b)/i.test(tail))return null;
 let unit="count",token=tail.match(/^([a-z]+)\b/i);
 if(token&&unitNames[token[1].toLowerCase()]){
  unit=unitNames[token[1].toLowerCase()];tail=tail.slice(token[0].length).trim();
  if(unit==="fl"&&/^oz\b/i.test(tail)){unit="fl oz";tail=tail.slice(2).trim();}
 }
 if(/^\s*(?:plus|and|\+)\b/i.test(tail))return null;
 if(/\b(?:plus|and)\s+(?:more|\d)|\+\s*\d/i.test(tail))return null;
 if(unit==="count" && /^\d|^×/.test(tail))return null;
 const kind:ParsedQuantity["kind"]=packageUnits.has(unit)?"package":
   countUnits.has(unit)?"count":volumeToTsp[unit]?"volume":weightToOz[unit]?"weight":"unknown";
 return {amount:num.amount,unit,detail:tail,kind};
}
function displayNumber(n:number,quarters=false):string{
 if(quarters && Math.abs(n*4-Math.round(n*4))<1e-7){
  const q=Math.round(n*4),whole=Math.floor(q/4),f=["","¼","½","¾"][q%4];
  return [whole?String(whole):"",f].filter(Boolean).join(" ")||"0";
 }
 return String(Math.round(n*100)/100);
}
function printQuantity(n:number,unit:string,detail=""):string{
 const word=unit==="count"?"":unit==="fl oz"?"fl oz":unit+(n>1&&["cup","clove","egg","head","bunch","can","package","pint","quart","slice","piece","fillet"].includes(unit)?"s":"");
 return [displayNumber(n,["cup","tbsp","tsp","pint","quart"].includes(unit)),word,detail].filter(Boolean).join(" ");
}
const close=(a:number,b:number)=>Math.abs(a-b)<1e-7;
function formatVolume(tsp:number):string{
 // Do not round recipe requirements during consolidation.
 if(close(tsp/48,Math.round(tsp/48*4)/4))return printQuantity(tsp/48,"cup");
 if(close(tsp/3,Math.round(tsp/3*4)/4))return printQuantity(tsp/3,"tbsp");
 return printQuantity(tsp,"tsp");
}
function formatWeight(oz:number):string{
 if(oz>=16&&close(oz/16,Math.round(oz/16*4)/4))return printQuantity(oz/16,"lb");
 return printQuantity(oz,"oz");
}
export function isQualitativeAmount(amount:string):boolean{
 return /^(?:to taste|as needed|to serve|for serving|for garnish|for topping|a drizzle|a splash|a pinch|pinch|some|optional|as desired)$/i.test(amount.trim());
}
function splitMeasuredAdditions(amount:string):string[]{
 const parts=amount.split(/\s+(?:plus|and)\s+|\s*\+\s*/i);
 return parts.length>1&&parts.every(p=>!!parseIngredientAmount(p)&&!!p.trim().match(/^[\d¼½¾⅓⅔⅛⅜⅝⅞]/))?parts:[amount];
}
export function inspectIngredientAmount(amount:string,name:string):string[]{
 const warnings:string[]=[];
 if(isQualitativeAmount(amount))return [];
 const parts=splitMeasuredAdditions(amount);
 if(parts.length>1)return parts.flatMap(part=>inspectIngredientAmount(part,name));
 const parsed=parseIngredientAmount(amount);
 if(!parsed)return ["Missing, compound, or ambiguous quantity; check the original recipe."];
 if(parsed.kind==="unknown")warnings.push("Unknown measurement unit.");
 if(parsed.kind==="count"&&parsed.unit==="count"&&
  !/\b(?:eggs?|bananas?|apples?|lemons?|limes?|onions?|carrots?|peppers?|tomatoes?|potatoes?|cucumbers?|avocados?|zucchini|chops?|fillets?|tortillas?|rolls?|buns?|stalks?)\b/i.test(name))
  warnings.push("Number without a unit; confirm cups, tablespoons, teaspoons, or each.");
 if(/\b(?:or|optional)\b/i.test(name+" "+parsed.detail))
  warnings.push("Alternative or optional ingredient; confirm what to buy.");
 if(parsed.detail && /^(?:dry|cooked)$/i.test(parsed.detail))return warnings;
 if(parsed.detail&&/^(?:can|cans|jar|jars|package|packages)\b/i.test(parsed.detail))
  warnings.push("Packaged quantity; verify exact container size.");
 return warnings;
}
/** Compatible ingredient amounts are combined across recipes with exact unit conversion. */
export function combineQuantities(amounts:string[]):string{
 const totals=new Map<string,{kind:ParsedQuantity["kind"];unit:string;detail:string;total:number}>();
 const other:string[]=[];
 for(const amount of amounts.flatMap(splitMeasuredAdditions)){
  if(isQualitativeAmount(amount)){other.push(amount);continue;}
  const p=parseIngredientAmount(amount);
  if(!p||p.kind==="unknown"){other.push(amount);continue;}
  const normalized=p.kind==="volume" ? p.amount*volumeToTsp[p.unit]:
    p.kind==="weight" ? p.amount*weightToOz[p.unit]:p.amount;
  const key=p.kind+"|"+(p.kind==="volume"||p.kind==="weight"?"":p.unit)+"|"+p.detail.toLowerCase();
  const current=totals.get(key);
  if(current)current.total+=normalized;
  else totals.set(key,{kind:p.kind,unit:p.unit,detail:p.detail,total:normalized});
 }
 const combined=[...totals.values()].map(row=>{
  if(row.kind==="volume")return formatVolume(row.total)+(row.detail?" "+row.detail:"");
  if(row.kind==="weight")return formatWeight(row.total)+(row.detail?" "+row.detail:"");
  return printQuantity(row.total,row.unit,row.detail);
 });
 return [...combined,...other].join(" + ");
}
export function consolidateGroceries(recipes:Recipe[]):GroceryItem[]{
 const map=new Map<string,GroceryItem>();
 for(const recipe of recipes)for(const ing of recipe.ingredients){
  const key=ingredientKey(ing.name);
  if(!key)continue;
  let row=map.get(key);
  if(!row){
   const name=canonicalIngredientName(ing.name);
   row={key,name,amounts:[],quantity:"",pantry:!!ing.pantry,
     section:grocerySection(name),usedIn:[],warnings:[]};
   map.set(key,row);
  }
  row.amounts.push(ing.amount);
  row.pantry=row.pantry&&!!ing.pantry;
  if(!row.usedIn.includes(recipe.name))row.usedIn.push(recipe.name);
  for(const warning of inspectIngredientAmount(ing.amount,ing.name)){
   if(!row.warnings?.includes(warning))row.warnings?.push(warning);
  }
 }
 return [...map.values()].map(row=>{
  const kinds=new Set(row.amounts.flatMap(splitMeasuredAdditions).map(x=>parseIngredientAmount(x)?.kind).filter(
    x=>x&&x!=="unknown"));
  if(kinds.size>1)row.warnings?.push("Incompatible measurement types; verify before purchasing.");
  return {...row,quantity:combineQuantities(row.amounts)};
 })
 .sort((a,b)=>sectionOrder.indexOf(a.section)-sectionOrder.indexOf(b.section)||a.name.localeCompare(b.name));
}
export function formatShoppingList(items:GroceryItem[]):string{
 return sectionOrder.flatMap(section=>{
  const rows=items.filter(x=>x.section===section);
  if(!rows.length)return [];
  return [section.toUpperCase(),...rows.map(x=>"- "+x.name+" — "+x.quantity+
    (x.warnings?.length?" [REVIEW: "+x.warnings.join("; ")+"]":"")),""];
 }).join("\n").trim();
}
