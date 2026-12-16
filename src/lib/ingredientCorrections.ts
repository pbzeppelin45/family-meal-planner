import type {Recipe} from "./recipes";
import {ingredientKey,inspectIngredientAmount,isQualitativeAmount,parseIngredientAmount} from "./shopping";

export type IngredientOccurrence={
 slot:number;ingredientIndex:number;recipeName:string;
 ingredientName:string;amount:string;warnings:string[];
};
export function findIngredientOccurrences(recipes:(Recipe|null)[],key:string):IngredientOccurrence[]{
 return recipes.flatMap((recipe,slot)=>recipe?
  recipe.ingredients.flatMap((ingredient,ingredientIndex)=>
   ingredientKey(ingredient.name)===key?[{
    slot,ingredientIndex,recipeName:recipe.name,ingredientName:ingredient.name,
    amount:ingredient.amount,warnings:inspectIngredientAmount(ingredient.amount,ingredient.name)
   }]:[]):[]);
}
export function correctedIngredientRecipe(recipe:Recipe,index:number,amount:string):Recipe{
 if(index<0||index>=recipe.ingredients.length)throw new Error("Ingredient no longer exists.");
 const clean=amount.trim().replace(/\s+/g," ");
 if(!clean||clean.length>120)throw new Error("Enter a quantity of up to 120 characters.");
 const parsed=parseIngredientAmount(clean);
 if(!isQualitativeAmount(clean)&&(!parsed||parsed.kind==="unknown"))throw new Error("Use a numeric quantity with a recognized unit, such as '3 tbsp' or '2 each'.");
 const warnings=inspectIngredientAmount(clean,recipe.ingredients[index].name);
 if(warnings.length)throw new Error(warnings[0]);
 const ingredients=recipe.ingredients.map((item,i)=>i===index?{...item,amount:clean}:item);
 // Once the displayed amount is explicitly edited, it becomes the new source
 // of truth. Do not reuse old scalingBase because it would undo the correction.
 const {scalingBase:unused,scaleWarnings:unusedWarnings,...rest}=recipe;
 void unused;void unusedWarnings;
 return {...rest,ingredients};
}
export function applyIngredientCorrection(recipes:Recipe[],slot:number,index:number,amount:string):Recipe[]{
 const recipe=recipes[slot];
 if(!recipe)throw new Error("Meal slot not found.");
 return recipes.map((r,i)=>i===slot?correctedIngredientRecipe(r,index,amount):r);
}
