
import { z } from "zod";

// Base strategy fields
const strategyFieldsSchema = z.object({
  name: z.string().trim().min(1).max(100),

  symbol: z.string().trim().min(1).max(30).toUpperCase(),

  referencePrice: z.coerce.number().positive(),

  // Upper ladder
  upperEnabled: z.boolean().default(true),
  upperTrigger: z.coerce.number().positive(),
  upperOrderCount: z.number().int().positive(),
  upperSpacingMode: z.enum(["FIXED", "PERCENTAGE"]),
  upperSpacingValue: z.coerce.number().positive(),
  upperCapital: z.coerce.number().positive(),

  upperTakeProfitMode: z.enum(["FIXED", "PERCENTAGE"]).optional(),
  upperTakeProfitValue: z.coerce.number().positive().optional(),
  upperStopLossMode: z.enum(["FIXED", "PERCENTAGE"]).optional(),
  upperStopLossValue: z.coerce.number().positive().optional(),

  // Lower ladder
  lowerEnabled: z.boolean().default(true),
  lowerTrigger: z.coerce.number().positive(),
  lowerOrderCount: z.number().int().positive(),
  lowerSpacingMode: z.enum(["FIXED", "PERCENTAGE"]),
  lowerSpacingValue: z.coerce.number().positive(),
  lowerCapital: z.coerce.number().positive(),

  lowerTakeProfitMode: z.enum(["FIXED", "PERCENTAGE"]).optional(),
  lowerTakeProfitValue: z.coerce.number().positive().optional(),
  lowerStopLossMode: z.enum(["FIXED", "PERCENTAGE"]).optional(),
  lowerStopLossValue: z.coerce.number().positive().optional(),
});

// Validate percentage spacing
const validateSpacing = (data, ctx) => {
  if (
    data.upperSpacingMode === "PERCENTAGE" &&
    data.upperSpacingValue >= 100
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["upperSpacingValue"],
      message: "Upper percentage spacing must be less than 100",
    });
  }

  if (
    data.lowerSpacingMode === "PERCENTAGE" &&
    data.lowerSpacingValue >= 100
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["lowerSpacingValue"],
      message: "Lower percentage spacing must be less than 100",
    });
  }
};

// Validate TP and SL percentage values
const validateTpSlPercentages = (data, ctx) => {
  const fields = [
    ["upperTakeProfitMode", "upperTakeProfitValue"],
    ["upperStopLossMode", "upperStopLossValue"],
    ["lowerTakeProfitMode", "lowerTakeProfitValue"],
    ["lowerStopLossMode", "lowerStopLossValue"],
  ];

  for (const [modeField, valueField] of fields) {
    if (
      data[modeField] === "PERCENTAGE" &&
      data[valueField] !== undefined &&
      data[valueField] >= 100
    ) {
      ctx.addIssue({
        code: "custom",
        path: [valueField],
        message: `${valueField} must be less than 100`,
      });
    }
  }
};

// Require TP and SL configuration for enabled ladders
const validateEnabledLadders = (data, ctx) => {
  const ladderFields = [
    {
      enabled: data.upperEnabled,
      fields: [
        "upperTakeProfitMode",
        "upperTakeProfitValue",
        "upperStopLossMode",
        "upperStopLossValue",
      ],
    },
    {
      enabled: data.lowerEnabled,
      fields: [
        "lowerTakeProfitMode",
        "lowerTakeProfitValue",
        "lowerStopLossMode",
        "lowerStopLossValue",
      ],
    },
  ];

  for (const ladder of ladderFields) {
    if (!ladder.enabled) continue;

    for (const field of ladder.fields) {
      if (data[field] === undefined) {
        ctx.addIssue({
          code: "custom",
          path: [field],
          message: `${field} is required for an enabled ladder`,
        });
      }
    }
  }
};

// Create strategy validation
export const createStrategySchema =
  strategyFieldsSchema.superRefine((data, ctx) => {
    validateSpacing(data, ctx);
    validateTpSlPercentages(data, ctx);
    validateEnabledLadders(data, ctx);
  });

// Update strategy validation
export const updateStrategySchema = strategyFieldsSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "At least one field is required to update",
    }
  )
  .superRefine((data, ctx) => {
    validateSpacing(data, ctx);
    validateTpSlPercentages(data, ctx);
  });
