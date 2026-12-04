import { useState } from "react";
import { useNavigate } from "react-router";
import { FolderOpen, HelpCircle } from "lucide-react";
import { useDrivePreferences } from "../../lib/useDrivePreferences";
import DriveTutorial, { FolderLink } from "./DriveTutorial";

const MAIN_LABEL = "Ir a mi carpeta de Drive";

const buttonStyle = { background: "rgba(79,119,45,0.85)", color: "white" };
const buttonClass =
  "inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm transition-all hover:scale-105";

/** Acceso a la carpeta de Drive del usuario, para mostrar después de una descarga. */
export default function DriveFolderAccess() {
  const navigate = useNavigate();
  const { status, folderUrl, tutorialDismissed, dismissTutorial } = useDrivePreferences();
  const [open, setOpen] = useState(false);

  if (status !== "ready") return null;

  if (!folderUrl) {
    return (
      <div className="mt-3">
        <button type="button" onClick={() => navigate("/profile")} className={buttonClass} style={buttonStyle}>
          <FolderOpen size={15} />
          Configura tu carpeta de Drive
        </button>
      </div>
    );
  }

  return (
    <div className="mt-3">
      <DriveTutorial
        open={open}
        onOpenChange={setOpen}
        folderUrl={folderUrl}
        dismissed={tutorialDismissed}
        onDismiss={dismissTutorial}
      >
        <div className="flex items-center gap-2">
          {tutorialDismissed ? (
            <FolderLink href={folderUrl}>
              <FolderOpen size={15} />
              {MAIN_LABEL}
            </FolderLink>
          ) : (
            <button type="button" onClick={() => setOpen(true)} className={buttonClass} style={buttonStyle}>
              <FolderOpen size={15} />
              {MAIN_LABEL}
            </button>
          )}
          <button
            type="button"
            aria-label="¿Cómo guardo el archivo en Drive?"
            onClick={() => setOpen(true)}
            className="p-2 rounded-full transition-all hover:scale-110"
            style={{ background: "rgba(144,169,85,0.25)", color: "var(--hunter-green)" }}
          >
            <HelpCircle size={18} />
          </button>
        </div>
      </DriveTutorial>
    </div>
  );
}
