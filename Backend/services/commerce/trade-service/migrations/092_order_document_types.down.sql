-- 092 down — back to the document types allowed by migration 025. Rows already using a newer type
-- must be removed or retyped first, or the constraint cannot be added.
ALTER TABLE tradeops.documents DROP CONSTRAINT IF EXISTS chk_documents_doc_type;
ALTER TABLE tradeops.documents ADD CONSTRAINT chk_documents_doc_type CHECK (doc_type IN (
    'commercial_invoice','packing_list','bill_of_lading','certificate_of_origin','insurance_document','other',
    'government_id','passport','driving_license','selfie',
    'tax_certificate','bank_letter','utility_bill','lease_agreement',
    'product_certificate','quality_certificate','safety_certificate','inspection_report'
));
