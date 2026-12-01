-- Add explicit outcomes for the customer screening stage.
ALTER TABLE customer_candidate_decisions
  MODIFY COLUMN decision
    ENUM('SCREENING_PASSED', 'SCREENING_REJECTED', 'SHORTLIST', 'REJECT', 'HOLD')
    NOT NULL;
