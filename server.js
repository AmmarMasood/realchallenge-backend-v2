// Load env vars before anything that reads process.env at require time
// (e.g. the Mollie client in subscriptionController)
const dotenv = require("dotenv");
dotenv.config();

const express = require("express");
const morgan = require("morgan");
const connectDB = require("./config/db");
const { notFound, errorHandler } = require("./middlewares/errorMiddleware");
const cors = require("cors");

const {
  getAuthCode,
} = require("./controllers/SubscriptionController/subscriptionController");
// app.use(bodyParser.urlencoded({ extended: true }));

//importing routes
const usersRouter = require("./routes/UserRoutes/userRoutes");
const challengesRouter = require("./routes/ChallengesRoutes/challengesRoutes");
const equipmentRouter = require("./routes/ChallengesRoutes/equipmentRoutes");
const tagsRouter = require("./routes/ChallengesRoutes/tagRoutes");
const challengeGoalsRouter = require("./routes/ChallengesRoutes/challengeGoalsRoutes");
const bodyRouter = require("./routes/ChallengesRoutes/bodyRoutes");
const mediaManagerRouter = require("./routes/MediaManagerRoutes/mediaManagerRoutes");
const workoutRouter = require("./routes/ChallengesRoutes/workoutRoutes");
const trainerRouter = require("./routes/UserRoutes/trainerRoutes");
const creatorRouter = require("./routes/UserRoutes/creatorRoutes");
const customerDetailsRouter = require("./routes/UserRoutes/customerDetailsRoutes");
const mealPlanRouter = require("./routes/UserRoutes/mealPlanRoutes");
const musicRouter = require("./routes/ChallengesRoutes/musicRoutes");
const exerciseRouter = require("./routes/ChallengesRoutes/exerciseRoutes");
const recipeRouter = require("./routes/RecipeRoutes/recipeRoutes");
const dietRouter = require("./routes/RecipeRoutes/dietRoutes");
const allergenRouter = require("./routes/RecipeRoutes/allergenRoutes");
const foodTypeRouter = require("./routes/RecipeRoutes/foodTypeRoutes");
const mealTypeRouter = require("./routes/RecipeRoutes/mealTypeRoutes");
const ingredientRouter = require("./routes/RecipeRoutes/ingredientRoutes");
const ingredientCategoryRouter = require("./routes/RecipeRoutes/ingredientCategoryRoutes");
const productRouter = require("./routes/ShopRoutes/productRoutes");
const categoryRouter = require("./routes/ShopRoutes/categoryRoutes");
const postRouter = require("./routes/PostRoutes/postRoutes");
const communityPostRouter = require("./routes/CommunityPostRoutes/communityPostRoutes");
const blogCategoryRouter = require("./routes/BlogRoutes/blogCategoryRoutes");
const blogsRouter = require("./routes/BlogRoutes/blogRoutes");
const subscriptionRouter = require("./routes/SubscriptionRoutes/subscriptionRoutes");
const faqCategoryRouter = require("./routes/FaqRoutes/faqCategoryRoutes");
const faqRouter = require("./routes/FaqRoutes/faqRoutes");
const couponsRouter = require("./routes/CouponsRoutes/couponRoutes");
const adminRequestRouter = require("./routes/AdminRequestRoutes/adminRequestRoutes");
const notificationRouter = require("./routes/NotificationRoutes/notificationRoutes");
const translationRouter = require("./routes/TranslationRoutes/translationRoutes");
const uiTranslationRouter = require("./routes/UITranslationRoutes/uiTranslationRoutes");
const packageConfigRouter = require("./routes/PackageConfigRoutes/packageConfigRoutes");

// Connecting Database
connectDB();

const app = express();
if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}
// app.use(express.static("uploads/images"));
app.use(express.json());
// Mollie posts webhooks as application/x-www-form-urlencoded, not JSON.
app.use(express.urlencoded({ extended: false }));
// enables cors
app.use(cors());

