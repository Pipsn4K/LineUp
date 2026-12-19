import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";

interface InstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

const standaloneQuery = "(display-mode: standalone)";

function isStandalone() {
  return (
    window.matchMedia(standaloneQuery).matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const displayMode = window.matchMedia(standaloneQuery);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
      setShowHelp(false);
    };
    const onInstalled = () => {
      setPrompt(null);
      setInstalled(true);
    };
    const onDisplayModeChange = () => setInstalled(isStandalone());

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    displayMode.addEventListener("change", onDisplayModeChange);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      displayMode.removeEventListener("change", onDisplayModeChange);
    };
  }, []);

  if (installed) return null;

  async function install() {
    if (!prompt) {
      setShowHelp(!showHelp);
      return;
    }
    setPrompt(null);
    try {
      const { outcome } = await prompt.prompt();
      if (outcome === "accepted") setInstalled(true);
    } catch {
      setShowHelp(true);
    }
  }

  return (
    <footer className="mx-auto w-full max-w-4xl px-4 pb-5 text-center">
      <button
        type="button"
        onClick={() => void install()}
        aria-expanded={prompt ? undefined : showHelp}
        aria-controls={prompt ? undefined : "install-help"}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-court-700 hover:bg-court-50"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Install app
      </button>
      <p id="install-help" hidden={!showHelp} className="mx-auto mt-2 max-w-sm text-sm text-slate-600">
        {window.isSecureContext
          ? "Look for Install app or Add to Home Screen in your browser menu. On iPhone or iPad, use Share in Safari, then Add to Home Screen."
          : "Open LineUp over HTTPS to install it."}
      </p>
    </footer>
  );
}
