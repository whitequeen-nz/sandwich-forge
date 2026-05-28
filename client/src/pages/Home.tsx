import { useWizard } from "@/contexts/WizardContext";
import WizardLayout from "@/components/WizardLayout";
import StepGallery from "./wizard/StepGallery";
import Step0Mode from "./wizard/Step0Mode";
import Step1Stack from "./wizard/Step1Stack";
import Step2Features from "./wizard/Step2Features";
import Step3Packages from "./wizard/Step3Packages";
import Step4Crew from "./wizard/Step4Crew";
import Step5Review from "./wizard/Step5Review";
import Step6Build from "./wizard/Step6Build";
import Step7Done from "./wizard/Step7Done";

const STEPS = [
  Step0Mode,
  Step1Stack,
  Step2Features,
  Step3Packages,
  Step4Crew,
  Step5Review,
  Step6Build,
  Step7Done,
];

export default function Home() {
  const { step, showingGallery } = useWizard();

  // Gallery is the entry point — shown before the wizard steps
  if (showingGallery) return <StepGallery />;

  const StepComponent = STEPS[step] ?? Step0Mode;

  // Build console and Done screen have their own full-page layout
  if (step === 6) return <Step6Build />;
  if (step === 7) return <Step7Done />;

  return (
    <WizardLayout>
      <StepComponent />
    </WizardLayout>
  );
}
