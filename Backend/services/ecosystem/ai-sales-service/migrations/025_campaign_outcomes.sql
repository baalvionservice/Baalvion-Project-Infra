-- How each call in a campaign ended, as the assistant recorded it, and who vouched for the list.
ALTER TABLE campaign_members
  ADD COLUMN outcome     TEXT CHECK (outcome IN ('interested','not_interested','call_back','wrong_person')),
  ADD COLUMN callback_at TIMESTAMPTZ;

-- A list uploaded without a consent column is only rung when the business says, in writing and with a
-- date, that everyone in it agreed. The words are kept with the campaign.
ALTER TABLE campaigns
  ADD COLUMN declaration TEXT NOT NULL DEFAULT '' CHECK (char_length(declaration) <= 400);
