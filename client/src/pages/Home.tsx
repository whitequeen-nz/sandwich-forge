import { useWizard } from "@/contexts/WizardContext";
import WizardLayout from "@/components/WizardLayout";
import StepGallery from "./wizard/StepGallery";
import Step0Mode from "./wizard/Step0Mode";
import Step1Stack from "./wizard/Step1Stack";
import Step2Features from "./wizard/Step2Features";
import Step3Sauce from "./wizard/Step3Sauce";
import Step4Packages from "./wizard/Step3Packages";
import Step5Crew from "./wizard/Step4Crew";
import Step6Review from "./wizard/Step5Review";
import Step7Build from "./wizard/Step6Build";
import Step8Done from "./wizard/Step7Done";

const STEPS = [
  Step0Mode,       // 0 — Mode
  Step1Stack,      // 1 — Stack
  Step2Features,   // 2 — Features
  Step3Sauce,      // 3 — The Sauce 🥫
  Step4Packages,   // 4 — Packages
  Step5Crew,       // 5 — Crew
  Step6Review,     // 6 — Review
  Step7Build,      // 7 — Build
  Step8Done,       // 8 — Done
];

export default function Home() {
  const { step, showingGallery } = useWizard();

  // Gallery is the entry point — shown before the wizard steps
  if (showingGallery) return <StepGallery />;

  const StepComponent = STEPS[step] ?? Step0Mode;

  // Build console and Done screen have their own full-page layout
  if (step === 7) return <Step7Build />;
  if (step === 8) return <Step8Done />;

  return (
    <WizardLayout>
      <StepComponent />
    </WizardLayout>
  );
}
