/* Fast tests for deterministic cart-sizing heuristics; does not call Safeway. */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const Module=require("node:module");
const ts=require("typescript");
const filename=path.join(__dirname,"../src/lib/cartPrep.ts");
const compiled=ts.transpileModule(fs.readFileSync(filename,"utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText;
const m=new Module(filename,module);m.filename=filename;
m.paths=Module._nodeModulePaths(path.dirname(filename));m._compile(compiled,filename);
const {cartCandidate,cartRequest}=m.exports;
const ingredient=(name,quantity)=>({key:name.toLowerCase(),name,quantity,amounts:[quantity],
  pantry:false,section:"Other",usedIn:["Dinner"]});
let item=cartCandidate(ingredient("Chicken broth","5 cups"));
assert.equal(item.quantity,2);
assert.match(item.query,/32 fl oz/);
item=cartCandidate(ingredient("Eggs","13"));
assert.equal(item.quantity,2);
item=cartCandidate(ingredient("Orzo","17 oz"));
assert.equal(item.quantity,2);
item=cartCandidate(ingredient("Coconut milk","27 fl oz"));
assert.equal(item.quantity,2);
item=cartCandidate(ingredient("Ground turkey","1.5 lb"));
assert.equal(item.quantity,1);
assert.equal(item.needsReview,true);
item=cartCandidate(ingredient("Olive oil","to taste"));
assert.equal(item.needsReview,true);
const message=cartRequest([cartCandidate(ingredient("Eggs","3"))]);
assert.match(message,/Search and compare/);
assert.match(message,/before adding/);
assert.match(message,/Do not place an order/);
console.log("Cart preparation tests passed");
