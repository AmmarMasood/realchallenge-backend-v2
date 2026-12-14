const mongoose = require("mongoose");
const { languages } = require("../../utils/language");

const ingredientSchema = mongoose.Schema(
  {
    name: {
      type: String,
    },
    language: {
      type: String,
      enum: languages,
    },
    // Supplements are their own item type (client 2026-05-16): they have
    // their own settings flow and must not be treated as ordinary items.
    itemType: {
      type: String,
      enum: ["ingredient", "supplement"],
      default: "ingredient",
    },
    // Pantry staples (salt, oil, pepper, …) are assumed to be on hand and
    // excluded from shopping-list aggregation by default.
    isPantryStaple: {
      type: Boolean,
      default: false,
    },
    // Category label, kept in step with `categoryId` (display only).
    // Was free text before #167034; grouping must use `categoryId`.
    category: {
      type: String,
      default: "",
    },
    // Stable category identity (#167034) — IngredientCategory, platform-wide.
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "IngredientCategory",
      default: null,
      index: true,
    },
    // Language group (#167034 point 3): Komkommer (nl) and Cucumber (en)
    // share one key, so they are the same physical ingredient. Each record
    // keeps its own _id, so recipes and shopping lists are unchanged; a new
    // language is just another record with the same key. Max one per language.
    translationKey: {
      type: String,
      default: null,
      index: true,
    },
    // Preferred unit for this item — used by the recipe form to default
    // the active quantity input (Tightening §F1 "if easy to implement").
    defaultUnit: {
      type: String,
      enum: ["g", "ml", "pieces", ""],
      default: "",
    },
    // Soft-delete lifecycle. Inactive items stay in the DB so existing
    // recipes referencing them don't break, but are hidden in the admin
    // selector (Tightening §F1).
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

ingredientSchema.index({ name: 1, language: 1 }, { unique: true });

exports.Ingredient = mongoose.model("Ingredient", ingredientSchema);
