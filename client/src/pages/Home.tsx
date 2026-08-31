import { useEffect } from "react";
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
import { BL } from "@/contexts/BilingualContext";
import { Link } from "wouter";

const STEPS = [
  Step0Mode,
  Step1Stack,
  Step2Features,
  Step3Sauce,
  Step4Packages,
  Step5Crew,
  Step6Review,
  Step7Build,
  Step8Done,
];

function hasSavedRecipe() {
  try {
    return Boolean(localStorage.getItem("sandwich-wizard-config"));
  } catch {
    return false;
  }
}

export default function Home({ landOnReview = false }: { landOnReview?: boolean }) {
  const { step, showingGallery, openRecipeSummary } = useWizard();

  useEffect(() => {
    if (landOnReview) openRecipeSummary();
  }, [landOnReview, openRecipeSummary]);

  if (landOnReview && !hasSavedRecipe()) {
    return (
      <WizardLayout>
        <div className="animate-fade-in py-12 text-center">
          <div className="text-4xl mb-3">🥪</div>
          <h2 className="text-xl font-bold mb-2">
            <BL human="No recipe in progress" ai="recipe=none" />
          </h2>
          <p className="text-sm mb-6" style={{ color: "var(--ink-dim)" }}>
            <BL
              human="Start a recipe from the gallery — it will show up here so you can come back to the summary any time."
              ai="empty_state | go_gallery"
            />
          </p>
          <Link href="/">
            <button className="btn-yellow">
              <BL human="Back to gallery" ai="nav=gallery" />
            </button>
          </Link>
        </div>
      </WizardLayout>
    );
  }

  if (showingGallery && !landOnReview) return <StepGallery />;

  const StepComponent = STEPS[landOnReview && step < 7 ? 6 : step] ?? Step0Mode;

  if (step === 7) return <Step7Build />;
  if (step === 8) return <Step8Done />;

  return (
    <WizardLayout>
      <StepComponent />
    </WizardLayout>
  );
}
