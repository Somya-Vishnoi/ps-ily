/**
 * Client-side passphrase strength estimation via @zxcvbn-ts (enforcing score >= 3).
 * Isolated in its own module so dictionary bundles stay code-split from the Trustee Unlock Portal.
 */

import { ZxcvbnFactory } from "@zxcvbn-ts/core";
import * as zxcvbnCommonPackage from "@zxcvbn-ts/language-common";
import * as zxcvbnEnPackage from "@zxcvbn-ts/language-en";

const zxcvbnEngine = new ZxcvbnFactory({
  translations: zxcvbnEnPackage.translations,
  graphs: zxcvbnCommonPackage.adjacencyGraphs,
  dictionary: {
    ...zxcvbnCommonPackage.dictionary,
    ...zxcvbnEnPackage.dictionary,
  },
});

export interface PassphraseStrength {
  score: 0 | 1 | 2 | 3 | 4;
  meetsMinimum: boolean;
  warning: string;
  suggestions: string[];
  crackTimesDisplay: string;
}

export function evaluatePassphrase(passphrase: string): PassphraseStrength {
  if (!passphrase) {
    return {
      score: 0,
      meetsMinimum: false,
      warning: "Enter a strong passphrase you will remember.",
      suggestions: ["Use 4 or more unrelated words or a unique passphrase."],
      crackTimesDisplay: "instant",
    };
  }
  const result = zxcvbnEngine.check(passphrase);
  const score = result.score as 0 | 1 | 2 | 3 | 4;
  return {
    score,
    meetsMinimum: score >= 3,
    warning: result.feedback.warning ?? "",
    suggestions: result.feedback.suggestions ?? [],
    crackTimesDisplay: result.crackTimes.offlineSlowHashingXPerSecond.display,
  };
}
