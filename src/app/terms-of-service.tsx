import LegalDocumentScreen from '@/components/legal-document-screen';
import { TERMS_OF_SERVICE_TEXT } from '@/constants/legalDocuments';

export default function TermsOfServiceScreen() {
  return <LegalDocumentScreen title="Terms of Service" content={TERMS_OF_SERVICE_TEXT} />;
}
