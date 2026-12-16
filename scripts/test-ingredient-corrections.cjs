const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const ts=require("typescript");
require.extensions[".ts"]=(m,filename)=>{
 const js=ts.transpileModule(fs.readFileSync(filename,"utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
 }).outputText;
 m._compile(js,filename);
};
const {correctedIngredientRecipe,findIngredientOccurrences}=require("../src/lib/ingredientCorrections.ts");
const {consolidateGroceries}=require("../src/lib/shopping.ts");
const recipe={name:"Miso salmon",category:"Weeknight 1",description:"Test",
 time:30,servings:5,ingredients:[
 {name:"White miso paste",amount:"3"},
 {name:"Soy sauce",amount:"2 tbsp"}
 ],steps:["Mix ingredients","Cook fish"]};
const other={...recipe,name:"Pork bowls",ingredients:[
 {name:"White miso paste",amount:"1 tbsp"},
 {name:"Soy sauce",amount:"¼ cup"}
]};
const found=findIngredientOccurrences([recipe,other],"white miso paste");
assert.equal(found.length,2);
assert.equal(found[0].slot,0);
assert.equal(found[1].slot,1);
assert.equal(found[0].warnings.length,1);
let corrected=correctedIngredientRecipe(recipe,0,"3 tbsp");
assert.equal(corrected.ingredients[0].amount,"3 tbsp");
assert.equal(recipe.ingredients[0].amount,"3");
const combined=consolidateGroceries([corrected,other]);
assert.equal(combined.find(x=>x.key==="white miso paste").quantity,"¼ cup");
assert.equal(combined.find(x=>x.key==="white miso paste").warnings.length,0);
assert.equal(combined.find(x=>x.key==="soy sauce").quantity,"6 tbsp");
assert.throws(()=>correctedIngredientRecipe(recipe,0,"3"),/Number without a unit/);
assert.throws(()=>correctedIngredientRecipe(recipe,0,"sometimes"),/numeric quantity/);
assert.throws(()=>correctedIngredientRecipe(recipe,0,"1 cup plus more"),/numeric quantity/);
const scaled={...recipe,servings:5,scalingBase:{servings:4,ingredients:[{name:"White miso paste",amount:"2 tbsp"}]}};
corrected=correctedIngredientRecipe(scaled,0,"3 tbsp");
assert.equal(corrected.scalingBase,undefined);
assert.equal(corrected.ingredients[0].amount,"3 tbsp");
const condiment={...recipe,ingredients:[
 {name:"Salt and pepper",amount:"to taste"},
 {name:"Soy sauce or tamari",amount:"2-3 teaspoons"}
],scaleWarnings:[
 "Salt and pepper: Non-numeric amount; review for new serving size",
 "Soy sauce or tamari: Quantity range needs manual adjustment"
]};
const fixedCondiment=correctedIngredientRecipe(condiment,1,"3 teaspoons");
assert.equal(fixedCondiment.ingredients[1].amount,"3 teaspoons");
assert.equal(fixedCondiment.ingredients[0].amount,"to taste");
assert.deepEqual(
 consolidateGroceries([fixedCondiment]).find(x=>x.key==="soy sauce or tamari").warnings,[]);
const unchangedSeasoning=correctedIngredientRecipe(condiment,0,"to taste");
assert.equal(unchangedSeasoning.ingredients[0].amount,"to taste");
console.log("Ingredient correction tests passed");
