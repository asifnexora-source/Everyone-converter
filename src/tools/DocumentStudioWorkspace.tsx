import React from 'react';
import { ReusableDocumentEditor } from '../components/ReusableDocumentEditor';
import { BusinessDocsStudio } from './document/BusinessDocsStudio';
import { DesignCardStudio } from './document/DesignCardStudio';
import { PrintSizeStudio } from './document/PrintSizeStudio';
import { ResumeBiodataStudio } from './document/ResumeBiodataStudio';

interface DocumentStudioWorkspaceProps {
  slug: string;
}

const RESUME_BIODATA_SLUGS = new Set([
  'resume-maker',
  'cv-maker',
  'professional-resume-builder',
  'student-resume-maker',
  'fresher-resume-maker',
  'experience-resume-maker',
  'biodata-maker',
  'marriage-biodata-maker',
  'personal-biodata-maker',
]);

const BUSINESS_SLUGS = new Set([
  'invoice-maker',
  'gst-invoice-maker',
  'quotation-maker',
  'receipt-maker',
  'payment-receipt-maker',
  'purchase-bill-maker',
  'sales-invoice-maker',
  'salary-slip-maker',
  'expense-report-maker',
]);

const DESIGN_CARD_SLUGS = new Set([
  'id-card-maker',
  'visiting-card-maker',
  'business-card-maker',
  'certificate-maker',
  'school-id-card-maker',
  'product-label-maker',
  'price-tag-maker',
  'invitation-card-maker',
  'birthday-card-maker',
]);

const PRINT_SIZE_SLUGS = new Set([
  'studio-passport-photo-sheet',
  'studio-signature-sheet',
  'front-back-document-layout-maker',
  'multiple-copies-on-one-page',
  'custom-print-layout-maker',
]);

export const DocumentStudioWorkspace: React.FC<DocumentStudioWorkspaceProps> = ({ slug }) => {
  if (RESUME_BIODATA_SLUGS.has(slug)) {
    return <ResumeBiodataStudio slug={slug} />;
  }
  if (BUSINESS_SLUGS.has(slug)) {
    return <BusinessDocsStudio slug={slug} />;
  }
  if (DESIGN_CARD_SLUGS.has(slug)) {
    return <DesignCardStudio slug={slug} />;
  }
  if (PRINT_SIZE_SLUGS.has(slug)) {
    return <PrintSizeStudio slug={slug} />;
  }
  // Covers a4-document-maker, a3-document-maker, legal-size-maker, letter-size-maker,
  // custom-document-maker, letterhead-maker, job-application-letter-maker,
  // cover-letter-maker, business-letter-maker
  return <ReusableDocumentEditor slug={slug} />;
};
