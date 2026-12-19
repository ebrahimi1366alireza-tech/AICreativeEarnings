const enabled = (value) => value === "true";

export function resolveAssistantUsagePolicy(env) {
  const read = (name) => env?.get?.(name) || "";
  const textFreeTierConfirmed = enabled(read("AI_MODEL_FREE_TIER_CONFIRMED"));
  const textPaidUsageApproved = enabled(read("AI_MODEL_PAID_USAGE_APPROVED"));
  const imageFreeTierConfirmed = enabled(read("AI_IMAGE_FREE_TIER_CONFIRMED"));
  const imagePaidUsageApproved = enabled(read("AI_IMAGE_PAID_USAGE_APPROVED"));
  const ergoFreeTierConfirmed = enabled(read("ERGO_MODEL_FREE_TIER_CONFIRMED"));
  const ergoPaidUsageApproved = enabled(read("ERGO_MODEL_PAID_USAGE_APPROVED"));

  return {
    textModel: {
      freeTierConfirmed: textFreeTierConfirmed,
      paidUsageApproved: textPaidUsageApproved,
      authorized: textFreeTierConfirmed || textPaidUsageApproved
    },
    imageModel: {
      freeTierConfirmed: imageFreeTierConfirmed,
      paidUsageApproved: imagePaidUsageApproved,
      authorized: imageFreeTierConfirmed || imagePaidUsageApproved
    },
    ergoModel: {
      freeTierConfirmed: ergoFreeTierConfirmed,
      paidUsageApproved: ergoPaidUsageApproved,
      authorized: ergoFreeTierConfirmed || ergoPaidUsageApproved
    }
  };
}
