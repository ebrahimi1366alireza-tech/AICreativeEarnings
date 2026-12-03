export type OpportunityEvidenceField =
  | "country" | "citizenship" | "kyc" | "payout" | "asset"
  | "network" | "minimum" | "fee" | "entryCost" | "provider" | "withdrawalRoute";
export type OpportunityEvidenceMap = Partial<Record<OpportunityEvidenceField, string>>;
export type OpportunityAssessment = {
  score: number;
  decision: string;
  status: "ineligible" | "review_required" | "ready_for_user_approval";
  reason: string;
  missingEvidence: string[];
  evidenceVerification: "not_verified" | "user_confirmed";
  payoutType: "crypto" | "fiat" | "other" | "unknown";
};
export function parseOpportunityEvidence(raw: string): OpportunityEvidenceMap;
export function assessOpportunity(input: {
  sourceUrl?: string;
  countryCheck?: string;
  citizenshipAcceptance?: string;
  payout?: string;
  payoutProvider?: string;
  withdrawalRoute?: string;
  deposit?: string;
  paymentAsset?: string;
  network?: string;
  minimum?: string;
  fee?: string;
  kyc?: string;
  evidenceText?: string;
  humanVerifiedEligibility?: boolean;
  evidenceByField?: OpportunityEvidenceMap;
}): OpportunityAssessment;
export const opportunityEvidenceFields: readonly OpportunityEvidenceField[];
