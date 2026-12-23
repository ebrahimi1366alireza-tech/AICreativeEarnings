export type DeliveryPackStatus = "blocked" | "revision_required" | "ready_for_human_approval";
export interface DeliveryPackInput {
  orderId?: string;
  brief?: string;
  clientName?: string;
  recipientReference?: string;
  deliveryChannel?: string;
  version?: string;
  requiredAssets?: string[];
  includedAssets?: string[];
  format?: string;
  qcStatus?: string;
  rightsStatus?: string;
  rightsEvidenceReference?: string;
  outstanding?: string[];
  deadline?: string;
  revisionNotes?: string;
}
export interface DeliveryPackResult {
  status: DeliveryPackStatus;
  decision: string;
  orderId: string;
  clientName: string;
  recipientProvided: boolean;
  recipientReference: string;
  deliveryChannel: string;
  deadline: string;
  version: string;
  format: string;
  manifest: { name: string; version: string; format: string; location: string }[];
  requiredAssets: string[];
  includedAssets: string[];
  invalidAssets: { name: string; list: "required" | "included" }[];
  absentAssets: string[];
  missing: string[];
  outstanding: string[];
  qcStatus: string;
  qcApprovalAttested: boolean;
  rightsStatus: string;
  rightsEvidenceReference: string;
  rightsEvidenceVerification: "not_provided" | "reference_recorded_not_verified";
  revisionNotes: string;
  clientMessageDraft: string;
  sendPerformed: false;
  uploadPerformed: false;
  humanApprovalRequired: true;
  limitations: string[];
}
export function prepareDeliveryPack(input: DeliveryPackInput): DeliveryPackResult;
