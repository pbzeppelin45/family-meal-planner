const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const Module=require("node:module");
const ts=require("typescript");
require.extensions[".ts"]=(m,filename)=>{
 const js=ts.transpileModule(fs.readFileSync(filename,"utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
 }).outputText;
 m._compile(js,filename);
};
const {MATCH_FORMAT,parseSafewayMatches,makeSafewayMatchesInstructions,makeSafewayMatchesExample}
 =require("../src/lib/safewayMatches.ts");
const row=(ingredient,productId="960044829",storeId="1477")=>({
 ingredient,searchPhrase:"Signature SELECT Lime Juice 15 Fl. Oz.",
 productName:"Signature SELECT Lime Juice - 15 Fl. Oz.",
 productId,packageSize:"15 fl oz",storeId
});
const payload=matches=>JSON.stringify({schema:MATCH_FORMAT,matches});
const parsed=parseSafewayMatches(payload([row("Lime juice"),row("Ginger","184540027")]));
assert.equal(parsed.length,2);
assert.equal(parsed[0].ingredientKey,"lime juice");
assert.equal(parsed[1].ingredientKey,"fresh ginger");
assert.equal(parsed[1].productId,"184540027");
assert.deepEqual(parseSafewayMatches(makeSafewayMatchesExample()).map(x=>x.productId),["960044829"]);
assert.match(makeSafewayMatchesInstructions(),/explicitly approved/);
assert.match(makeSafewayMatchesInstructions(),/Do not change the Safeway cart/);
assert.throws(()=>parseSafewayMatches("not json"),/valid JSON/);
assert.throws(()=>parseSafewayMatches(JSON.stringify({matches:[row("Lime juice")]})),/Unsupported/);
assert.throws(()=>parseSafewayMatches(payload([row("lime juice"),row("fresh lime juice")])),/Duplicate/);
assert.throws(()=>parseSafewayMatches(payload([row("Lime juice","not-a-number")])),/numeric product ID/);
assert.throws(()=>parseSafewayMatches(payload([row("Lime juice","960044829","3132")])),/Only Safeway #1477/);
assert.throws(()=>parseSafewayMatches(payload([])),/1–50/);
assert.throws(()=>parseSafewayMatches(payload(Array.from({length:51},(_,i)=>row("Ingredient "+i,String(960000000+i))))),/1–50/);
assert.throws(()=>parseSafewayMatches(payload([({...row("Lime juice"),packageSize:""})])),/Missing/);
console.log("Safeway matches import tests passed");
