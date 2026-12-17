-- One-time change of plan and pack prices from rupees to US dollars. Safe to run again.
-- Old rows are switched off, not edited: each row remembers the payment provider's plan made at its old price.
INSERT INTO ctmarket.plans (name, price_minor, currency, credits, kind, bonus_credits)
SELECT p.name, v.cents, 'USD', p.credits, p.kind, p.bonus_credits
FROM ctmarket.plans p
JOIN (VALUES (499900, 5900), (1999900, 23900), (7999900, 94900), (500000, 5900), (1000000, 11900), (2000000, 23900)) AS v(paise, cents) ON v.paise = p.price_minor
WHERE p.active AND p.currency = 'INR';

UPDATE ctmarket.plans SET active = false
WHERE active AND currency = 'INR' AND price_minor IN (499900, 1999900, 7999900, 500000, 1000000, 2000000);
