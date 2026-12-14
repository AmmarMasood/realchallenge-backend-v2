const express = require("express");
const router = express.Router();
const { protect } = require("../../middlewares/authMiddleware");

const {
  getAllCategories,
  createCategory,
  updateCategory,
  linkCategoryTranslation,
  deleteCategory,
} = require("../../controllers/RecipeControllers/ingredientCategoryController");

// Ingredient categories (#167034). Reading is open like the other recipe tag
// lists; changes need a logged-in admin or nutritionist (checked in the controller).
router.get("/", getAllCategories);
router.post("/", protect, createCategory);
router.put("/:categoryId/link", protect, linkCategoryTranslation);
router.put("/:categoryId", protect, updateCategory);
router.delete("/:categoryId", protect, deleteCategory);

module.exports = router;
