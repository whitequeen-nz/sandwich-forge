import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { BilingualProvider } from "./contexts/BilingualContext";
import { WizardProvider } from "./contexts/WizardContext";
import Home from "./pages/Home";
import BuildHistory from "./pages/BuildHistory";
import CurrentBuild from "./pages/CurrentBuild";
import LLMSettings from "./pages/LLMSettings";
import GitHubSettings from "./pages/GitHubSettings";
import AuthGate from "./components/AuthGate";
import BiambientPeach from "./components/BiambientPeach";

function Router() {
  return (
    <Switch>
      <Route path="/">
        <AuthGate>
          <Home />
        </AuthGate>
      </Route>
      <Route path="/recipe">
        <AuthGate>
          <Home landOnReview />
        </AuthGate>
      </Route>
      <Route path="/history">
        <AuthGate>
          <BuildHistory />
        </AuthGate>
      </Route>
      <Route path="/build/:id">
        {(params) => (
          <AuthGate>
            <CurrentBuild id={params.id} />
          </AuthGate>
        )}
      </Route>
      <Route path="/build">
        <AuthGate>
          <CurrentBuild />
        </AuthGate>
      </Route>
      <Route path="/settings/llm">
        <AuthGate>
          <LLMSettings />
        </AuthGate>
      </Route>
      <Route path="/settings/github">
        <AuthGate>
          <GitHubSettings />
        </AuthGate>
      </Route>
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <BilingualProvider>
          <WizardProvider>
            <TooltipProvider>
              <Toaster />
              <BiambientPeach>
                <Router />
              </BiambientPeach>
            </TooltipProvider>
          </WizardProvider>
        </BilingualProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
