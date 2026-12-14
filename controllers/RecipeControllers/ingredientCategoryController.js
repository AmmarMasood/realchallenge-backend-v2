const asyncHandler = require("express-async-handler");
const mongoose = require("mongoose");
const {
  IngredientCategory,
  normalizeCategoryName,
} = require("../../models/RecipeModels/ingredientCategoryModel");
const { Ingredient } = require("../../models/RecipeModels/ingredientModel");
const { hasAnyRole } = require("../../middlewares/authMiddleware");
const { isValidLanguage } = require("../../utils/language");
const { generateTranslationKey } = require("../../utils/translationKey");

// Ingredient categories — ticket #167034 point 1.
// Same people who can open the recipe studio may manage categories.
const CATEGORY_ROLES = ["admin", "nutrist"];

const requireCategoryRole = (req, res) => {
  if (!hasAnyRole(req.user, CATEGORY_ROLES)) {
    res.status(403).json({ message: "Not authorized to manage categories" });
    return false;
  }
  return true;
};

// Find by normalized name, or create. Used by the picker's "+ Create" and to
// keep old clients that still send free text working. If an inactive category
// with that name exists it is reactivated instead of duplicated.
const findOrCreateCategory = async (name, language) => {
  const normalizedName = normalizeCategoryName(name);
  if (!normalizedName) return { category: null };
  const existing = await IngredientCategory.findOne({ normalizedName, language });
  if (existing) {
    if (!existing.isActive) {
      existing.isActive = true;
      await existing.save();
      return { category: existing, reactivated: true };
    }
    return { category: existing, existed: true };
  }
  try {
    const category = await IngredientCategory.create({ name, language });
    return { category, created: true };
  } catch (err) {
    // Lost a race with a concurrent create of the same name.
    if (err.code === 11000) {
      return { category: await IngredientCategory.findOne({ normalizedName, language }), existed: true };
    }
    throw err;
  }
};

// @route GET /api/recipes/ingredient-category?language=dutch&includeInactive=true
const getAllCategories = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.language) filter.language = req.query.language;
  if (req.query.includeInactive !== "true") filter.isActive = true;
  const categories = await IngredientCategory.find(filter).sort({ normalizedName: 1 }).lean();

  // Usage counts, for the manager screen and the delete confirmation.
  const counts = await Ingredient.aggregate([
    { $match: { categoryId: { $in: categories.map((c) => c._id) } } },
    { $group: { _id: "$categoryId", n: { $sum: 1 } } },
  ]);
  const countById = new Map(counts.map((c) => [String(c._id), c.n]));

  // Linked language versions, so the UI can show "↔ Dairy (english)".
  const keys = categories.map((c) => c.translationKey).filter(Boolean);
  const linked = keys.length
    ? await IngredientCategory.find({ translationKey: { $in: keys } })
        .select("name language translationKey")
        .lean()
    : [];

  res.status(200).json({
    categories: categories.map((c) => ({
      ...c,
      ingredientCount: countById.get(String(c._id)) || 0,
      translations: c.translationKey
        ? linked
            .filter((l) => l.translationKey === c.translationKey && String(l._id) !== String(c._id))
            .map((l) => ({ _id: l._id, name: l.name, language: l.language }))
        : [],
    })),
  });
});

// @route POST /api/recipes/ingredient-category   { name, language }
const createCategory = asyncHandler(async (req, res) => {
  if (!requireCategoryRole(req, res)) return;
  const { name, language } = req.body || {};
  if (!normalizeCategoryName(name)) {
    return res.status(400).json({ message: "Category name is required" });
  }
  if (!isValidLanguage(language)) {
    return res.status(400).json({ message: "Invalid language" });
  }
  const result = await findOrCreateCategory(name, language);
  // 200 when an existing one is returned: the picker simply selects it.
  res.status(result.created ? 201 : 200).json(result);
});

// @route PUT /api/recipes/ingredient-category/:categoryId   { name?, isActive? }
const updateCategory = asyncHandler(async (req, res) => {
  if (!requireCategoryRole(req, res)) return;
  const category = await IngredientCategory.findById(req.params.categoryId);
  if (!category) return res.status(404).json({ message: "Category not found" });

  if (req.body.name !== undefined) {
    const normalizedName = normalizeCategoryName(req.body.name);
    if (!normalizedName) return res.status(400).json({ message: "Category name is required" });
    const clash = await IngredientCategory.findOne({
      normalizedName,
      language: category.language,
      _id: { $ne: category._id },
    });
    if (clash) {
      return res.status(409).json({
        error: "DUPLICATE_CATEGORY",
        message: `A category called "${clash.name}" already exists in this language.`,
        existing: clash,
      });
    }
    category.name = req.body.name;
  }
  if (req.body.isActive !== undefined) category.isActive = !!req.body.isActive;
  await category.save();

  // Keep the denormalized label on ingredients in step with a rename.
  await Ingredient.updateMany({ categoryId: category._id }, { $set: { category: category.name } });

  res.status(200).json({ category });
});

// @route PUT /api/recipes/ingredient-category/:categoryId/link   { targetId | null }
// Links two language versions (Zuivel ↔ Dairy); targetId null unlinks.
const linkCategoryTranslation = asyncHandler(async (req, res) => {
  if (!requireCategoryRole(req, res)) return;
  const category = await IngredientCategory.findById(req.params.categoryId);
  if (!category) return res.status(404).json({ message: "Category not found" });

  const { targetId } = req.body || {};
  if (!targetId) {
    category.translationKey = generateTranslationKey("ingcat", category.name);
    await category.save();
    return res.status(200).json({ category });
  }
  if (!mongoose.Types.ObjectId.isValid(targetId)) {
    return res.status(400).json({ message: "Invalid target category" });
  }
  const target = await IngredientCategory.findById(targetId);
  if (!target) return res.status(404).json({ message: "Target category not found" });
  if (target.language === category.language) {
    return res.status(400).json({ message: "Pick a category in another language" });
  }

  const key = target.translationKey || generateTranslationKey("ingcat", target.name);
  // A group holds at most one category per language.
  const sameLanguageInGroup = await IngredientCategory.findOne({
    translationKey: key,
    language: category.language,
    _id: { $ne: category._id },
  });
  if (sameLanguageInGroup) {
    return res.status(409).json({
      error: "ALREADY_LINKED",
      message: `"${target.name}" is already linked to "${sameLanguageInGroup.name}". Unlink that one first.`,
    });
  }
  if (!target.translationKey) {
    target.translationKey = key;
    await target.save();
  }
  category.translationKey = key;
  await category.save();
  res.status(200).json({ category });
});

// @route DELETE /api/recipes/ingredient-category/:categoryId
// In use → deactivated (hidden from the picker, ingredients keep it).
// Unused → deleted.
const deleteCategory = asyncHandler(async (req, res) => {
  if (!requireCategoryRole(req, res)) return;
  const category = await IngredientCategory.findById(req.params.categoryId);
  if (!category) return res.status(404).json({ message: "Category not found" });

  const usedBy = await Ingredient.countDocuments({ categoryId: category._id });
  if (usedBy > 0) {
    category.isActive = false;
    await category.save();
    return res.status(200).json({ deactivated: true, usedBy, category });
  }
  await category.deleteOne();
  res.status(200).json({ deleted: true });
});

module.exports = {
  getAllCategories,
  createCategory,
  updateCategory,
  linkCategoryTranslation,
  deleteCategory,
  findOrCreateCategory,
};
