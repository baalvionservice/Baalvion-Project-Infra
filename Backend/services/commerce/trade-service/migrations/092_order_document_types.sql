-- 092 — Let a document on an order be any of the types the order journey can share.
-- The journey's document scopes include proforma invoice, letter of credit, booking confirmation,
-- delivery order, customs declaration, insurance certificate and a phytosanitary certificate (the plant
-- health certificate that rice, onions and other crops need to cross a border). The document table
-- accepted only some of those, so they could be shared on an order but never stored.
ALTER TABLE tradeops.documents DROP CONSTRAINT IF EXISTS chk_documents_doc_type;
ALTER TABLE tradeops.documents ADD CONSTRAINT chk_documents_doc_type CHECK (doc_type IN (
    'commercial_invoice','packing_list','bill_of_lading','certificate_of_origin','insurance_document','other',
    'government_id','passport','driving_license','selfie',
    'tax_certificate','bank_letter','utility_bill','lease_agreement',
    'product_certificate','quality_certificate','safety_certificate','inspection_report',
    'proforma_invoice','letter_of_credit','booking_confirmation','delivery_order',
    'customs_declaration','insurance_certificate','phytosanitary_certificate'
));

-- Buyers and sellers always hold every document type on their order (their grants cannot be changed).
-- Journeys opened before this had an empty list for the buyer, who could therefore see no documents, and
-- lacked the two newest types for the seller. Set both to the full list. Providers' lists are untouched.
UPDATE tradeops.order_parties SET document_scopes = ARRAY['bill_of_lading','booking_confirmation','certificate_of_origin','commercial_invoice','customs_declaration','delivery_order','inspection_report','insurance_certificate','letter_of_credit','packing_list','phytosanitary_certificate','proforma_invoice','quality_certificate'] WHERE party_role IN ('buyer','seller');
