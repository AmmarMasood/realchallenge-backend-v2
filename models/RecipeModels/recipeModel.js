const mongoose = require("mongoose");
const { SUPPORTED_LANGUAGES } = require("../../utils/language");
const reviewSchema = mongoose.Schema(
  {
    name: { type: String, required: true },
    rating: { type: Number, required: true },
    comment: { type: String, required: true },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: "User",
    },
  },
  {
    timestamps: true,
  }
);
// recipe comment Schema
const commentSchema = mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: "User",
    },
    text: { type: String, required: true },
  },
  {
    timestamps: true,
  }
);

const recipeSchema = mongoose.Schema(
  {
    translationKey: {
      type: String,
      index: true,
    },
    // alternativeLanguage removed - using translationKey for multi-language support
    language: {
      type: String,
      enum: SUPPORTED_LANGUAGES,
    },
    name: {
      type: String,
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    description: {
      type: String,
    },
    image: {
      type: String,
      // required: true,
    },
    prepTime: {
      type: Number,
      // required: true,
    },
    kCalPerPerson: {
      type: Number,
      // required: true,
    },
    saturationIndex: {
      type: Number,
    },
    persons: {
      type: Number,
    },
    protein: {
      type: Number,
      // required: true,
    },
    carbohydrate: {
      type: Number,
      // required: true,
    },
    fat: {
      type: Number,
      // required: true,
    },
    fiber: {
      type: Number,
    },
    mealTypes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "MealType",
      },
    ],
    foodTypes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "FoodType",
      },
    ],
    diet: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Diet",
      },
    ],
    // Allergens present in this recipe (nuts, dairy, gluten, …). Used to
    // exclude the recipe for users whose allergies intersect these tags —
    // the highest-priority generation/swap filter (spec §12/§26).
    allergens: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Allergen",
      },
    ],
    ingredients: [
      {
        name: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Ingredient",
        },
        weight: { type: Number },
        volume: { type: Number },
        pieces: { type: Number },
        method: { type: String },
        other: { type: String },
        // Shopping-list controls (client 2026-05-16). Defaults: not
        // optional, included in the shopping list by default.
        isOptional: { type: Boolean, default: false },
        includeInShoppingListByDefault: { type: Boolean, default: true },
      },
    ],
    cookingProcess: [
      {
        type: String,
      },
    ],
    notes: {
      type: String,
    },
    tips: {
      type: String,
    },
    comments: [commentSchema],
    reviews: [reviewSchema],
    rating: {
      type: Number,
      required: true,
      default: 0,
    },
    adminApproved: {
      type: Boolean,
      default: false,
    },
    isPublic: {
      type: Boolean,
      default: false,
    },
    // Supplement recipes are their own category: excluded from normal
    // Breakfast/Lunch/Dinner generation, but still browsable/filterable
    // in the general recipe explore layer (client 2026-05-16).
    isSupplement: {
      type: Boolean,
      default: false,
    },
    // #140908: "Add to my profile" — show this recipe on its creator's
    // trainer profile page. Separate from isPublic/adminApproved (a public,
    // approved recipe may still be kept off the trainer page). Default true
    // so recipes made before this flag keep showing.
    showOnProfile: {
      type: Boolean,
      default: true,
    },
    allowReviews: {
      type: Boolean,
      default: false,
    },
    allowComments: {
      type: Boolean,
      default: false,
    },
    claps: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
      },
    ],
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    editLock: {
      lockedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
      lockedByName: { type: String, default: null },
      lockedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

exports.Recipe = mongoose.model("Recipe", recipeSchema);
