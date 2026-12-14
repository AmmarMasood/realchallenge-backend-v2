const asyncHandler = require("express-async-handler");
const { validationResult } = require("express-validator");
const mongoose = require("mongoose");
const { Ingredient } = require("../../models/RecipeModels/ingredientModel");
const { IngredientCategory } = require("../../models/RecipeModels/ingredientCategoryModel");
const { Recipe } = require("../../models/RecipeModels/recipeModel");
const { ShoppingList } = require("../../models/MealPlanModels/shoppingListModel");
const { CustomerDetails } = require("../../models/UserModels/customerDetailsModel");
const { hasAnyRole } = require("../../middlewares/authMiddleware");
const { generateTranslationKey } = require("../../utils/translationKey");

// Ingredient changes were open to anyone before (#167034 point 2 review):
// same roles as the recipe studio now.
const INGREDIENT_ROLES = ["admin", "nutrist"];
const requireIngredientRole = (req, res) => {
  if (!hasAnyRole(req.user, INGREDIENT_ROLES)) {
    res.status(403).json({ message: "Not authorized to manage ingredients" });
    return false;
  }
  return true;
};

// Where an ingredient is referenced (#167034 point 2). Supplement recipes are
// recipes too, and week plans reference recipes, so `recipes` covers them.
const getIngredientUsage = async (id) => {
  const self = await Ingredient.findById(id).select("translationKey");
  const [recipes, shoppingLists, groceryLists, languageLinks] = await Promise.all([
    Recipe.countDocuments({ "ingredients.name": id }),
    ShoppingList.countDocuments({ "items.itemId": id }),
    CustomerDetails.countDocuments({ groceryList: id }),
    // Language versions linked to it count as references too (ticket point 2).
    self && self.translationKey
      ? Ingredient.countDocuments({ translationKey: self.translationKey, _id: { $ne: id } })
      : 0,
  ]);
  return {
    recipes,
    shoppingLists,
    groceryLists,
    languageLinks,
    total: recipes + shoppingLists + groceryLists + languageLinks,
  };
};

// #167034: resolve the category from `categoryId` (the picker) or, for older
// clients, from free text (found-or-created by name). Returns the fields to
// store, or undefined when the request doesn't touch the category.
const resolveCategoryFields = async (body, language) => {
  // Required lazily: the category controller requires this model too.
  const { findOrCreateCategory } = require("./ingredientCategoryController");
  if (body.categoryId !== undefined) {
    if (!body.categoryId) return { categoryId: null, category: "" };
    if (!mongoose.Types.ObjectId.isValid(body.categoryId)) {
      const err = new Error("Invalid category");
      err.status = 400;
      throw err;
    }
    const cat = await IngredientCategory.findById(body.categoryId);
    if (!cat) {
      const err = new Error("Category not found");
      err.status = 400;
      throw err;
    }
    if (language && cat.language !== language) {
      const err = new Error("Category is in a different language than the ingredient");
      err.status = 400;
      throw err;
    }
    return { categoryId: cat._id, category: cat.name };
  }
  if (body.category !== undefined) {
    if (!String(body.category).trim()) return { categoryId: null, category: "" };
    const { category } = await findOrCreateCategory(body.category, language);
    return category ? { categoryId: category._id, category: category.name } : undefined;
  }
  return undefined;
};

// Duplicate names (#167034 point 4): "Komkommer", "komkommer " and
// "KOMKOMMER" are the same item within a language. Names are stored trimmed
// with single spaces; the lookup ignores case and extra spaces, so older
// records saved with stray spaces are caught too.
const cleanIngredientName = (name) =>
  String(name == null ? "" : name).trim().replace(/\s+/g, " ");
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const findDuplicateIngredient = (name, language, excludeId) => {
  const pattern = cleanIngredientName(name)
    .split(" ")
    .map(escapeRegex)
    .join("\\s+");
  return Ingredient.findOne({
    name: { $regex: `^\\s*${pattern}\\s*$`, $options: "i" },
    language,
    ...(excludeId && { _id: { $ne: excludeId } }),
  });
};
const duplicateResponse = (res, existing) =>
  res.status(409).json({
    error: "DUPLICATE_INGREDIENT",
    message: `"${existing.name.trim()}" already exists${existing.isActive === false ? " (inactive: reactivate it instead)" : ""}`,
    existing: { _id: existing._id, name: existing.name, isActive: existing.isActive },
  });

