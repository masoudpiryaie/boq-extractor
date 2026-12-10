// Plain-language labels so a reviewer does not need to know the internal flag names.
export const FLAG_LABELS: Record<string, { label: string; hint: string }> = {
  menge_mismatch: {
    label: "Quantity differs",
    hint: "The rule-based parser and the LLM read different quantities.",
  },
  einheit_mismatch: {
    label: "Unit differs",
    hint: "The rule-based parser and the LLM read different units.",
  },
  llm_missing: {
    label: "LLM skipped",
    hint: "The LLM returned nothing for this position.",
  },
  llm_unknown_position: {
    label: "LLM invented",
    hint: "The LLM returned a position number that is not in the document.",
  },
  unit_not_allowed: {
    label: "Unusual unit",
    hint: "The unit is not in the list of allowed units.",
  },
  no_quantity: {
    label: "No quantity",
    hint: "No quantity was found for this position.",
  },
  duplicate_position: {
    label: "Duplicate number",
    hint: "This position number appears more than once.",
  },
};

export const flagLabel = (f: string) => FLAG_LABELS[f]?.label ?? f;
export const flagHint = (f: string) => FLAG_LABELS[f]?.hint ?? f;
