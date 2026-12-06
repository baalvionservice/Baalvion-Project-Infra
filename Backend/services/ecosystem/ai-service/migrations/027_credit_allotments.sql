-- Revised credit allotments for the plans and packs. Prices are unchanged.
-- Each row is changed only while it still holds its original starting value, so a figure an
-- administrator has already edited is left alone. Codes stay as they are: they are identifiers
-- that payments refer to, not descriptions.

UPDATE ai.plans SET monthly_credits = 10,
    features = replace(features::text, '30 credits every month', '10 credits every month')::jsonb, updated_at = now()
 WHERE code = 'free' AND monthly_credits = 30;

UPDATE ai.plans SET monthly_credits = 330,
    features = replace(features::text, '600 credits every month', '330 credits every month')::jsonb, updated_at = now()
 WHERE code = 'creator' AND monthly_credits = 600;

UPDATE ai.plans SET monthly_credits = 990,
    features = replace(features::text, '2,000 credits every month', '990 credits every month')::jsonb, updated_at = now()
 WHERE code = 'pro' AND monthly_credits = 2000;

UPDATE ai.plans SET monthly_credits = 3300,
    features = replace(features::text, '7,000 credits every month', '3,300 credits every month')::jsonb, updated_at = now()
 WHERE code = 'business' AND monthly_credits = 7000;

UPDATE ai.credit_packs SET credits = 195, name = '195 credits', updated_at = now()
 WHERE code = 'pack_500' AND credits = 500;

UPDATE ai.credit_packs SET credits = 660, name = '660 credits', updated_at = now()
 WHERE code = 'pack_2000' AND credits = 2000;

UPDATE ai.credit_packs SET credits = 1790, name = '1,790 credits', updated_at = now()
 WHERE code = 'pack_6000' AND credits = 6000;
