ALTER TABLE town_seasonal_challenge_intents ADD COLUMN contact VARCHAR(120) NOT NULL DEFAULT '';
ALTER TABLE town_seasonal_challenge_intents ADD COLUMN contact_consent_version VARCHAR(32) NOT NULL DEFAULT 'contact-v1';
