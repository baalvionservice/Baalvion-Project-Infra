-- People who ask for the product from the public home page.
-- Platform data, read only by Baalvion staff. No money is collected here.

CREATE TABLE bookings (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name      TEXT NOT NULL CHECK (char_length(business_name) BETWEEN 2 AND 160),
  person_name        TEXT NOT NULL CHECK (char_length(person_name) BETWEEN 2 AND 120),
  industry           TEXT NOT NULL,
  country            TEXT NOT NULL,
  phone_e164         TEXT NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  email              TEXT,
  note               TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 1000),
  agreed_at          TIMESTAMPTZ NOT NULL,
  status             TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','closed')),
  -- An advance taken some other way (bank, UPI, cash), written down by staff.
  advance_amount     NUMERIC(14,2) CHECK (advance_amount > 0),
  advance_currency   TEXT CHECK (advance_currency IN ('USD','INR','AED','SGD','GBP')),
  advance_reference  TEXT,
  advance_on         DATE,
  advance_by         TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((advance_amount IS NULL) = (advance_currency IS NULL)),
  CHECK ((advance_amount IS NULL) = (advance_on IS NULL))
);
CREATE INDEX idx_bookings_new ON bookings(created_at DESC);
CREATE INDEX idx_bookings_phone ON bookings(phone_e164, created_at DESC);
