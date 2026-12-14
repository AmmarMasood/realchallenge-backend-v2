const mongoose = require("mongoose");
const { languages } = require("../../utils/language");

// Platform-wide ingredient/item categories (Dairy, Produce, Pantry, …) —
// ticket #167034 point 1. Replaces the free-text `Ingredient.category` so
// grouping depends on a stable id, not on whatever label was typed.
//
// One document per language; language versions of the same category share a
// `translationKey` (Zuivel ↔ Dairy), the same linking model recipes use.

// "  Fruit " / "fruit" / "FRUIT" are the same name. Different words are never
// merged automatically — that's an admin decision.
const normalizeCategoryName = (name) =>
  String(name || "").trim().replace(/\s+/g, " ").toLowerCase();

const ingredientCategorySchema = mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true },
    language: { type: String, enum: languages, required: true },
    translationKey: { type: String, index: true },
    // Deactivated instead of deleted while ingredients still use it: hidden
    // from the picker, existing ingredients keep it.
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

ingredientCategorySchema.index({ normalizedName: 1, language: 1 }, { unique: true });

ingredientCategorySchema.pre("validate", function (next) {
  if (this.name !== undefined) {
    this.name = String(this.name).trim().replace(/\s+/g, " ");
    this.normalizedName = normalizeCategoryName(this.name);
  }
  next();
});

exports.IngredientCategory = mongoose.model("IngredientCategory", ingredientCategorySchema);
exports.normalizeCategoryName = normalizeCategoryName;
