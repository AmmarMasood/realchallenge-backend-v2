const mongoose = require("mongoose");
const { SUPPORTED_LANGUAGES } = require("../../utils/language");

// Challenge Review Schema
const reviewSchema = mongoose.Schema(
  {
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

// Challenge comment Schema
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

const challengesSchema = mongoose.Schema(
  {
    translationKey: {
      type: String,
      index: true,
    },
    // alternativeLanguage removed - using translationKey for multi-language support
    // All challenges with the same translationKey are translations of each other
    language: {
      type: String,
      required: true,
      enum: SUPPORTED_LANGUAGES,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    challengeName: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: false,
    },
    price: {
      type: Number,
      required: true,
    },
    points: {
      type: Number,
      default: 0,
    },
    currency: {
      type: String,
      required: true,
    },
    thumbnailLink: {
      type: String,
      required: false,
    },
    videoThumbnailLink: {
      type: String,
      required: false,
    },
    videoLink: {
      type: String,
      required: false,
    },
    //TODO: membership
    access: [
      {
        type: String,
      },
    ],
    difficulty: {
      type: String,
      required: false,
    },
    trainers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
    ],
    challengeGoals: [
      {
        type: String,
        required: false,
      },
    ],
    tags: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Tags",
      },
    ],
    body: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Body",
      },
    ],

    duration: {
      type: Number,
      required: false,
    },

    weeks: [
      {
        weekName: {
          type: String,
          required: true,
        },
        weekSubtitle: {
          type: String,
        },
        workouts: [
          {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Workout",
            required: true,
          },
        ],
      },
    ],
    additionalProducts: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
      },
    ],
    music: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Music",
      },
    ],
    results: {
      type: String,
    },
    informationList: [
      {
        info: {
          type: String,
        },
        icon: { type: String },
      },
    ],
    allowComments: {
      type: Boolean,
      default: false,
    },
    allowReviews: {
      type: Boolean,
      default: false,
    },
    isPublic: {
      type: Boolean,
      default: false,
    },
    createPost: {
      type: Boolean,
      default: false,
    },
    adminApproved: {
      type: Boolean,
      default: false,
    },
    // Pulled from the platform entirely - a trainer has left, or the content is
    // wrong. Unlike simply un-publishing, this removes access for people who
    // already own it, so affected customers are owed a discount code.
    //
    // Un-publishing (isPublic false) is the softer action: it only stops new
    // people finding or buying it.
    forceDeactivated: {
      type: Boolean,
      default: false,
    },
    forceDeactivatedAt: {
      type: Date,
    },
    forceDeactivatedReason: {
      type: String,
    },
    // Disciplines this challenge covers (Boxing, Strength, HIIT, …). Matched
    // against `customerDetails.fitnessInterests` — the recommender's primary
    // signal. Now references the canonical `Discipline` collection rather than
    // the trainer-scoped `TrainerGoal`; see disciplineModel.js for why.
    // Field name kept for compatibility with existing callers.
    trainersFitnessInterest: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Discipline",
      },
    ],
    reviews: [reviewSchema],
    comments: [commentSchema],
    rating: {
      type: Number,
      required: true,
      default: 0,
    },
    intensityGroupId: {
      type: String,
      index: true,
    },
    intensity: {
      type: String,
      enum: ["Easy", "Medium", "Hard"],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    // Trainer saves since the last admin approval (#183769 point 3). There is
    // only ever one live document per challenge, so the approval queue already
    // holds one entry per challenge showing the latest version; this list gives
    // the admin the "modified by X, then by Y" context. Cleared when an admin
    // approves or saves.
    pendingEdits: [
      {
        _id: false,
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        name: { type: String },
        at: { type: Date },
      },
    ],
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

exports.Challenges = mongoose.model("Challenges", challengesSchema);