// @desc    Create Ingredient
// @route   POST /api/recipes/ingredient/create
const createIngredient = asyncHandler(async (req, res, next) => {
  if (!requireIngredientRole(req, res)) return;
  if (Object.keys(req.body).length === 0) {
    return res.status(500).json("Body fields cannot be empty.");
  }
  try {
    const errors = validationResult(req); // Finds the validation errors in this request and wraps them in an object with handy functions

    if (!errors.isEmpty()) {
      res.status(422).json({ errors: errors.array() });
      return;
    }
    const name = cleanIngredientName(req.body.name);
    if (!name) return res.status(400).json({ message: "Name is required" });
    const duplicate = await findDuplicateIngredient(name, req.body.language);
    if (duplicate) return duplicateResponse(res, duplicate);
    let categoryFields;
    try {
      categoryFields = await resolveCategoryFields(req.body, req.body.language);
    } catch (e) {
      return res.status(e.status || 500).json({ message: e.message });
    }
    let newIngredient = new Ingredient({
      name,
      language: req.body.language,
      // Loose supplement items (Whey protein, Creatine) vs ingredients.
      itemType: req.body.itemType === "supplement" ? "supplement" : "ingredient",
      isPantryStaple: !!req.body.isPantryStaple,
      category: "",
      categoryId: null,
      ...categoryFields,
      defaultUnit: req.body.defaultUnit || "",
    });

    newIngredient = await newIngredient.save();
    if (!newIngredient) {
      return res.status(400).json("Ingredient cannot be created!");
    } else {
      return res.status(201).json({
        mesage: "Ingredient Created Successfully",
        newIngredient,
      });
    }
  } catch (err) {
    return next(err);
  }
});

// @desc    Get Ingredient by ID
// @route   GET /api/recipes/ingredient/:ingredientId
const getIngredientById = asyncHandler(async (req, res) => {
  const ingredient = await Ingredient.findById(req.params.ingredientId);

  if (ingredient) {
    res.json(ingredient);
  } else {
    res.status(404);
    throw new Error("Body not found");
  }
});

// @desc    Get All Ingredients
// @route   GET /api/recipes/ingredient/
const getAllIngredients = asyncHandler(async (req, res) => {
  let ingredients;

  if (req.query.language && req.query.language.length > 0) {
    ingredients = await Ingredient.find({ language: req.query.language });
  } else {
    ingredients = await Ingredient.find({});
  }

  if (ingredients) {
    res.status(200).json({
      ingredients,
    });
  } else {
    res.status(404);
    throw new Error("Body Cannot be fetched");
  }
});

