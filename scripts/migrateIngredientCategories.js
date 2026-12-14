/**
 * One-time migration for #167034: turn the free-text `Ingredient.category`
 * into IngredientCategory records and set `Ingredient.categoryId`.
 *
 * - Names that differ only in case/spacing ("Fruit", "fruit ") become ONE
 *   category per language.
 * - Different words are never merged; similar-looking names (e.g. a typo:
 *   "gronte" vs "Groenten") are only REPORTED for an admin to decide.
 * - Idempotent: ingredients that already have a categoryId are skipped.
 *
 * Dry-run by default (prints the plan, mutates nothing).
 * Apply for real:   node scripts/migrateIngredientCategories.js --apply
 */
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const { Ingredient } = require("../models/RecipeModels/ingredientModel");
const {
  IngredientCategory,
  normalizeCategoryName,
} = require("../models/RecipeModels/ingredientCategoryModel");

const APPLY = process.argv.includes("--apply");

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[a.length][b.length];
}

// Display name for a group: the most used spelling, preferring one that
// starts with a capital letter on ties.
function pickDisplayName(spellings) {
  return Object.entries(spellings).sort((x, y) => {
    if (y[1] !== x[1]) return y[1] - x[1];
    const cap = (s) => (s[0] === s[0].toUpperCase() ? 1 : 0);
    return cap(y[0]) - cap(x[0]);
  })[0][0];
}

(async () => {
  await connectDB();
  console.log(APPLY ? "== APPLY ==" : "== DRY RUN (use --apply to write) ==");

  const ingredients = await Ingredient.find({
    categoryId: null,
    category: { $nin: [null, ""] },
  }).select("name language category");

  // language -> normalizedName -> { spellings: {text: count}, ids: [] }
  const groups = {};
  for (const ing of ingredients) {
    const norm = normalizeCategoryName(ing.category);
    if (!norm) continue;
    const lang = ing.language || "english";
    groups[lang] = groups[lang] || {};
    const g = (groups[lang][norm] = groups[lang][norm] || { spellings: {}, ids: [] });
    const text = String(ing.category).trim().replace(/\s+/g, " ");
    g.spellings[text] = (g.spellings[text] || 0) + 1;
    g.ids.push(ing._id);
  }

  let created = 0;
  let reused = 0;
  let linked = 0;
  for (const [lang, byNorm] of Object.entries(groups)) {
    for (const [norm, g] of Object.entries(byNorm)) {
      let cat = await IngredientCategory.findOne({ normalizedName: norm, language: lang });
      const displayName = cat ? cat.name : pickDisplayName(g.spellings);
      const merged = Object.keys(g.spellings);
      console.log(
        `${lang}: "${displayName}" ← ${merged.map((s) => `"${s}"×${g.spellings[s]}`).join(", ")}` +
          (cat ? " (existing category)" : " (new category)")
      );
      if (!APPLY) continue;
      if (!cat) {
        cat = await IngredientCategory.create({ name: displayName, language: lang });
        created++;
      } else {
        reused++;
      }
      const r = await Ingredient.updateMany(
        { _id: { $in: g.ids } },
        { $set: { categoryId: cat._id, category: cat.name } }
      );
      linked += r.nModified || r.modifiedCount || 0;
    }
  }

  // Similar names in the same language — for an admin to review, never merged here.
  const all = APPLY
    ? await IngredientCategory.find({}).select("name normalizedName language").lean()
    : Object.entries(groups).flatMap(([language, byNorm]) =>
        Object.keys(byNorm).map((n) => ({ name: pickDisplayName(byNorm[n].spellings), normalizedName: n, language }))
      );
  const review = [];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      if (a.language !== b.language) continue;
      const d = levenshtein(a.normalizedName, b.normalizedName);
      const prefix = a.normalizedName.slice(0, 4) === b.normalizedName.slice(0, 4);
      if (d <= 3 || (prefix && d <= 4)) review.push(`${a.language}: "${a.name}" vs "${b.name}"`);
    }
  }

  console.log(
    APPLY
      ? `\nCreated ${created} categories, reused ${reused}, linked ${linked} ingredients.`
      : `\n${ingredients.length} ingredients with a category text would be linked.`
  );
  if (review.length) {
    console.log("\nPossible duplicates to review in the admin (NOT merged):");
    review.forEach((r) => console.log("  - " + r));
  }
  await mongoose.disconnect();
})().catch(async (e) => {
  console.error(e);
  await mongoose.disconnect();
  process.exit(1);
});