app.use(express.static(__dirname + "/public"));
app.use("/uploads", express.static("uploads"));
// Import
app.use("/api/media", mediaManagerRouter);
app.use("/api/users", usersRouter);
app.use("/api/challenges", challengesRouter);
app.use("/api/equipment", equipmentRouter);
app.use("/api/tags", tagsRouter);
app.use("/api/challengeGoals", challengeGoalsRouter);
app.use("/api/body", bodyRouter);
app.use("/api/workout", workoutRouter);
app.use("/api/product", productRouter);
app.use("/api/admin/requests", adminRequestRouter);
app.use("/api/trainers", trainerRouter);
app.use("/api/creator", creatorRouter);
app.use("/api/customerDetails", customerDetailsRouter);
app.use("/api/meal-plan", mealPlanRouter);
app.use("/api/musics", musicRouter);
app.use("/api/exercise", exerciseRouter);
app.use("/api/recipes/recipe", recipeRouter);
app.use("/api/recipes/diet", dietRouter);
app.use("/api/recipes/allergen", allergenRouter);
app.use("/api/recipes/foodType", foodTypeRouter);
app.use("/api/recipes/mealType", mealTypeRouter);
app.use("/api/recipes/ingredient", ingredientRouter);
app.use("/api/recipes/ingredient-category", ingredientCategoryRouter);
app.use("/api/shop/product", productRouter);
app.use("/api/shop/category", categoryRouter);
app.use("/api/faq/category", faqCategoryRouter);
app.use("/api/faq", faqRouter);
app.use("/api/posts", postRouter);
app.use("/api/community-posts", communityPostRouter);
app.use("/api/blog/category", blogCategoryRouter);
app.use("/api/blog/", blogsRouter);
app.use("/api/coupons", couponsRouter);
app.use("/api/notification", notificationRouter);
app.use("/api/translations", translationRouter);
app.use("/api/ui-translations", uiTranslationRouter);
app.use("/api/package-config", packageConfigRouter);
// app.use("https://api.mollie.com/", subscriptionRouter);
app.use("/api/auth/mollie", subscriptionRouter);

app.get("https://real-challenge-fit.herokuapp.com/", (req, res) => {
  console.log("code", req.query.code);
  // console.log("state", req.query.state);
  /** Logic */
  let code = req.query.code.split("code")[1];
  clg;
  res.json(req.query.code);
});
// app.get("https://wonderful-jang-efe0e4.netlify.app/", getAuthCode);

app.get("/api/config/mollie", (req, res) => res.send(process.env.CLIENT_ID));

//Handling 404 route
app.use(notFound);

//Custom error Middleware
app.use(errorHandler);
//
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(
    `Server is running in ${process.env.NODE_ENV} mode on port ${PORT}`
  );

  // Per-user weekly plan transition (env-gated; off by default)
  const {
    startWeekTransitionScheduler,
  } = require("./services/mealPlanScheduler");

  const {
    startRenewalReminderScheduler,
  } = require("./services/renewalReminder");
  startRenewalReminderScheduler();
  startWeekTransitionScheduler();

  // MediaConvert polling — check job status every 30 seconds
  const {
    pollAndProcessJobs,
    cleanupStaleProcessing,
  } = require("./services/mediaConvertService");

  setInterval(() => {
    pollAndProcessJobs();
  }, 30 * 1000);

  // Stale processing cleanup — mark processing files older than 1 hour as failed
  setInterval(() => {
    cleanupStaleProcessing(60 * 60 * 1000);
  }, 5 * 60 * 1000); // Check every 5 minutes

  // Stale edit lock cleanup — release locks older than 30 seconds (heartbeat is every 10s)
  const { Challenges } = require("./models/ChallengeModels/challengesModel");
  setInterval(async () => {
    try {
      const result = await Challenges.updateMany(
        { "editLock.lockedAt": { $lt: new Date(Date.now() - 30 * 1000) }, "editLock.lockedBy": { $ne: null } },
        { $set: { "editLock.lockedBy": null, "editLock.lockedByName": null, "editLock.lockedAt": null } },
        // timestamps:false — releasing a stale lock is not an edit; without this
        // every studio visit bumped updatedAt/"last modified" (#182949).
        { timestamps: false }
      );
      const released = result.modifiedCount ?? result.nModified ?? 0; // mongoose 5 → nModified
      if (released > 0) {
        console.log(`[EditLock Cleanup] Released ${released} stale edit lock(s)`);
      }
    } catch (err) {
      console.error("[EditLock Cleanup] Error:", err.message);
    }
  }, 10 * 1000); // Check every 10 seconds
});
