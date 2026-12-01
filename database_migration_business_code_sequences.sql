USE dts_recruitment;

CREATE TABLE IF NOT EXISTS business_code_sequences (
  sequence_key VARCHAR(64) NOT NULL,
  sequence_value BIGINT UNSIGNED NOT NULL DEFAULT 0,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_business_code_sequences PRIMARY KEY (sequence_key)
) ENGINE=InnoDB;
