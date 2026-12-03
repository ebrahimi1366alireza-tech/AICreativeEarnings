export function opportunityStatusLabel(status) {
  if (status === "ineligible") return "رد شد";
  if (status === "ready_for_user_approval") return "آماده بررسی نهایی";
  if (status === "review_required") return "نیازمند بررسی";
  if (status === "failed") return "خطا در بررسی";
  return null;
}