// @desc    Update Ingredient by Id
// @route   PUT /api/recipes/ingredient/:ingredientId
const updateIngredient = asyncHandler(async (req, res, next) => {
  if (!requireIngredientRole(req, res)) return;
  try {
    const update = { ...req.body };
    const ingredientId = req.params.ingredientId;
    delete update.categoryId;
    delete update.category;
    // Language links only change through PUT /:id/link (one per language).
    delete update.translationKey;
    if (update.name !== undefined) {
      update.name = cleanIngredientName(update.name);
      if (!update.name) return res.status(400).json({ message: "Name is required" });
      const current = await Ingredient.findById(ingredientId).select("language");
      if (!current) return res.status(404).json({ message: "Ingredient not found" });
      const duplicate = await findDuplicateIngredient(update.name, current.language, ingredientId);
      if (duplicate) return duplicateResponse(res, duplicate);
    }
    // Language is fixed after creation (category and links depend on it).
    delete update.language;
    if (req.body.categoryId !== undefined || req.body.category !== undefined) {
      const current = await Ingredient.findById(ingredientId).select("language");
      if (!current) {
        return res.status(404).json({ message: "Ingredient not found" });
      }
      try {
        Object.assign(update, await resolveCategoryFields(req.body, current.language));
      } catch (e) {
        return res.status(e.status || 500).json({ message: e.message });
      }
    }
    // Ingredient vs loose supplement item (#167085). findByIdAndUpdate skips
    // schema validation, so check the enum here. Linked language versions are
    // the same physical product and the link rule requires matching types,
    // so the whole language group changes together.
    let itemTypeGroupKey = null;
    if (update.itemType !== undefined) {
      if (!["ingredient", "supplement"].includes(update.itemType)) {
        return res
          .status(400)
          .json({ message: 'itemType must be "ingredient" or "supplement"' });
      }
      const current = await Ingredient.findById(ingredientId).select("translationKey");
      if (!current) return res.status(404).json({ message: "Ingredient not found" });
      itemTypeGroupKey = current.translationKey || null;
    }
    await Ingredient.findByIdAndUpdate(ingredientId, update, {
      useFindAndModify: false,
    });
    if (itemTypeGroupKey) {
      await Ingredient.updateMany(
        { translationKey: itemTypeGroupKey, _id: { $ne: ingredientId } },
        { itemType: update.itemType }
      );
    }
    const ingredient = await Ingredient.findById(ingredientId);
    res.status(200).json({
      data: ingredient,
      message: "Ingredient has been updated",
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Delete Ingredient
// @route   Delete /api/recipes/ingredient/:ingredientId
// Referenced anywhere → deactivated instead (hidden from new recipes, existing
// recipes and shopping lists keep working). Only unused ingredients are deleted.
const deleteIngredient = asyncHandler(async (req, res) => {
  if (!requireIngredientRole(req, res)) return;
  const ingredient = await Ingredient.findById(req.params.ingredientId);
  if (!ingredient) {
    res.status(404);
    throw new Error("Ingredient not found");
  }
  const usage = await getIngredientUsage(ingredient._id);
  if (usage.total > 0) {
    ingredient.isActive = false;
    await ingredient.save();
    return res.json({ deactivated: true, usage, message: "Ingredient is in use and was deactivated" });
  }
  await ingredient.remove();
  res.json({ deleted: true, message: "Ingredient removed" });
});

// @desc    Where an ingredient is used (for the delete confirmation)
// @route   GET /api/recipes/ingredient/:ingredientId/usage
const getIngredientUsageById = asyncHandler(async (req, res) => {
  if (!requireIngredientRole(req, res)) return;
  res.json(await getIngredientUsage(req.params.ingredientId));
});

// When an ingredient leaves its language group and only one record stays
// there, that one is no longer linked to anything: clear its key too.
const leaveLanguageGroup = async (ingredient) => {
  if (!ingredient.translationKey) return;
  const left = await Ingredient.find({
    translationKey: ingredient.translationKey,
    _id: { $ne: ingredient._id },
  }).select("_id");
  if (left.length === 1) {
    await Ingredient.updateOne({ _id: left[0]._id }, { $set: { translationKey: null } });
  }
};

// @desc    Link an ingredient to its version in another language, or unlink it
// @route   PUT /api/recipes/ingredient/:ingredientId/link  { targetId | null }
// Komkommer (nl) ↔ Cucumber (en). Linking joins the target's group; a group
// holds at most one ingredient per language. targetId null = unlink.
const linkIngredientTranslation = asyncHandler(async (req, res) => {
  if (!requireIngredientRole(req, res)) return;
  if (!mongoose.Types.ObjectId.isValid(req.params.ingredientId)) {
    return res.status(400).json({ message: "Invalid ingredient" });
  }
  const ingredient = await Ingredient.findById(req.params.ingredientId);
  if (!ingredient) return res.status(404).json({ message: "Ingredient not found" });

  const { targetId } = req.body || {};
  if (!targetId) {
    await leaveLanguageGroup(ingredient);
    ingredient.translationKey = null;
    await ingredient.save();
    return res.status(200).json({ ingredient });
  }
  if (!mongoose.Types.ObjectId.isValid(targetId)) {
    return res.status(400).json({ message: "Invalid target ingredient" });
  }
  const target = await Ingredient.findById(targetId);
  if (!target) return res.status(404).json({ message: "Target ingredient not found" });
  if (target.language === ingredient.language) {
    return res.status(400).json({ message: "Pick an ingredient in another language" });
  }
  if ((target.itemType || "ingredient") !== (ingredient.itemType || "ingredient")) {
    return res.status(400).json({ message: "An ingredient can only be linked to an ingredient, a supplement to a supplement" });
  }

  const key = target.translationKey || generateTranslationKey("ing", target.name);
  const sameLanguageInGroup = await Ingredient.findOne({
    translationKey: key,
    language: ingredient.language,
    _id: { $ne: ingredient._id },
  });
  if (sameLanguageInGroup) {
    return res.status(409).json({
      error: "ALREADY_LINKED",
      message: `"${target.name}" is already linked to "${sameLanguageInGroup.name}". Unlink that one first.`,
    });
  }
  if (ingredient.translationKey !== key) await leaveLanguageGroup(ingredient);
  if (!target.translationKey) {
    target.translationKey = key;
    await target.save();
  }
  ingredient.translationKey = key;
  await ingredient.save();
  res.status(200).json({ ingredient });
});

module.exports = {
  linkIngredientTranslation,
  createIngredient,
  getIngredientById,
  getAllIngredients,
  deleteIngredient,
  getIngredientUsageById,
  updateIngredient,
};
