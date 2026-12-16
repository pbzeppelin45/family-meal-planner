const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const Module=require("node:module");
const ts=require("typescript");
const file=path.join(__dirname,"../src/lib/shopping.ts");
const js=ts.transpileModule(fs.readFileSync(file,"utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText;
const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(js,file);
const {combineQuantities,canonicalIngredientName,ingredientKey,inspectIngredientAmount,parseIngredientAmount,consolidateGroceries}=m.exports;
assert.equal(combineQuantities(["2 tbsp","¼ cup"]),"6 tbsp");
assert.equal(combineQuantities(["1 cup plus 2 tbsp","1 tbsp"]),"1 cup + 3 tbsp");
assert.equal(inspectIngredientAmount("to taste","Salt").length,0);
assert.equal(inspectIngredientAmount("as needed","Olive oil").length,0);
assert.equal(inspectIngredientAmount("1 cup plus 2 tbsp","Chicken stock").length,0);
assert.equal(combineQuantities(["1 cup","½ cup"]),"1 ½ cups");
assert.equal(combineQuantities(["1 lb","8 oz"]),"1.5 lb"); // unit formatting
assert.equal(combineQuantities(["1 ½ cups","2 tbsp"]),"26 tbsp");
assert.equal(combineQuantities(["3 tsp","1 tbsp"]),"2 tbsp");
assert.equal(combineQuantities(["2","3"]),"5");
assert.equal(combineQuantities(["¼ cup plus more for topping","2 tbsp"]),"2 tbsp + ¼ cup plus more for topping");
assert.equal(parseIngredientAmount("1 1/2 cups dry").amount,1.5);
assert.equal(parseIngredientAmount("¾ tsp").amount,.75);
assert.equal(parseIngredientAmount("13.5 fl oz").unit,"fl oz");
assert.equal(ingredientKey("Fresh ginger root"),ingredientKey("ginger"));
assert.notEqual(ingredientKey("ground ginger"),ingredientKey("ginger"));
assert.equal(canonicalIngredientName("mushrooms"),"Mushrooms");
assert.ok(inspectIngredientAmount("3","White miso paste").length);
assert.equal(inspectIngredientAmount("3","Eggs").length,0);
assert.ok(inspectIngredientAmount("¼ cup plus more for topping","Sliced almonds").length);
assert.ok(inspectIngredientAmount("2","Mirin").length);
const ingredient=(name,amount,pantry=false)=>({name,amount,pantry});
const recipe=(name,ingredients)=>({name,category:"Weeknight 1",description:"Test",time:20,servings:5,ingredients,steps:["cook"]});
const groceries=consolidateGroceries([
 recipe("First",[ingredient("Ginger","1 oz"),ingredient("Soy sauce","2 tbsp"),ingredient("White miso paste","3")]),
 recipe("Second",[ingredient("Fresh ginger root","2 oz"),ingredient("soy sauce","¼ cup"),ingredient("Ground ginger","1 tsp")])
]);
assert.equal(groceries.filter(x=>x.key==="fresh ginger").length,1);
assert.equal(groceries.find(x=>x.key==="fresh ginger").quantity,"3 oz");
assert.equal(groceries.find(x=>x.key==="soy sauce").quantity,"6 tbsp");
assert.equal(groceries.find(x=>x.key==="ground ginger").quantity,"1 tsp");
assert.ok(groceries.find(x=>x.key==="white miso paste").warnings.length);
console.log("Ingredient normalization tests passed");
