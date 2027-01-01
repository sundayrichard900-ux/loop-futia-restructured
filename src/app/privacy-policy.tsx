import LegalDocumentScreen from '@/components/legal-document-screen';
import { PRIVACY_POLICY_TEXT } from '@/constants/legalDocuments';

export default function PrivacyPolicyScreen() {
  return <LegalDocumentScreen title="Privacy Policy" content={PRIVACY_POLICY_TEXT} />;
}
