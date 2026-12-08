alter table public.human_verification_handoffs
  drop constraint if exists human_verification_handoffs_action_type_check;

alter table public.human_verification_handoffs
  add constraint human_verification_handoffs_action_type_check
  check (action_type in (
    'gmail_login_or_google_consent',
    'phone_verification',
    'passport_upload_or_scan',
    'face_liveness',
    'kyc_identity_details',
    'kyc_address_proof',
    'captcha',
    'legal_consent',
    'permission_consent',
    'final_confirmation',
    'other_human_action'
  ));
