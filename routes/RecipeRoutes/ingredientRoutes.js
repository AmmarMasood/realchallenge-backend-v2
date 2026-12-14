const express = require("express");
const router = express.Router();
const { protect } = require("../../middlewares/authMiddleware");

const {
    createIngredient,
    getIngredientById,
    getAllIngredients,
    deleteIngredient,
    updateIngredient,
    getIngredientUsageById,
    linkIngredientTranslation
} = require("../../controllers/RecipeControllers/ingredientController");

router.get("/", getAllIngredients);
// Changes need a logged-in admin/nutritionist (role checked in the controller).
router.post("/create", protect, createIngredient);
router.get("/:ingredientId/usage", protect, getIngredientUsageById);
router.put("/:ingredientId/link", protect, linkIngredientTranslation);
router.put("/:ingredientId", protect, updateIngredient);
router.get("/:ingredientId", getIngredientById);
router.delete("/:ingredientId", protect, deleteIngredient);

module.exports = router;