import * as React from "react";
import { DesignerSwitchRow } from "../designer-parts";
import { useLocale } from "../../theme/ThemeProvider";
import { loc, type Localized } from "../../lib/localized";

export interface WizardToggleProps {
  checked: boolean;
  onCheckedChange: (on: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  /** Reword the default label / hint (`tcWizard`, `tcWizardHint`). */
  labels?: Partial<Record<"tcWizard" | "tcWizardHint", Localized>>;
  /** The switch's id (default: generated); the hint is `${id}-desc`. */
  id?: string;
}

/** Wizard mode: a new record walks the form's steps in order. (Exported as `TypeWizardToggle` too.) */
export function WizardToggle({ checked, onCheckedChange, label, description, labels, id }: WizardToggleProps) {
  const { t, language } = useLocale();
  // 0.12.0 final: the one designer switch row (designer-parts DesignerSwitchRow)
  return (
    <DesignerSwitchRow id={id} label={label ?? (loc(labels?.tcWizard, language) || t("tcWizard"))}
      description={description ?? (loc(labels?.tcWizardHint, language) || t("tcWizardHint"))}
      checked={checked} onCheckedChange={onCheckedChange} data-fb-wizard-toggle="" />
  );
}
